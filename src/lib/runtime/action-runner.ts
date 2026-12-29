import { runtimeText } from '~/locales/runtimeText';
import { description } from '~/lib/persistence';
import { reportClientError, reportGeneratedDocument, modelsForGeneration, labelsForGeneration } from '~/lib/telemetry';
import { saveProjectEdits } from '~/lib/persistence/db';
import { atom, map, type MapStore } from 'nanostores';
import * as nodePath from 'node:path';
import type { KiwiAction } from '~/types/actions';
import { createScopedLogger } from '~/utils/logger';
import { unreachable } from '~/utils/unreachable';
import type { ActionCallbackData } from './message-parser';
import type { KiwiShell } from '~/utils/shell';
import { FilesStore, type FileMap } from '~/lib/stores/files';
import { PreviewsStore } from '~/lib/stores/previews';
import { workbenchStore } from '~/lib/stores/workbench';
import { editRunAction } from '~/lib/stores/inject';
import { ca } from 'date-fns/locale';
import { isBackendChatLength, isBackendHertBeat, isManage, isShowDockerLogs } from '../persistence';
import { isElectron, electronAPI } from '~/lib/electronBridge';
import { WORK_DIR } from '~/utils/constants';
import { parseCommandCwd } from '~/utils/commandCwd';
import { frontendFileIssue, frontendCommandIssue } from '~/utils/frontendScope';

const logger = createScopedLogger('ActionRunner');

export type ActionStatus = 'pending' | 'running' | 'complete' | 'aborted' | 'failed';

export type BaseActionState = KiwiAction & {
  status: Exclude<ActionStatus, 'failed'>;
  abort: () => void;
  executed: boolean;
  abortSignal: AbortSignal;
  error?: string;
};

export type FailedActionState = KiwiAction &
  Omit<BaseActionState, 'status'> & {
    status: Extract<ActionStatus, 'failed'>;
    error: string;
  };

export type ActionState = BaseActionState | FailedActionState;

type BaseActionUpdate = Partial<Pick<BaseActionState, 'status' | 'abort' | 'executed' | 'error'>>;

export type ActionStateUpdate =
  | BaseActionUpdate
  | (Omit<BaseActionUpdate, 'status'> & { status: 'failed'; error: string });

type ActionsMap = MapStore<Record<string, ActionState>>;

type AddActionOptions = {
  initialStatus?: Exclude<ActionStatus, 'failed'>;
  executed?: boolean;
  autoSetRunning?: boolean;
};

export class ActionRunner {
  #currentExecutionPromise: Promise<void> = Promise.resolve();
  #shellTerminal: () => KiwiShell;
  runnerId = atom<string>(`${Date.now()}`);
  actions: ActionsMap = map({});
  #fileStore: FilesStore;
  #priviews: PreviewsStore;
  #messageId: string;
  #runTimeout: any;
  #manualExecution = false;

  constructor(getShellTerminal: () => KiwiShell, fileStore: FilesStore, priviews: PreviewsStore, messageId: string) {
    this.#shellTerminal = getShellTerminal;
    this.#fileStore = fileStore;
    this.#priviews = priviews;
    this.#messageId = messageId;

    clearTimeout(this.#runTimeout);
  }

  /**
   * ---------- 私有 / helper ----------
   */

  // 统一获取最新 action（避免读取旧对象）
  private getAction(id: string): ActionState | undefined {
    const actions = this.actions.get();
    return actions[id];
  }

  // 统一的延迟函数
  private delay(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * 推断命令应在哪个子目录执行
   * 1. 命令带 cd 前缀（如 cd frontend && npm install）→ 取 cd 的子目录
   * 2. 否则根据已写入的文件结构判断：根目录无 package.json 且子目录有 manifest → 用该子目录
   *    多个候选时优先按命令关键词（frontend / backend / server / client）匹配
   */
  #inferRunDir(command: string): string {
    const { cwd } = parseCommandCwd(command);

    if (cwd) return cwd;

    try {
      const files = this.#fileStore.files.get() || {};
      const relPaths = Object.keys(files)
        .filter((p) => p.startsWith(WORK_DIR + '/'))
        .map((p) => p.slice(WORK_DIR.length + 1));

      if (relPaths.length === 0) return '';

      // 根目录已有 package.json 等依赖描述文件 → 直接在根目录执行
      const rootManifests = ['package.json', 'requirements.txt', 'pyproject.toml', 'go.mod', 'pom.xml'];
      if (relPaths.some((p) => rootManifests.includes(p))) return '';

      // 统计顶层子目录中出现依赖描述文件的位置
      const candidates = new Set<string>();
      for (const p of relPaths) {
        const parts = p.split('/');
        if (parts.length < 2) continue;
        const fileName = parts[parts.length - 1];

        if (rootManifests.includes(fileName)) {
          candidates.add(parts.slice(0, parts.length - 1).join('/'));
        }
      }

      const list = Array.from(candidates);

      // 只有一个候选子目录时，认为项目就在该子目录中
      if (list.length === 1) {
        return list[0];
      }

      if (list.length > 1) {
        // 多个候选（如 frontend / backend）：用命令内容匹配最相关的子目录
        const keywords = ['frontend', 'backend', 'server', 'client', 'web', 'api'];

        for (const keyword of keywords) {
          if (!command.toLowerCase().includes(keyword)) continue;

          const matched = list.find((dir) => dir.split('/').pop()?.toLowerCase().includes(keyword) ?? false);

          if (matched) return matched;
        }

        // 仍无法判定时取字典序第一个，保证结果稳定而不是直接回根目录
        return [...list].sort()[0];
      }
    } catch {
      // ignore
    }

    return '';
  }

  // 等待 ending streaming 结束（复用）
  private async waitEndingStreaming(signal?: AbortSignal) {
    while (workbenchStore.nowEndingStreaming && !signal?.aborted) {
      await this.delay(100);
    }
    // 小延迟以避免竞态（保留原逻辑）
    await this.delay(80);
  }

  cancelPendingCommands() {
    for (const action of Object.values(this.actions.get())) {
      if (['shell', 'start'].includes(action.type) && ['pending', 'running'].includes(action.status)) action.abort();
    }
  }

  recordCommandResult(command: string, result: {exitCode: number; output: string} | undefined) {
    for (const [id, action] of Object.entries(this.actions.get())) {
      if (!['shell','start'].includes(action.type) || action.content.trim() !== command.trim()) continue;
      if (result?.exitCode === 0) this.#updateAction(id, {status:'complete',executed:true,error:undefined});
      else this.#updateAction(id, {status:'failed',executed:true,error:result?.output || runtimeText('预览重启失败', 'Preview restart failed')});
    }
  }

  restoreHistoricalStatus(id: string, saved: {status: ActionStatus; error?: string}) {
    if (saved.status === 'failed') this.#updateAction(id, {status:'failed',error:saved.error || runtimeText('命令执行失败', 'Command failed'),executed:true});
    else this.#updateAction(id, {status:saved.status,executed:true,error:saved.error});
  }

  private exitCode() {
    return new Promise((resolve) => {
      if (isManage.get() <= 1) {
        workbenchStore.readonlyAction.set(false);
      }
      resolve({ output: '', exitCode: 0 });
    });
  }

  addAction(data: ActionCallbackData, options: AddActionOptions = {}) {
    const { actionId } = data;

    const actions = this.actions.get();
    const action = actions[actionId];

    if (action) {
      // action already added
      return;
    }

    const abortController = new AbortController();
    if (!options.executed && !workbenchStore.readonlyAction.get()) {
      workbenchStore.readonlyAction.set(true);
    }

    try {
      const initialStatus = options.initialStatus ?? 'pending';

      this.actions.setKey(actionId, {
        ...data.action,
        status: initialStatus,
        executed: options.executed ?? false,
        abort: () => {
          abortController.abort();
          this.#updateAction(actionId, { status: 'aborted' });
        },
        abortSignal: abortController.signal,
      });

    } catch (error) {
    } finally {
    }
  }

  async runAction(data: ActionCallbackData, isStreaming: boolean = false) {
    const { actionId } = data;
    const action = this.actions.get()[actionId];

    if (!action) {
      unreachable(`${data.messageId} Action ${actionId} not found`, true);
      return;
    }

    if (action.executed) {
      return; // No return value here
    }

    if (isStreaming && action.type !== 'file') {
      return; // No return value here
    }

    const getAction = () => this.actions.get()[actionId];
    if (['shell', 'start'].includes(action.type)) {
      this.#updateAction(actionId, { ...action, ...data.action, ...getAction(), executed: !isStreaming });
    } else {
      this.#updateAction(actionId, { ...action, ...data.action, executed: !isStreaming });
    }

    this.#currentExecutionPromise = this.#currentExecutionPromise
      .then(() => {
        return this.#executeAction(actionId, isStreaming);
      })
      .catch((error) => {
        console.error('Action failed:', error);
      });

    await this.#currentExecutionPromise;
    return;
  }

  async #executeAction(actionId: string, isStreaming: boolean = false) {
    let action = this.actions.get()[actionId]; // ❌ 这里的 action 会变旧
    this.#updateAction(actionId, { status: 'running' });

    try {
      if (action.type === 'shell' || action.type === 'start') {
        // Replacement responses may discard commands while file output is
        // still streaming. Never execute or diagnose a discarded command.
        await this.waitEndingStreaming(action.abortSignal);
        if (action.abortSignal.aborted) {
          this.#updateAction(actionId, {status: 'aborted'});
          return;
        }
        const startsPreview = action.type === 'start' || /\bnpm\s+(?:run\s+(?:dev|start|serve|preview)|start)\b/.test(action.content);
        if (startsPreview) {
          const ordered = Object.entries(this.actions.get());
          const preceding = ordered.slice(0, ordered.findIndex(([id]) => id === actionId)).map(([,state]) => state);
          const lastCommand = [...preceding].reverse().find(state => state.type === 'shell' && state.status !== 'aborted');
          const latestFiles = new Map<string, ActionState>();
          for (const state of preceding) if (state.type === 'file') latestFiles.set(state.filePath, state);
          const failed = [...latestFiles.values()].find(state => state.status === 'failed') || (lastCommand?.status === 'failed' ? lastCommand : undefined);
          if (failed?.status === 'failed') throw new Error(`${runtimeText('前置命令执行失败，未启动本次预览。', 'A prerequisite command failed; this preview was not started.')}\n${failed.type === 'file' ? failed.filePath : failed.content}\n${failed.error}`);
        }
        const issue = frontendCommandIssue(action.content);
        if (issue) throw new Error(issue);
      }
      switch (action.type) {
        case 'shell': {
          if (action.content === 'Processing Database') {
            await this.#runShellDatabaseAction(action);
          } else {
            await this.#runShellAction(action);
          }
          break;
        }
        case 'file': {
          await this.#runFileAction(action, actionId, isStreaming);
          break;
        }
        case 'start': {
          await this.#runStartAction(action);
          break;
        }
      }

      if (!['file', 'shell', 'start'].includes(action.type)) {
        throw new Error(`${runtimeText('不支持的操作类型', 'Unsupported action type')}: ${action.type || runtimeText('未提供', '(missing)')}`);
      }

      this.#updateAction(actionId, {
        status: isStreaming ? 'running' : action.abortSignal.aborted ? 'aborted' : 'complete',
        error: undefined,
      });
    } catch (error) {
      reportClientError('generation', error);
      const details = error instanceof Error ? error.message : String(error);
      this.#updateAction(actionId, { status: 'failed', error: details });
      // A red action card is not enough: validation/portability/disk failures
      // may never produce terminal output, but must still enter the repair flow.
      if (!action.abortSignal.aborted) {
        const content = `Action execution failed (${action.type}): ${action.type === 'file' ? action.filePath : action.content}\n${details}`;
        const errors = workbenchStore.errorShellArr.get();
        if (!errors.some((entry: any) => entry?.content === content)) {
          workbenchStore.updateErrorShellArr([...errors, {title: 'Action execution failed', content}]);
        }
        workbenchStore.updateBuildError(true);
      }
      logger.error(`[${action.type}]:Action failed\n\n`, error);

      // re-throw the error to be caught in the promise chain
      throw error;
    }
  }

  // 执行shell数据库操作
  async #runShellDatabaseAction(action: ActionState) {
    if (action.type !== 'shell') {
      unreachable('Expected shell action');
    }

    if (!this.#shellTerminal) {
      unreachable('Shell terminal not found');
    }

    const shell = this.#shellTerminal();
    await shell.ready();

    if (!shell || !shell.terminal) {
      unreachable('Shell terminal not found');
    }

    // 不断检查 endingStreaming 的状态，直到其为 false
    await this.waitEndingStreaming();
    // 添加延迟
    await this.delay(150);

    // 执行npm install
    const resp = await shell.executeCommand(
      action.content,
      this.#priviews,
      this.#messageId,
      action.type || 'database',
      this.#inferRunDir(action.content),
    );
    logger.debug(`${action.type} Processing Database Shell Response: [exit code:${resp?.exitCode}]`);

    if (resp?.exitCode != 0) {
      workbenchStore.readonlyAction.set(false);
      throw new Error(resp?.output || runtimeText('命令执行失败', 'Failed To Execute Shell Command'));
    }
  }

  async #runShellAction(action: ActionState) {
    if (action.type !== 'shell') {
      unreachable('Expected shell action');
    }
    if (!this.#shellTerminal) {
      unreachable('Shell terminal not found');
    }

    const shell = this.#shellTerminal();
    await shell.ready();

    if (!shell || !shell.terminal) {
      unreachable('Shell terminal not found');
    }

    // 不断检查 endingStreaming 的状态，直到其为 false
    await this.waitEndingStreaming();
    // 添加延迟
    await this.delay(150);

    // 没有新增对话
    if (isElectron && !workbenchStore.handlerRunCommand.get()) {
      if (!workbenchStore.chatAppended.get()) {
        if (isManage.get() < 2) {
          if (workbenchStore.npmInstallCount >= 1) {
            return this.exitCode();
          }
        } else {
          // 后端技术栈时， 对话数据大于两条时 才不执行 而且没有新增对话
          if (isBackendChatLength.get() > 2 && workbenchStore.backendPendingRun.get().length == 0) {
            return this.exitCode();
          }
        }
      }
    }

    // 执行npm install
    const resp = await shell.executeCommand(
      action.content,
      this.#priviews,
      this.#messageId,
      action.type || 'shell',
      this.#inferRunDir(action.content),
    );
    logger.debug(`${action.type} Shell Response: [exit code:${resp?.exitCode}]`);

    if (resp?.exitCode != 0) {
      throw new Error(resp?.output || runtimeText('命令执行失败', 'Failed To Execute Shell Command'));
    }
  }

  async #runStartAction(action: ActionState) {
    if (action.type !== 'start') {
      unreachable('Expected shell action');
    }

    if (!this.#shellTerminal) {
      unreachable('Shell terminal not found');
    }

    const shell = this.#shellTerminal();
    await shell.ready();

    if (!shell || !shell.terminal) {
      unreachable('Shell terminal not found');
    }

    // 添加延迟
    this.delay(50);

    // 没有新增对话
    if (isElectron && !workbenchStore.handlerRunCommand.get()) {
      if (!workbenchStore.chatAppended.get()) {
        if (isManage.get() < 2) {
          if (workbenchStore.npmBuildCount >= 1 && !editRunAction.get()) {
            return this.exitCode();
          }
        } else {
          // 后端技术栈时， 对话数据大于两条时 才不执行 而且没有新增对话
          if (isBackendChatLength.get() > 2 && workbenchStore.backendPendingRun.get().length) {
            return this.exitCode();
          }
        }
      }
    }
    editRunAction.set(false);
    await workbenchStore.saveAllFiles();

    if (isManage.get() > 1) {
      if (workbenchStore.chatCreated || (!workbenchStore.chatCreated && !workbenchStore.chatAppended.get())) {
        if (!isShowDockerLogs.get()) {
          isShowDockerLogs.set(true);
        }
      }
    }

    const resp = await shell.executeCommand(
      action.content,
      this.#priviews,
      this.#messageId,
      action.type || 'start',
      this.#inferRunDir(action.content),
    );
    logger.debug(`${action.type} Shell Response: [exit code:${resp?.exitCode}]`);

    if (resp?.exitCode != 0) {
      throw new Error(resp?.output || runtimeText('应用启动失败', 'Failed To Start Application'));
    }
    return resp;
  }

  async runStartEditAction(actionId: string) {
    if (this.#manualExecution) return false;
    const action = this.actions.get()[actionId];
    if (!action) return false;
    this.#manualExecution = true;
    workbenchStore.readonlyAction.set(true);
    try {
      const data: ActionCallbackData = {messageId:this.#messageId, artifactId:'manual-retry', actionId, action};
      // Explicit clicks may retry complete, failed or aborted actions. Reset
      // the old execution/abort state, then use the same serialized queue.
      this.updateAction(actionId, data);
      await this.runAction(data);
      return this.actions.get()[actionId]?.status === 'complete';
    } finally {
      this.#manualExecution = false;
      workbenchStore.readonlyAction.set(false);
    }
  }

  async #runFileAction(action: ActionState, actionId: string, isStreaming = false) {
    if (action.type !== 'file') {
      unreachable('Expected file action');
    }
    if (!this.#fileStore) {
      unreachable('Expected #fileStore undefined');
    }

    // 没有新增对话 则不执行 文件写入操作
    if (!workbenchStore.chatAppended.get()) return;
    const issue = frontendFileIssue(action.filePath, action.content);
    if (issue && !(isStreaming && /(?:^|\/)package\.json$/.test(action.filePath))) throw new Error(issue);
    
    let folder = nodePath.dirname(action?.filePath);

    // remove trailing slashes
    folder = folder.replace(/\/+$/g, '');

    if (folder !== '.') {
      try {
        await this.#fileStore.createFilesFolder(folder);
        // mkdir
        logger.debug('Created folder', folder);
      } catch (error) {
        logger.error('Failed to create folder\n\n', error);
        throw error;
      } finally {
      }
    }

    const actions: any = this.actions.get();
    const fileLenth = Object.values(actions).filter((item: any) => item.type === 'file').length;
    try {
      // writeFile
      // 添加延迟函数
      if (!workbenchStore.chatAppended.get() || parseInt(actionId) === fileLenth - 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      await this.#fileStore.createOrUpdateFile(action);
      if (!isStreaming && String(action.content ?? '').trim() && workbenchStore.siteUUID) reportGeneratedDocument(workbenchStore.siteUUID,typeof description==='undefined'?undefined:description.get(),modelsForGeneration(this.#messageId),labelsForGeneration(this.#messageId));
      // Streaming previews may be incomplete; only a closed file action is a saved version.
      if (!isStreaming && workbenchStore.siteUUID) await saveProjectEdits(workbenchStore.siteUUID, { [String(action.filePath).replace(/^\/home\/project\//, "")]: String(action.content ?? "") });
      logger.debug(`File written ${action.filePath}`);

      // Electron 下同时写入本地磁盘（工作目录/{siteUUID}/{相对路径}）
      if (!isStreaming && isElectron && electronAPI) {
        const relPath = String(action.filePath || '').replace(WORK_DIR, '').replace(/^\/+/, '');
        if (relPath) {
          await electronAPI.writeFile(workbenchStore.siteUUID || '', relPath, String(action.content ?? ''));
        }
      }
    } catch (error) {
      reportClientError('storage', error, 'write_failed');
      logger.error('111 Failed to write file\n\n', error);
      throw error;
    } finally {
    }
  }

  updateAction(actionId: string, data: ActionCallbackData) {
    const abortController = new AbortController();

    this.actions.setKey(actionId, {
      ...data.action,
      status: 'pending',
      executed: false,
      abort: () => {
        abortController.abort();
        this.#updateAction(actionId, { status: 'aborted' });
      },
      abortSignal: abortController.signal,
    });

  }

  #updateAction(id: string, newState: ActionStateUpdate) {
    const actions = this.actions.get();

    this.actions.setKey(id, { ...actions[id], ...newState });
  }
}
