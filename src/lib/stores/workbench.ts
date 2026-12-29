import { runtimeText } from '~/locales/runtimeText';
import { validateRepair } from '~/utils/repairValidation';
import { historicalActionStatus } from '~/utils/conversationSnapshot';
import { saveProjectEdits } from '~/lib/persistence/db';
import { atom, map, type MapStore, type ReadableAtom, type WritableAtom } from 'nanostores';
import type { EditorDocument, ScrollPosition } from '~/components/editor/codemirror/CodeMirrorEditor';
import { ActionRunner } from '~/lib/runtime/action-runner';
import type { ActionCallbackData, ArtifactCallbackData } from '~/lib/runtime/message-parser';
import type { ITerminal } from '~/types/terminal';
import { unreachable } from '~/utils/unreachable';
import { WORK_DIR } from '~/utils/constants';
import { EditorStore } from './editor';
import { FilesStore, type FileMap } from './files';
import { PreviewsStore } from './previews';
import { TerminalStore } from './terminal';
import JSZip from 'jszip';
import { reportClientError } from '~/lib/telemetry';
import { saveAs } from 'file-saver';
import { Octokit, type RestEndpointMethodTypes } from '@octokit/rest';
import { extractRelativePath } from '~/utils/diff';
import { checkTypeAndContentMatchInActions } from '~/utils/checkActions';
import { description, projectId } from '~/lib/persistence';
import Cookies from 'js-cookie';
import { updateChatProject } from '~/http/api';
import { isElectron, electronAPI } from '~/lib/electronBridge';

export interface ArtifactState {
  id: string;
  title: string;
  type?: string;
  closed: boolean;
  runner: ActionRunner;
}

export type ArtifactUpdateState = Pick<ArtifactState, 'title' | 'closed'>;

type Artifacts = MapStore<Record<string, ArtifactState>>;

export type WorkbenchViewType = 'code' | 'preview';

export class WorkbenchStore {
  #previewsStore = new PreviewsStore();
  #filesStore = new FilesStore();
  #editorStore = new EditorStore(this.#filesStore);
  #terminalStore = new TerminalStore();

  artifacts: Artifacts = import.meta.hot?.data.artifacts ?? map({});

  showWorkbench: WritableAtom<boolean> = import.meta.hot?.data.showWorkbench ?? atom(false);
  currentView: WritableAtom<WorkbenchViewType> = import.meta.hot?.data.currentView ?? atom('code');
  unsavedFiles: WritableAtom<Set<string>> = import.meta.hot?.data.unsavedFiles ?? atom(new Set<string>());
  modifiedFiles = new Set<string>();
  artifactIdList: string[] = [];
  #globalExecutionQueue = Promise.resolve();
  #commandSchedules = new Set<Promise<void>>();
  #historyActionSnapshots: Record<string, Record<string, any>> = {};

  // 当前项目的site_uuid
  chatReferer: WritableAtom<boolean> = atom(false); // 是否是从对话中引用的
  site_uuid: WritableAtom<string | null> = atom(null); // uuid
  lastArtifactId: WritableAtom<string | null> = atom(null); // 最后的artifact的id
  lastChatId: WritableAtom<string | null> = atom(null); // 最后的对话的id
  newChatCreated: WritableAtom<boolean> = atom(false); // 是否新建的对话
  #chatAppend: WritableAtom<boolean> = atom(false); // 打开详情页后 -> 是否新的对话
  #npmInstallCount: WritableAtom<number> = atom(0); // 记录npm install的次数
  #npmBuildCount: WritableAtom<number> = atom(0); // 记录npm build的次数
  endingStreaming: WritableAtom<boolean> = atom(false); // 是否结束了流式输出
  repairResult = atom<{messageId: string; status: 'verifying' | 'passed' | 'failed'; details?: string; changedFiles?: string[]} | null>(null);
  #fixProblems: WritableAtom<boolean> = atom(false); // 是否需要修复问题
  runEditAction: WritableAtom<boolean> = atom(false); // TODO delete 是否正在运行edit action
  readonlyAction: WritableAtom<boolean> = atom(false); // action的执行状态
  handlerRunProcessDataBase: WritableAtom<boolean> = atom(false); // 是否正在运行process deepbase 命令
  handlerRunCommand: WritableAtom<boolean> = atom(false); // 是否正在运行command action
  backendPendingRun: WritableAtom<Record<string, any>[]> = atom([]); // 后端pending运行中的action

  constructor() {
    if (import.meta.hot) {
      import.meta.hot.data.artifacts = this.artifacts;
      import.meta.hot.data.unsavedFiles = this.unsavedFiles;
      import.meta.hot.data.showWorkbench = this.showWorkbench;
      import.meta.hot.data.currentView = this.currentView;
    }
  }

  addToExecutionQueue(callback: () => Promise<void>) {
    /*
     * 队列必须容错：之前某个 action 执行失败会让 #globalExecutionQueue 变成 rejected，
     * 之后所有排队的命令（如 npm install / npm run dev）都会被静默跳过。
     */
    this.#globalExecutionQueue = this.#globalExecutionQueue
      .catch((error) => {
        console.error('Action execution failed:', error);
      })
      .then(() => callback())
      .catch((error) => {
        console.error('Action execution failed:', error);
      });
  }

  runPendingActions(uuid: string) {
    if (!uuid) return;
    this.setSiteUUID(uuid);
    const backendPendingRun = localStorage.getItem('backendPendingRun');
    if (backendPendingRun) {
      const runJSON = JSON.parse(backendPendingRun);
      const data = runJSON[uuid] ?? [];
      this.backendPendingRun.set(data);
    }
  }

  clearPendingActions() {
    this.backendPendingRun.set([]);
    localStorage.removeItem('backendPendingRun');
  }

  get artifactsAll() {
    return this.artifacts.get();
  }

  get lastNowArtifactId() {
    return this.lastArtifactId.get();
  }

  get artifactsList() {
    return this.artifactIdList;
  }

  get siteUUID() {
    return this.site_uuid.get();
  }

  get chatRefererStatus() {
    return this.chatReferer.get();
  }

  get previews() {
    return this.#previewsStore.previews;
  }

  get chatCreated() {
    return this.newChatCreated.get();
  }

  get chatAppended() {
    return this.#chatAppend;
  }

  get buildCommandType() {
    return this.#previewsStore.buildCommandType;
  }

  get errorShellArr() {
    return this.#terminalStore.errorShellArr;
  }

  get buildError() {
    return this.#terminalStore.buildError;
  }

  get files() {
    return this.#filesStore.files;
  }

  get currentDocument(): ReadableAtom<EditorDocument | undefined> {
    return this.#editorStore.currentDocument;
  }

  get selectedFile(): ReadableAtom<string | undefined> {
    return this.#editorStore.selectedFile;
  }

  get firstArtifact(): ArtifactState | undefined {
    return this.#getArtifact(this.artifactIdList[0]);
  }

  get filesCount(): number {
    return this.#filesStore.filesCount;
  }

  filePathContent(filePath: string): string | undefined {
    return this.#filesStore.getFile(filePath)?.content;
  }

  get showTerminal() {
    return this.#terminalStore.showTerminal;
  }
  get kiwiTerminal() {
    return this.#terminalStore.kiwiTerminal;
  }
  get kiwiTerminalContent() {
    return this.#terminalStore.kiwiTerminalContent;
  }

  get nowEndingStreaming() {
    return this.endingStreaming.get();
  }

  get buildComplete() {
    return this.#terminalStore.buildComplete;
  }

  get lastMessageId() {
    return this.lastChatId.get();
  }

  get npmInstallCount() {
    return this.#npmInstallCount.get();
  }

  get npmBuildCount() {
    return this.#npmBuildCount.get();
  }

  get fixProblems() {
    return this.#fixProblems;
  }

  setFixProblems(bool: boolean) {
    this.#fixProblems.set(bool);
  }

  setLastMessageId(id: string | null) {
    this.lastChatId.set(id);
  }

  setNpmInstallCount(count: number) {
    this.#npmInstallCount.set(count);
  }

  setNpmBuildCount(count: number) {
    this.#npmBuildCount.set(count);
  }

  setBuildComplete(bool: boolean) {
    this.#terminalStore.updateBuildComplete(bool);
  }

  setEndingStreaming(bool: boolean) {
    this.endingStreaming.set(bool);
  }

  setIsCreated(bool: boolean) {
    this.newChatCreated.set(bool);
  }

  setChatAppend(bool: boolean) {
    this.#chatAppend.set(bool);
  }

  /**
   * 进入新项目：清空上一个项目的文件树 / 编辑器 / artifact / 预览与终端残留，
   * 并把工作台切换到代码视图后打开，保证新建项目看到的是新目录内容。
   */
  enterNewProject() {
    this.setFixProblems(false);
    this.repairResult.set(null);
    this.#filesStore.reset();
    this.#editorStore.reset();
    this.#previewsStore.reset();
    this.#terminalStore.updateErrorShellArr([]);

    this.artifacts.set({});
    this.#historyActionSnapshots = {};
    this.artifactIdList.length = 0;
    this.lastArtifactId.set(null);
    this.lastChatId.set(null);
    this.unsavedFiles.set(new Set());

    this.#npmInstallCount.set(0);
    this.#npmBuildCount.set(0);
    this.setBuildComplete(false);
    this.updateBuildError(false);
    this.setEndingStreaming(false);

    this.kiwiTerminal.terminal?.clear();
    this.updateTerminalContent('');

    this.currentView.set('code');

    // 桌面 / web 端直接进入工作台；嵌入式 app 窗口保持原布局
    if (typeof localStorage !== 'undefined' && localStorage.getItem('auth.window') !== '"app"') {
      this.showWorkbench.set(true);
    }
  }

  toggleTerminal(value?: boolean) {
    this.#terminalStore.toggleTerminal(value);
  }

  attachTerminal(terminal: ITerminal) {
    this.#terminalStore.attachTerminal(terminal);
  }
  attachKiwiTerminal(terminal: ITerminal) {
    this.#terminalStore.attachKiwiTerminal(terminal);
  }

  onTerminalResize(cols: number, rows: number) {
    this.#terminalStore.onTerminalResize(cols, rows);
  }

  updateTerminalContent(content: string, round?: number) {
    this.#terminalStore.setKiwiTerminalContent(content, round);
    ``;
  }

  updateLastArtifactId(id: string | null) {
    this.lastArtifactId.set(id);
  }

  updateErrorShellArr(content: any) {
    this.#terminalStore.updateErrorShellArr(content);
  }

  updateBuildError(bool: boolean) {
    this.#terminalStore.updateBuildError(bool);
  }

  updatePreviews(url: string) {
    this.#previewsStore.updatePreviews(url);
  }

  updatedCommandType(num: number) {
    this.#previewsStore.updateBuildCommandType(num);
  }

  setDocuments(files: FileMap) {
    this.#editorStore.setDocuments(files);

    if (this.#filesStore.filesCount > 0 && this.currentDocument.get() === undefined) {
      // we find the first file and select it
      for (const [filePath, dirent] of Object.entries(files)) {
        if (dirent?.type === 'file') {
          this.setSelectedFile(filePath);
          break;
        }
      }
    }
  }

  setChatReferer(bool: boolean) {
    this.chatReferer.set(bool);
  }

  setSiteUUID(id: string) {
    this.site_uuid.set(id);
  }

  setShowWorkbench(show: boolean) {
    this.showWorkbench.set(show);
  }

  async restartHistory(commands: { command: string; cwd: string; type: 'shell' | 'start' }[]) {
    const project = this.siteUUID;
    const files = Object.entries(this.files.get());
    const activePreview = this.#previewsStore.previews?.get();
    if (activePreview) {
      try {
        const response = await fetch(activePreview, { signal: AbortSignal.timeout(3000), cache: 'no-store' });
        if (response.ok && this.siteUUID === project) return;
      } catch { /* The previous preview stopped; start it again below. */ }
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        this.kiwiTerminal.ready(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(runtimeText('执行终端未就绪，请重新打开项目后重试', 'The terminal is not ready. Reopen the project and retry.'))), 15000); }),
      ]);
    } finally { clearTimeout(timer); }
    if (this.siteUUID !== project) return;
    if (isElectron && electronAPI) {
      await this.kiwiTerminal.stopProject();
      for (const [filePath, file] of files) {
        if (this.siteUUID !== project) return;
        if (file?.type === 'file' && !file.isBinary) {
          await electronAPI.writeFile(project, filePath.replace(/^\/home\/project\//, ''), file.content);
        }
      }
    }
    for (const command of commands) {
      if (this.siteUUID !== project) return;
      const result = await this.kiwiTerminal.executeCommand(command.command, this.#previewsStore, 'history-restart', command.type, command.cwd);
      if (!result || result.exitCode !== 0) {
        this.kiwiTerminal.terminal?.write(runtimeText('\r\n[命令执行失败，已停止启动历史项目。]\r\n', '\r\n[Command failed; history startup stopped.]\r\n'));
        throw new Error(`${command.command}: ${runtimeText('执行失败（退出码', 'Command failed (exit code')} ${result?.exitCode ?? runtimeText('未知', 'unknown')}): ${result?.output?.slice(-1500) || runtimeText('未返回执行结果', 'No execution result was returned')}`);
      }
    }
  }

  fastPopulateFiles(files: Record<string, string>) {
    const fullPathFiles: Record<string, string> = {};
    for (const [path, content] of Object.entries(files)) {
      fullPathFiles[`${WORK_DIR}/${path}`] = content;
    }
    this.#filesStore.populateFiles(fullPathFiles);
    this.#editorStore.setDocuments(this.#filesStore.files.get());
  }

  async updateEditorFileConent(filePath: string, newContent: string) {
    if (!filePath) return;
    this.#editorStore.updateFile(`${WORK_DIR}/${filePath}`, newContent);
    await this.#filesStore.saveFile(`${WORK_DIR}/${filePath}`, newContent);
  }

  setCurrentDocumentContent(newContent: string) {
    const filePath = this.currentDocument.get()?.filePath;

    if (!filePath) {
      return;
    }

    const originalContent = this.#filesStore.getFile(filePath)?.content;
    const unsavedChanges = originalContent !== undefined && originalContent !== newContent;

    this.#editorStore.updateFile(filePath, newContent);

    const currentDocument = this.currentDocument.get();

    if (currentDocument) {
      const previousUnsavedFiles = this.unsavedFiles.get();

      if (unsavedChanges && previousUnsavedFiles.has(currentDocument.filePath)) {
        return;
      }

      const newUnsavedFiles = new Set(previousUnsavedFiles);

      if (unsavedChanges) {
        newUnsavedFiles.add(currentDocument.filePath);
      } else {
        newUnsavedFiles.delete(currentDocument.filePath);
      }

      this.unsavedFiles.set(newUnsavedFiles);
    }
  }

  setCurrentDocumentScrollPosition(position: ScrollPosition) {
    const editorDocument = this.currentDocument.get();

    if (!editorDocument) {
      return;
    }

    const { filePath } = editorDocument;

    this.#editorStore.updateScrollPosition(filePath, position);
  }

  setSelectedFile(filePath: string | undefined) {
    this.#editorStore.setSelectedFile(filePath);
  }

  async saveFile(filePath: string) {
    const project = this.siteUUID;
    const documents = this.#editorStore.documents.get();
    const document = documents[filePath];

    if (document === undefined) {
      return;
    }

    await this.#filesStore.saveFile(filePath, document.value);
    if (this.siteUUID !== project) throw new Error(runtimeText('保存文件期间项目发生变化。', 'Project changed during file save.'));
    if (project) {
      const relative = filePath.replace(/^\/home\/project\//, '');
      await saveProjectEdits(project, {[relative]:document.value});
      if (isElectron && electronAPI) await electronAPI.writeFile(project, relative, document.value);
    }

    const newUnsavedFiles = new Set(this.unsavedFiles.get());
    newUnsavedFiles.delete(filePath);

    this.unsavedFiles.set(newUnsavedFiles);
  }

  async saveCurrentDocument() {
    const currentDocument = this.currentDocument.get();

    if (currentDocument === undefined) {
      return;
    }

    await this.saveFile(currentDocument.filePath);
  }

  resetCurrentDocument() {
    const currentDocument = this.currentDocument.get();

    if (currentDocument === undefined) {
      return;
    }

    const { filePath } = currentDocument;
    const file = this.#filesStore.getFile(filePath);

    if (!file) {
      return;
    }

    this.setCurrentDocumentContent(file.content);
  }

  async saveAllFiles() {
    for (const filePath of this.unsavedFiles.get()) {
      await this.saveFile(filePath);
    }
  }

  async waitForActions() {
    let queue: Promise<void>;
    do {
      await Promise.all([...this.#commandSchedules]);
      queue = this.#globalExecutionQueue;
      await queue;
    } while (queue !== this.#globalExecutionQueue || this.#commandSchedules.size > 0);
  }

  trackCommandSchedule(promise: Promise<void>) {
    const task = promise.catch(error => {
      this.updateErrorShellArr([...this.errorShellArr.get(), {title:'Command scheduling failed',content:String(error)}]);
      this.updateBuildError(true);
    });
    this.#commandSchedules.add(task);
    void task.finally(() => this.#commandSchedules.delete(task));
  }

  beginDiagnosticRound() { return this.#terminalStore.beginDiagnosticRound(); }

  restoreConversationPresentation(messages: any[]) {
    this.#historyActionSnapshots = {};
    for (const [index, message] of messages.entries()) {
      if (message.action_states) this.#historyActionSnapshots[message.chat_id || message.id || String(index)] = message.action_states;
    }
    const runtime = [...messages].reverse().find(message => message.project_runtime)?.project_runtime;
    if (runtime) {
      this.updateTerminalContent(runtime.terminal || '');
      this.updateErrorShellArr(runtime.diagnostics || []);
      this.updateBuildError(!!runtime.diagnostics?.length);
    }
  }

  cancelResponseCommands(messageId: string) {
    this.artifacts.get()[messageId]?.runner.cancelPendingCommands();
  }

  recordPreviewError(error: {message?: string; stack?: string}) {
    const content = String(error?.stack || error?.message || '').trim();
    if (!content) return;
    reportClientError('generation',error,'preview_failed');
    const entries = this.errorShellArr.get();
    if (!entries.some((entry: any) => entry?.content === content)) {
      this.updateErrorShellArr([...entries, {title: error.message || 'Preview runtime error', content}].slice(-20));
    }
    this.updateBuildError(true);
    const verification = this.repairResult.get();
    if (verification?.status === 'passed') {
      this.repairResult.set({...verification, status: 'failed', details: `Preview failed after build verification:\n${content}`});
    }
  }

  async verifyRepair(messageId: string, project: string, artifactMessageId: string, expectedFiles: Record<string, string>, baseline?: Record<string, string>) {
    const changedFiles = Object.keys(expectedFiles);
    this.repairResult.set({messageId, status: 'verifying', changedFiles});
    const currentFiles = () => Object.fromEntries(Object.entries(this.files.get())
      .filter(([path, file]) => file?.type === 'file' && !file.isBinary && !/\/(node_modules|dist|\.git)\//.test(path))
      .map(([path, file]) => [path.replace(/^\/home\/project\//, ''), (file as any).content]));
    try {
      await validateRepair({
        waitForWrites: async () => {
          for (let attempt = 0; ; attempt++) {
            await this.waitForActions();
            if (this.siteUUID !== project || !this.fixProblems.get()) throw new Error(runtimeText('修复已取消。', 'Repair cancelled.'));
            const actions = Object.values(this.artifacts.get()[artifactMessageId]?.runner.actions.get() || {});
            const latestFiles = new Map<string, any>();
            for (const action of actions as any[]) if (action.type === 'file') latestFiles.set(action.filePath, action);
            const lastCommand = [...actions].reverse().find((action: any) => ['shell','start'].includes(action.type) && ['complete','failed'].includes(action.status)) as any;
            const failedAction = [...latestFiles.values()].find(action => action.status === 'failed') || (lastCommand?.status === 'failed' ? lastCommand : undefined);
            if (failedAction) throw new Error(`${runtimeText('修复操作失败', 'A repair action failed')}: ${failedAction.error || failedAction.content || failedAction.filePath}`);
            const files = currentFiles();
            if (Object.entries(expectedFiles).every(([path, content]) => files[path] === content) &&
                !actions.some((action: any) => action.type === 'file' && ['pending', 'running'].includes(action.status))) break;
            if (attempt >= 100) throw new Error(runtimeText('修复文件尚未写入完成。', 'Repair file writes did not complete.'));
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
        },
        isCurrent: () => this.siteUUID === project && this.fixProblems.get(),
        save: async () => {
          await this.saveAllFiles();
          if (isElectron && electronAPI) {
            for (const [path, content] of Object.entries(currentFiles())) await electronAPI.writeFile(project, path, content);
          }
        },
        files: currentFiles,
        execute: async (command) => {
          await this.kiwiTerminal.ready();
          return this.kiwiTerminal.executeCommand(command, this.#previewsStore, 'repair-validation', 'repair-validation');
        },
      });
      this.updateErrorShellArr([]);
      this.updateBuildError(false);
      const pkg = JSON.parse(currentFiles()['package.json'] || '{}');
      const startScript = ['dev', 'start', 'serve'].find((name) => typeof pkg.scripts?.[name] === 'string' && pkg.scripts[name].trim());
      if (!startScript) throw new Error(runtimeText('package.json 缺少可用的 dev、start 或 serve 预览脚本，修复尚未完成。', 'package.json has no usable dev, start or serve preview script. The repair is not complete.'));
      if (startScript && this.siteUUID === project && this.fixProblems.get()) {
        const result = await this.kiwiTerminal.executeCommand(`npm run ${startScript}`, this.#previewsStore, 'repair-validation', 'start');
        this.artifacts.get()[artifactMessageId]?.runner.recordCommandResult?.(`npm run ${startScript}`, result);
        if (!result || result.exitCode !== 0) throw new Error(result?.output || runtimeText('预览重启失败。', 'Preview restart failed.'));
      }
      if (this.siteUUID === project && this.fixProblems.get()) {
        if (this.buildError?.get()) throw new Error(runtimeText('构建通过后预览出现新错误，请查看当前预览诊断信息。', 'Preview reported a new error after the build passed. Check the current preview diagnostics.'));
        this.repairResult.set({messageId, status: 'passed'});
      }
    } catch (error) {
      if (this.siteUUID === project) {
        reportClientError('generation',error);
        const originalDetails = error instanceof Error ? error.message : String(error);
        const unchanged = baseline && !Object.entries(expectedFiles).some(([path,content]) => baseline[path] !== content);
        const details = unchanged ? `No source changes were produced and verification still failed. Do not repeat unchanged files or install commands; investigate the specific failing check.\n${originalDetails}` : originalDetails;
        this.repairResult.set({messageId, status: 'failed', details, changedFiles});
        // Feed verification failures back into the next repair, including failures
        // without a recognizable compiler keyword (disk writes, startup, etc.).
        this.updateErrorShellArr([{title: 'Repair verification failed', content: `Repair verification failed\n${details}`}]);
        this.updateBuildError(true);
      }
      throw error;
    }
  }

  getFileModifcations() {
    return this.#filesStore.getFileModifications();
  }

  resetAllFileModifications() {
    this.#filesStore.resetFileModifications();
  }

  abortAllActions() {
    // TODO: what do we wanna do and how do we wanna recover from this?
  }

  addArtifact({ messageId, title, id, type }: ArtifactCallbackData) {
    const artifact = this.#getArtifact(messageId);

    if (artifact) {
      return;
    }

    if (!this.artifactIdList.includes(messageId)) {
      this.artifactIdList.push(messageId);
    }

    this.artifacts.setKey(messageId, {
      id,
      title,
      closed: false,
      type,
      runner: new ActionRunner(() => this.kiwiTerminal, this.#filesStore, this.#previewsStore, messageId),
    });
  }

  updateArtifact({ messageId }: ArtifactCallbackData, state: Partial<ArtifactUpdateState>) {
    const artifact = this.#getArtifact(messageId);

    if (!artifact) {
      return;
    }

    this.artifacts.setKey(messageId, { ...artifact, ...state });
  }
  
  async checkAritcleAction(data: ActionCallbackData) {
    const {
      messageId,
      action: { type, content },
    } = data;
    // 只要不是最后一个，直接仿放过
    if (messageId !== this.lastMessageId) {
      this._addAction(data);
      return;
    }

    const artifact = this.#getArtifact(messageId);
    if (!artifact) {
      console.error(`Artifact not found for messageId: ${messageId}`);
      return;
    }

    const allActions: Record<string, any> = artifact.runner.actions.get();

    // 1. 对于非 shell/start 类型（如 file），直接添加并返回
    if (type !== 'shell' && type !== 'start') {
      this._addAction(data);
      return;
    }

    // 2. 对于 shell/start 类型，执行补充逻辑
    let hasShell = false;
    let hasStart = false;
    let maxActionId = 0;

    // 分析现有 actions
    for (const key in allActions) {
      const action = allActions[key];
      if (action.type === 'shell') hasShell = true;
      if (action.type === 'start') hasStart = true;
      const actionId = Number(key);
      if (actionId > maxActionId) maxActionId = actionId;
    }

    // 生成新 actionId（确保递增）
    const generateActionId = () => {
      maxActionId += 1;
      return maxActionId;
    };

    // 补充缺失的 action（仅在最后一条消息时处理）
    if (messageId === this.lastMessageId) {
      // 补充 shell（如果需要）
      if ((type === 'start' && !hasShell) || (!hasShell && !hasStart)) {
        const shellAction: any = {
          artifactId: artifact.id,
          messageId,
          actionId: Object.keys(allActions).length,
          action: { type: 'shell', content: 'npm install' },
        };
        await this._addAction(shellAction);
        // 补充后更新状态（避免后续判断仍认为没有 shell）
        hasShell = true;
      }

      // 补充 start（如果需要）
      if (!hasStart && (hasShell || type === 'start')) {
        const startAction: any = {
          artifactId: artifact.id,
          messageId,
          actionId: generateActionId() + 1,
          action: { type: 'start', content: 'npm run dev' },
        };
        await this._addAction(startAction);
        await this.runAction(startAction);
      }
    }
  }

  async oldAction(data: ActionCallbackData) {
    const {
      messageId,
      action: { type, content },
    } = data;
    const artifact = this.#getArtifact(messageId);
    const allActions: any = artifact.runner.actions.get();

    let lastKey: any = null;
    let last: any = {};
    if (messageId === this.lastChatId.get()) {
      if (type === 'start') {
        const newAllActions: any = {};
        for (const key in allActions) {
          if (allActions[key].type === 'shell') {
            lastKey = key;
            last = allActions[lastKey];
          }
        }

        // 这是最后一个运行
        if (!lastKey) {
          const actionData: any = {
            artifactId: artifact.id,
            messageId: messageId,
            actionId: Object.keys(allActions).length || parseInt(String(Math.random() * 100)) + 100,
            action: {
              type: 'shell',
              content: 'npm install',
            },
          };

          this._addAction(actionData);
          this.addToExecutionQueue(() => this._addAction(actionData));
          this.runAction(actionData);

          const startAction: any = {
            ...data,
            actionId: Object.keys(allActions).length + 1 || parseInt(String(Math.random() * 100)) + 1000,
          };
          this._addAction(startAction);
          this.addToExecutionQueue(() => this._addAction(startAction));
          this.runAction(startAction);
          return;
        }
      }
    }

    const resultMatch = checkTypeAndContentMatchInActions(data, allActions);
    if (!resultMatch) {
      this._addAction(data);
      this.addToExecutionQueue(() => this._addAction(data));
    }
  }

  async addAction(data: ActionCallbackData, options?: { history?: boolean }) {
    this._addAction(data, options);
    // this.addToExecutionQueue(()=>this._addAction(data))
  }
  async _addAction(data: ActionCallbackData, options?: { history?: boolean }) {
    const { messageId } = data;

    const artifact = this.#getArtifact(messageId);

    if (!artifact) {
      unreachable('Artifact not found');
    }

    if (options?.history) {
      artifact.runner.addAction(data, { initialStatus: 'complete', executed: true, autoSetRunning: false });
      const saved = historicalActionStatus(this.#historyActionSnapshots[messageId]?.[data.actionId]);
      if (saved) artifact.runner.restoreHistoricalStatus(data.actionId, saved);
      return;
    }

    return artifact.runner.addAction(data);
  }

  async updateAction(actiondId: string, data: ActionCallbackData) {
    const {
      messageId,
      action: { type, content },
    } = data;
    const artifact = this.#getArtifact(messageId);

    await artifact.runner.updateAction(actiondId as string, data);
  }

  runAction(data: ActionCallbackData, isStreaming: boolean = false) {
    // ActionRunner deduplicates by action ID. Identical command text can be a
    // legitimate retry after a failed install or a package.json change.
    if (isStreaming) {
      this._runAction(data, isStreaming);
    } else {
      this.addToExecutionQueue(() => this._runAction(data, isStreaming));
    }
  }
  async _runAction(data: ActionCallbackData, isStreaming: boolean = false) {
    const { messageId } = data;

    const artifact = this.#getArtifact(messageId);

    if (!artifact) {
      unreachable('Artifact not found');
    }

    if (data.action.type === 'file') {
      const fullPath = `${WORK_DIR}/${data.action.filePath}`;

      if (this.selectedFile.value !== fullPath) {
        this.setSelectedFile(fullPath);
      }

      if (this.currentView.value !== 'code') {
        this.currentView.set('code');
      }

      const doc = this.#editorStore.documents.get()[fullPath];

      if (!doc) {
        await artifact.runner.runAction(data, isStreaming);
      }

      this.#editorStore.updateFile(fullPath, data.action.content);

      if (!isStreaming) {
        await artifact.runner.runAction(data);
        this.resetAllFileModifications();
      }
    } else {
      await artifact.runner.runAction(data);
    }
  }

  #getArtifact(id: string) {
    const artifacts = this.artifacts.get();
    return artifacts[id];
  }

  async downloadZip() {
    try {
    const zip = new JSZip();
    const files = this.files.get();

    // Get the project name from the description input, or use a default name
    const projectName = (description.value ?? 'project').toLocaleLowerCase().split(' ').join('_');

    // Generate a simple 6-character hash based on the current timestamp
    const timestampHash = Date.now().toString(36).slice(-6);
    const uniqueProjectName = `${projectName}_${timestampHash}`;

    for (const [filePath, dirent] of Object.entries(files)) {
      if (dirent?.type === 'file' && !dirent.isBinary) {
        const relativePath = extractRelativePath(filePath);

        // split the path into segments
        const pathSegments = relativePath.split('/');

        // if there's more than one segment, we need to create folders
        if (pathSegments.length > 1) {
          let currentFolder = zip;

          for (let i = 0; i < pathSegments.length - 1; i++) {
            currentFolder = currentFolder.folder(pathSegments[i])!;
          }
          currentFolder.file(pathSegments[pathSegments.length - 1], dirent.content);
        } else {
          // if there's only one segment, it's a file in the root
          zip.file(relativePath, dirent.content);
        }
      }
    }

    // Generate the zip file and save it
    const content = await zip.generateAsync({ type: 'blob' });
    saveAs(content, `${uniqueProjectName}.zip`);
    } catch(error) {reportClientError('export',error);throw error;}
  }

  async syncFiles(targetHandle: FileSystemDirectoryHandle) {
    const files = this.files.get();
    const syncedFiles = [];

    for (const [filePath, dirent] of Object.entries(files)) {
      if (dirent?.type === 'file' && !dirent.isBinary) {
        const relativePath = extractRelativePath(filePath);
        const pathSegments = relativePath.split('/');
        let currentHandle = targetHandle;

        for (let i = 0; i < pathSegments.length - 1; i++) {
          currentHandle = await currentHandle.getDirectoryHandle(pathSegments[i], { create: true });
        }

        // create or get the file
        const fileHandle = await currentHandle.getFileHandle(pathSegments[pathSegments.length - 1], {
          create: true,
        });

        // write the file content
        const writable = await fileHandle.createWritable();
        await writable.write(dirent.content);
        await writable.close();

        syncedFiles.push(relativePath);
      }
    }

    return syncedFiles;
  }

  async pushToGitHub(repoName: string, githubUsername?: string, ghToken?: string) {
    try {
      // Use cookies if username and token are not provided
      const githubToken = ghToken || Cookies.get('githubToken');
      const owner = githubUsername || Cookies.get('githubUsername');

      if (!githubToken || !owner) {
        throw new Error(runtimeText('未配置 GitHub 访问令牌或用户名。', 'GitHub token or username is not set in cookies or provided.'));
      }

      // Initialize Octokit with the auth token
      const octokit = new Octokit({ auth: githubToken });

      // Check if the repository already exists before creating it
      let repo: RestEndpointMethodTypes['repos']['get']['response']['data'];

      try {
        const resp = await octokit.repos.get({ owner, repo: repoName });
        repo = resp.data;
      } catch (error) {
        if (error instanceof Error && 'status' in error && error.status === 404) {
          // Repository doesn't exist, so create a new one
          const { data: newRepo } = await octokit.repos.createForAuthenticatedUser({
            name: repoName,
            private: false,
            auto_init: true,
          });
          repo = newRepo;
        } else {
          console.log('cannot create repo!');
          throw error; // Some other error occurred
        }
      }

      // Get all files
      const files = this.files.get();

      if (!files || Object.keys(files).length === 0) {
        throw new Error(runtimeText('没有可推送的文件', 'No files found to push'));
      }

      // Create blobs for each file
      const blobs = await Promise.all(
        Object.entries(files).map(async ([filePath, dirent]) => {
          if (dirent?.type === 'file' && dirent.content) {
            const { data: blob } = await octokit.git.createBlob({
              owner: repo.owner.login,
              repo: repo.name,
              content: Buffer.from(dirent.content).toString('base64'),
              encoding: 'base64',
            });
            return { path: extractRelativePath(filePath), sha: blob.sha };
          }

          return null;
        }),
      );

      const validBlobs = blobs.filter(Boolean); // Filter out any undefined blobs

      if (validBlobs.length === 0) {
        throw new Error(runtimeText('没有可推送的有效文件', 'No valid files to push'));
      }

      // Get the latest commit SHA (assuming main branch, update dynamically if needed)
      const { data: ref } = await octokit.git.getRef({
        owner: repo.owner.login,
        repo: repo.name,
        ref: `heads/${repo.default_branch || 'main'}`, // Handle dynamic branch
      });
      const latestCommitSha = ref.object.sha;

      // Create a new tree
      const { data: newTree } = await octokit.git.createTree({
        owner: repo.owner.login,
        repo: repo.name,
        base_tree: latestCommitSha,
        tree: validBlobs.map((blob) => ({
          path: blob!.path,
          mode: '100644',
          type: 'blob',
          sha: blob!.sha,
        })),
      });

      // Create a new commit
      const { data: newCommit } = await octokit.git.createCommit({
        owner: repo.owner.login,
        repo: repo.name,
        message: 'Initial commit from your app',
        tree: newTree.sha,
        parents: [latestCommitSha],
      });

      // Update the reference
      await octokit.git.updateRef({
        owner: repo.owner.login,
        repo: repo.name,
        ref: `heads/${repo.default_branch || 'main'}`, // Handle dynamic branch
        sha: newCommit.sha,
      });

      alert(`Repository created and code pushed: ${repo.html_url}`);
    } catch (error) {
      console.error('Error pushing to GitHub:', error);
      throw error; // Rethrow the error for further handling
    }
  }

  // 更新预览地址
  async updatePreviewURL(domain: string) {
    if (projectId.value) {
      await updateChatProject(projectId.value, { previewUrl: domain, title: description.value });
    }
  }
}

export const workbenchStore = new WorkbenchStore();
