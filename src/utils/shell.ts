import { runtimeText } from '~/locales/runtimeText';
import { toast } from 'react-toastify';
import type { ITerminal } from '~/types/terminal';
import { coloredText } from '~/utils/terminal';
import { PreviewsStore } from '~/lib/stores/previews';
import { workbenchStore } from '~/lib/stores/workbench';
import { chatInProjectOperation } from '~/http/api';
import { parseIrregularJSON } from '~/utils/parseIrregularJSON';
import { userRefreshToken } from '~/http/user';
import { setToken, setRefreshToken, clearAuthInfo } from '~/lib/stores/auth';
import {
  hasPreviewURL as hasPreviewURLStore,
  isApplet,
  isBackendChatLength,
  isManage,
  isWebStartDev,
} from '~/lib/persistence/useChatHistory';
import { toastConfigNone } from './toast.config';
import il8n from '~/locales/il8n';
import { isLastChatNormal, isLastChatNormalId } from '~/lib/persistence';
import { chatStore } from '~/lib/stores/chat';
import { replaceDomainWithCurrent } from './cookieDomain';
import { isSaveAll } from '~/lib/stores/inject';
import { isElectron, electronAPI } from '~/lib/electronBridge';
import { parseCommandCwd } from './commandCwd';
import { extractLocalPreviewUrl } from './previewUrl';

export async function newShellProcess(terminal: ITerminal) {
  const args: string[] = [];

  return null;
}

export type ExecutionResult = { output: string; exitCode: number; streamEnded?: boolean } | undefined;

const regex = /data:/g;

export class KiwiShell {
  #initialized: (() => void) | undefined;
  #readyPromise: Promise<void>;
  #terminal: ITerminal | undefined;
  #process: undefined;
  #isPageVisible: boolean = true;
  #reader: any;
  #isStreaming: boolean = false; // 新增属性，用于判断是否为流式输出

  constructor() {
    this.#readyPromise = new Promise((resolve) => {
      this.#initialized = resolve;
    });
    // this.#setupVisibilityListener();
  }

  async stopProject() {
    if (isElectron) { await electronAPI?.stopCommand(); return; }
    await fetch(`http://${window.location.hostname}:3001/stop`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({projectId:workbenchStore.siteUUID || sessionStorage.execProjectId})});
  }

  ready() {
    return this.#readyPromise;
  }

  async init(terminal: ITerminal) {
    this.#terminal = terminal;
    this.#terminal.write('$ ');
    // await this.waitTillOscCode('interactive');
    this.#initialized?.();
  }

  get terminal() {
    return this.#terminal;
  }

  get process() {
    return this.#process;
  }

  async executeCommand(
    command: string,
    priviews: PreviewsStore,
    runLastMessagetId: string,
    actionType: string,
    runDirHint: string = '',
  ): Promise<ExecutionResult> {
    const startsPreview = actionType === 'start' || /\bnpm\s+(?:run\s+(?:dev|start|serve|preview)|start)\b/.test(command);
    if (!this.terminal) {
      return undefined;
    }

    // console.log('command:', command);
    // if(!workbenchStore.handlerRunCommand.get()) {
      // return { output: '', exitCode: 0, streamEnded: true };
    // }

    let intercept_bool = false;
    let isDatabaseRunUUid = localStorage.getItem('isBackManager');
    if (isDatabaseRunUUid) {
      if (isDatabaseRunUUid === workbenchStore?.siteUUID) {
        if (command === 'Processing Database') {
          localStorage.removeItem('isBackManager');
          // 需要执行database命令
          workbenchStore.handlerRunProcessDataBase.set(true);
          intercept_bool = false;
        } else {
          intercept_bool = true;
        }
      } else {
        localStorage.removeItem('isBackManager');
        intercept_bool = false;
      }
    } else {
      if (isLastChatNormal.get()) {
        if (runLastMessagetId !== isLastChatNormalId.get()) {
          intercept_bool = true;
        }
      } else {
        // 统一拦截条件：未追加对话且非指定动作
        const shouldIntercept =
          !workbenchStore.chatAppended.get() &&
          workbenchStore.lastChatId.get() !== runLastMessagetId &&
          !workbenchStore.runEditAction.get() &&
          !workbenchStore.handlerRunProcessDataBase.get();

        // 排序手动点击的运行方式
        if (workbenchStore.handlerRunCommand.get()) {
          intercept_bool = false;
        } else {
          if (isManage.get() > 1) {
            if (workbenchStore.buildError.get()) {
              // 高权场景下若构建失败，将命令缓存到待执行队列
              const pending = workbenchStore.backendPendingRun.get();
              const newPending = [...pending, { type: actionType, content: command }].filter(
                (item, index, arr) => arr.findIndex((i) => i.content === item.content) === index,
              );
              // @ts-ignore
              localStorage.setItem('backendPendingRun', JSON.stringify({ [workbenchStore.siteUUID]: newPending }));
              workbenchStore.backendPendingRun.set(newPending);
              intercept_bool = true;
            } else {
              intercept_bool = shouldIntercept;
            }
          } else {
            intercept_bool = shouldIntercept;
          }
        }
      }
    }
    // python后台项目，最后一个dev才可以执行
    if (command.includes('run dev') && isBackendChatLength.get() > 2 && (!workbenchStore.chatAppended.get() && workbenchStore.lastChatId.get() === runLastMessagetId) && isManage.get() > 1) {
      intercept_bool = false;
    }
    if (intercept_bool && isElectron && !['history-restart', 'repair-validation'].includes(runLastMessagetId)) {
      if (workbenchStore.readonlyAction.get() && isManage.get() <= 1) {
        workbenchStore.readonlyAction.set(false);
      }
      return { output: '', exitCode: 0, streamEnded: true };
    }

    workbenchStore.setBuildComplete(true);
    workbenchStore.updateBuildError(false);
    workbenchStore.runEditAction.set(false);
    workbenchStore.handlerRunCommand.set(false);
    workbenchStore.readonlyAction.set(false);

    // 清空之前的记录
    if (isManage.get() <= 1) {
      if (isElectron) this.terminal.reset();
      workbenchStore.updateTerminalContent('');
      this.terminal?.write('$ ');
    } else {
      if (command.includes('install')) {
        if (isElectron) this.terminal.reset();
        workbenchStore.updateTerminalContent('');
        this.terminal?.write('$ ');
      }

      // 对 localShell 去重：先按 content 去重，再按 command 去重
      const localShell = workbenchStore.backendPendingRun
        .get()
        .filter((item, index, arr) => arr.findIndex((t) => t.content === item.content) === index)
        .filter((item) => item.content !== command);
      if (localShell.length > 0) {
        // @ts-ignore
        let localPending = { [workbenchStore.siteUUID]: localShell };
        localStorage.setItem('backendPendingRun', JSON.stringify(localPending));
        workbenchStore.backendPendingRun.set(localShell);
      } else {
        localStorage.removeItem('backendPendingRun');
        workbenchStore.backendPendingRun.set([]);
      }
    }

    if (workbenchStore.readonlyAction.get()) {
      workbenchStore.readonlyAction.set(false);
    }

    const diagnosticRound = workbenchStore.beginDiagnosticRound();

    if (command) {
      let data: any = {
        site_uuid: workbenchStore.siteUUID,
      };
      let commandType: null | number = null;
      let commandStr: string = '';
      let request_type: string = '';
      if (actionType === 'repair-validation') {
        commandType = 1; commandStr = command; request_type = 'exe_npm';
      } else if (command.includes('npm')) {
        if (command.includes('npm install')) {
          commandType = 1;
          commandStr = command;
          workbenchStore.setNpmInstallCount(workbenchStore.npmInstallCount + 1);
        } else if (command.includes('npm run build') || command.includes('npm run dev')) {
          if (isApplet.get()) {
            commandType = 4;
            commandStr = command;
          } else {
            commandType = 2;
            commandStr = this.appendAmp(command);
          }
          workbenchStore.setNpmBuildCount(workbenchStore.npmBuildCount + 1);
        }
        // TODO 其他npm命令
        // ! 待删除
        else {
          commandType = 3;
          commandStr = command;
        }

        data.command = commandType;
        request_type = 'exe_npm';
        workbenchStore.updatedCommandType(commandType || -1);
        priviews.updateBuildCommandType(commandType || -1);
      } else if (command === 'Processing Database') {
        // 没有新对话时
        if (!workbenchStore.chatAppended.get() && !workbenchStore.handlerRunProcessDataBase.get()) {
          return new Promise((resolve) => {
            resolve({ output: '', exitCode: 0, streamEnded: true });
          });
        }
        request_type = 'exe_api';
        data.is_manage = 1;
        commandType = 1;
      } else {
        if (actionType === 'shell') {
          commandType = 1;
          request_type = 'exe_npm';
          commandStr = command;
        } else if (actionType === 'database') {
          request_type = 'exe_api';
          data.is_manage = 1;
          commandStr = command;
          commandType = 1;
        } else if (actionType === 'start') {
          commandType = 2;
          request_type = 'exe_npm';
          commandStr = this.appendAmp(command);
        }
      }

      if (isManage.get() < 2) {
        this.terminal.write(`${commandStr.trim()} \n\n`);
      }
      data.command = commandType;
      data.command_str = commandStr;
      data.request_type = request_type;

      const sendRequest = async (terminal: any) => {
        try {
          // Electron 下走 IPC，在本地项目目录直接执行命令（文件已由 action-runner 落盘）
          if (isElectron && electronAPI) {
            const api = electronAPI;
            this.#isStreaming = true;
            return await new Promise<any>((resolve) => {
              let settled = false;

              // 本次执行的唯一标识：只处理同一个 runId 的输出事件，
              // 避免上一次进程被 kill 后残留的 END 提前结束本次命令
              const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
              let terminalBuffer = '';

              const finish = (result: any) => {
                if (settled) return;
                settled = true;
                off();
                this.#isStreaming = false;
                workbenchStore.setBuildComplete(false);
                workbenchStore.handlerRunProcessDataBase.set(false);
                resolve(result);
              };

              const off = api.onCommandOutput((parsed: any) => {
                // 忽略不属于本次执行的事件
                if (parsed?.runId && parsed.runId !== runId) {
                  return;
                }

                if (parsed?.status === 'cwd') {
                  // 主进程回传的实际执行目录（相对项目根目录）
                  const actualDir = parsed.data || '';
                  if (actualDir) {
                    this.terminal?.write(`# ${runtimeText('执行目录', 'Working directory')}: ${actualDir}\n`);
                  } else {
                    this.terminal?.write(`# ${runtimeText('执行目录', 'Working directory')}: ${runtimeText('项目根目录', 'Project root')}\n`);
                  }
                  return;
                }

                if (parsed?.status === 'data') {
                  const chunk = parsed.data ?? '';
                  this.terminal?.write(chunk.endsWith('\n') ? chunk : chunk + '\n');
                  terminalBuffer = (terminalBuffer + chunk).slice(-200000);
                  // Dev servers never END: publish every chunk, including errors after readiness.
                  workbenchStore.updateTerminalContent(terminalBuffer.replace(/\x1b\[[0-9;]*m/g, ''), diagnosticRound);

                  // 从启动日志中识别本地 http 地址，作为预览地址展示
                  const localPreview = extractLocalPreviewUrl(terminalBuffer);

                  if (localPreview && startsPreview && !settled) {
                    priviews.updatePreviews(localPreview.url);

                    if (startsPreview) {
                      /*
                       * dev server 启动后会常驻、永远不返回 END，
                       * 这里视为启动完成，否则 buildComplete 一直是 true，输入框会被永久禁用、
                       * 执行队列也会一直卡在这条命令上。
                       */
                      workbenchStore.setBuildComplete(false);
                      isWebStartDev.set(true);
                      workbenchStore.currentView.set('preview');

                      if (!settled) {
                        settled = true;
                        this.#isStreaming = false;
                        workbenchStore.handlerRunProcessDataBase.set(false);

                        // 不调用 off()：保留监听，dev server 后续日志继续输出到终端
                        resolve({ output: terminalBuffer, exitCode: 0, streamEnded: true });
                      }
                    }
                  }
                } else if (parsed?.status === 'error') {
                  if (typeof parsed.output === 'string') terminalBuffer = parsed.output;
                  terminalBuffer += `\n[execution error] ${runtimeText('执行失败', 'Execution error')}: ${parsed.data ?? runtimeText('命令执行失败', 'Command failed')}\n`;
                  workbenchStore.updateTerminalContent(terminalBuffer, diagnosticRound);
                  toast.error(`${il8n.t('chatTask.titleError')} - ${parsed.data ?? ''}`, toastConfigNone);
                  finish({ output: terminalBuffer, exitCode: 1, streamEnded: true });
                } else if (parsed?.status === 'END') {
                  if (typeof parsed.output === 'string') terminalBuffer = parsed.output;
                  // 已在 dev 启动时提前结束本次等待，这里只做监听清理
                  if (settled) {
                    if (typeof parsed.code === 'number' && parsed.code !== 0) {
                      terminalBuffer += `\n[execution error] ${runtimeText('预览进程退出，退出码', 'Preview process exited with code')} ${parsed.code}\n`;
                      workbenchStore.updateTerminalContent(terminalBuffer, diagnosticRound);
                    }
                    off();
                    return;
                  }
                  // 同步终端输出到 store，让错误行识别 / 自动修复也能拿到内容
                  const exitCode = typeof parsed.code === 'number' ? parsed.code : 1;
                  if (exitCode !== 0) {
                    terminalBuffer += `\n[execution error] ${runtimeText('命令退出，退出码', 'Command exited with code')} ${exitCode}: ${command}\n`;
                  }
                  if (terminalBuffer) {
                    workbenchStore.updateTerminalContent(terminalBuffer, diagnosticRound);
                  }
                  if (isManage.get() < 2) {
                    this.terminal?.write('\n$ ');
                  }
                  finish({ output: terminalBuffer, exitCode, streamEnded: true });
                }
              });

              // 命令可能带 cd 前缀（如 cd frontend && npm install），
              // 解析出子目录作为 cwd，保证在对应项目目录中执行
              const parsedCmd = parseCommandCwd(commandStr);
              const runCwd = parsedCmd.cwd || runDirHint;
              const runCommandStr = parsedCmd.command || commandStr;

              this.terminal?.write(`\n${runCommandStr}\n`);

              api
                .runCommand(
                  workbenchStore.siteUUID || '',
                  runCommandStr,
                  runCwd ? { cwd: runCwd, runId } : { runId },
                )
                .catch((err) => {
                  console.error('run command error', err);
                  terminalBuffer += `\n[execution error] ${runtimeText('执行失败', 'Execution error')}: ${String(err?.message || err)}\n`;
                  workbenchStore.updateTerminalContent(terminalBuffer, diagnosticRound);
                  finish({ output: terminalBuffer, exitCode: 1, streamEnded: true });
                });
            });
          }

          // 收集当前项目文件，发送到本地执行服务
          const filesMap: any = workbenchStore.files.get() || {};
          const files: Record<string, string> = {};
          for (const [fp, dirent] of Object.entries(filesMap)) {
            const d: any = dirent;
            if (d && d.type === 'file' && typeof d.content === 'string') {
              files[fp] = d.content;
            }
          }

          const response = await fetch(`http://${window.location.hostname}:3001/exec`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ files, projectId: workbenchStore.siteUUID || (sessionStorage.execProjectId ||= crypto.randomUUID()), cwd: runDirHint, start: startsPreview, command: commandStr }),
          });
          if (!response.ok) {
            const detail = (await response.text().catch(() => '')).slice(0, 16000);
            const output = `[execution error] ${runtimeText('执行失败', 'Execution error')}: ${command}: HTTP ${response.status} ${response.statusText}\n${detail}`;
            terminal.write(coloredText.red(output + '\n'));
            workbenchStore.updateTerminalContent(output, diagnosticRound);
            return { output, exitCode: 1, streamEnded: true };
          }

          if (!response.body) throw new Error(runtimeText('执行响应未包含输出流', 'Execution response has no stream'));
          const reader = response.body.getReader();
          return await new Promise<ExecutionResult>((resolve) => {
            let settled = false;
            let output = '';
            const finish = (exitCode: number) => {
              if (settled) return;
              settled = true;
              workbenchStore.updateTerminalContent(output, diagnosticRound);
              resolve({ output, exitCode, streamEnded: true });
            };
            let syncTimer: ReturnType<typeof setTimeout> | undefined;
            const syncOutput = () => {
              clearTimeout(syncTimer);
              syncTimer = undefined;
              workbenchStore.updateTerminalContent(output.replace(/\x1b\[[0-9;]*m/g, ''), diagnosticRound);
            };
            const write = (text: string) => {
              output = (output + text).slice(-200000);
              terminal.write(text.replace(/(?<!\r)\n/g, '\r\n'));
              if (!syncTimer) syncTimer = setTimeout(syncOutput, 150);
            };
            const consume = async () => {
              const decoder = new TextDecoder();
              let buffer = '';
              let ended = false;
              try {
                while (true) {
                  const { value, done } = await reader.read();
                  buffer += decoder.decode(value, { stream: !done });
                  let index;
                  while ((index = buffer.indexOf('\n\n')) !== -1) {
                    const event = buffer.slice(0, index);
                    buffer = buffer.slice(index + 2);
                    for (const line of event.split('\n')) {
                      if (!line.startsWith('data:')) continue;
                      const parsed = JSON.parse(line.slice(5));
                      if (parsed.status === 'data') write(String(parsed.data || ''));
                      if (parsed.status === 'error') write(`[execution error] ${String(parsed.data || runtimeText('命令执行失败', 'Command failed'))}\n`);
                      if (parsed.status === 'DONE' && parsed.domain) {
                        priviews.updatePreviews(parsed.domain.replace('localhost', window.location.hostname));
                        isWebStartDev.set(true);
                        workbenchStore.currentView.set('preview');
                        // Release the action queue while this local reader keeps streaming logs.
                        finish(0);
                      }
                      if (parsed.status === 'END') {
                        ended = true;
                        if (typeof parsed.output === 'string') output = parsed.output;
                        const code = typeof parsed.code === 'number' ? parsed.code : 1;
                        if (code !== 0 && !output.includes('[execution error]')) write(`\n[execution error] ${runtimeText('命令退出，退出码', 'Command exited with code')} ${code}: ${command}\n`);
                        write(`\n[${runtimeText('退出码', 'exit code')}: ${code}]\n$ `);
                        syncOutput();
                        finish(code);
                        return;
                      }
                    }
                  }
                  if (done) {
                    if (!ended) throw new Error(runtimeText('执行输出流已断开', 'Execution stream disconnected'));
                    return;
                  }
                }
              } catch (error) {
                write(`\n[execution error] ${String(error)}\n`);
                finish(1);
              } finally {
                syncOutput();
                reader.releaseLock();
              }
            };
            void consume();
          });
        } catch (error) {
          console.log('exe_npm error', error);
          this.#isStreaming = false;
          const output = `[execution error] ${runtimeText('执行失败', 'Execution error')}: ${command}\n${error instanceof Error ? error.message : String(error)}`;
          this.terminal?.write(coloredText.red(output + '\n'));
          workbenchStore.updateTerminalContent(output, diagnosticRound);
          // Do not rerun an install after an ambiguous transport failure: the
          // subprocess may still be running. Retain the actual failure instead.
          return { output, exitCode: 1, streamEnded: true };
        } finally {
          this.#isStreaming = false;
          workbenchStore.setBuildComplete(false);
          if (commandType && [2, 4].includes(commandType)) {
            chatStore.setKey('chatStatus', 'none');
          }
        }
      };

      // Retry logic only for npm install (commandType 1)
      if (commandType === 1) {
        let totalRetries = 3;
        let attempt = 0;
        while (attempt < totalRetries) {
          // 清空之前的记录
          if (attempt > 0 && isManage.get() <= 1) {
            workbenchStore.updateTerminalContent('');
            this.terminal?.write('$ npm install \n\n');
            if (isElectron) this.terminal.reset();
          }

          const result: any = await sendRequest(this.terminal);
          if (result.streamEnded) {
            return result;
          }
          attempt++;
          console.warn(`npm install stream did not end. Retrying attempt ${attempt}`);
        }
        return { output: '', exitCode: 1, streamEnded: true };
      } else {
        return (await sendRequest(this.terminal)) as any;
      }
    } else {
      this.#isStreaming = false;
      workbenchStore.setBuildComplete(false);
      return { output: '', exitCode: 1, streamEnded: true };
    }
  }

  appendAmp(oldStr: string) {
    return oldStr;
    if (isManage.get() < 2) return oldStr;
    // 去掉字符串末尾空格
    const str = oldStr.trimEnd();

    // 统计末尾连续 & 的数量
    const match = oldStr.match(/&+$/);
    const count = match ? match[0].length : 0;

    if (count === 1) {
      // 只有一个 & → 正常忽略
      return str;
    } else {
      // 没有或两个以上 & → 添加 ' &'
      return str + ' &';
    }
  }

  // 获取终端当前缓冲区的内容
  async getTerminalContent() {
    // 延迟函数
    await new Promise((resolve) => setTimeout(resolve, 1000));
    try {
      // @ts-ignore
      const buffer: any = this.terminal?.buffer?.active;
      let content = '';
      // 遍历所有的行，提取文本
      for (let i = 0; i < buffer.length; i++) {
        content += buffer.getLine(i).translateToString() + '\n';
      }
      return content;
    } catch (error) {
      console.error('getTerminalContent error', error);
      return '';
    }
  }

  // 设置页面可见性监听器
  #setupVisibilityListener() {
    const handleVisibilityChange = () => {
      this.#isPageVisible = document.visibilityState === 'visible';
      if (!this.#isPageVisible && this.#reader && this.#isStreaming) {
        // 页面失焦，取消读取
        this.#reader.cancel();
        this.#reader = null;
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    // 可以考虑在类销毁时移除监听器，但由于类没有明确的销毁方法，这里暂不处理
  }
}

export function newKiwiShellProcess() {
  return new KiwiShell();
}
