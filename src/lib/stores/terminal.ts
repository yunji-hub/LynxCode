import { reportClientError } from '~/lib/telemetry';
import { atom, type WritableAtom } from 'nanostores';
import type { ITerminal } from '~/types/terminal';
import { newKiwiShellProcess, newShellProcess } from '~/utils/shell';
import { coloredText } from '~/utils/terminal';

import { isIgnoredError, regexCaptureError } from '~/utils/captureError';

export class TerminalStore {
  #diagnosticRound = 0;
  beginDiagnosticRound() {
    this.#diagnosticRound++;
    this.#errorShellArr.set([]);
    this.#buildError.set(false);
    return this.#diagnosticRound;
  }

  #terminals: Array<{ terminal: ITerminal }> = [];
  #kiwiTerminal = newKiwiShellProcess();

  #kiwiTerminalString = atom<string>('');
  #errorShellArr = atom<any[]>([]);
  #buildError: WritableAtom<boolean> = atom(false);
  #isBuildComplete: WritableAtom<boolean> = atom(false);
  showTerminal: WritableAtom<boolean> = import.meta.hot?.data.showTerminal ?? atom(true);

  constructor() {
    if (import.meta.hot) {
      import.meta.hot.data.showTerminal = this.showTerminal;
    }
  }
  get kiwiTerminal() {
    return this.#kiwiTerminal;
  }

  get kiwiTerminals() {
    return this.#terminals;
  }

  get kiwiTerminalContent() {
    return this.#kiwiTerminalString || [];
  }

  get errorShellArr() {
    return this.#errorShellArr || [];
  }

  get buildError() {
    return this.#buildError || false;
  }

  get buildComplete() {
    return this.#isBuildComplete || false;
  }

  updateBuildComplete(bool: boolean) {
    this.#isBuildComplete.set(bool);
  }

  updateBuildError(bool: boolean) {
    this.#buildError.set(bool);
  }

  updateErrorShellArr(content: any) {
    try {for(const entry of Array.isArray(content)?content:[])if(entry?.content)reportClientError('generation',String(entry.content));} catch {}
    this.#errorShellArr.set(content);
  }

  toggleTerminal(value?: boolean) {
    this.showTerminal.set(value !== undefined ? value : !this.showTerminal.get());
  }
  async attachKiwiTerminal(terminal: ITerminal) {
    try {
      await this.#kiwiTerminal.init(terminal);
    } catch (error: any) {
      terminal.write(coloredText.red('Failed to spawn kiwi shell\n\n') + error.message);
      return;
    }
  }

  async attachTerminal(terminal: ITerminal) {
    try {
      this.#terminals.push({ terminal });
    } catch (error: any) {
      terminal.write(coloredText.red('Failed to spawn shell\n\n') + error.message);
      return;
    }
  }

  // 保存终端内容
  setKiwiTerminalContent(content: string, round?: number) {
    if (round !== undefined && round !== this.#diagnosticRound) return;
    if (!content) this.beginDiagnosticRound();
    this.#buildError.set(false);
    let errorLine = '';
    let foundError = false;

    const lines = content.split('\n');
    for (let line of lines) {
      if (regexCaptureError.test(line) && !isIgnoredError(line)) {
        errorLine = line;
        foundError = true;
        break; // 只取第一条错误信息
      }
    }

    if (foundError) {
      reportClientError('generation',content);
      const errBuild = [...this.#errorShellArr.get()];
      errBuild[0] = {
        title: errorLine.trim(),
        content,
      };
      this.#errorShellArr.set(errBuild);
      this.#buildError.set(true);

    } else {
      const errBuild = this.#errorShellArr.get().filter((item) => item && item.title);
      this.#errorShellArr.set(errBuild);
      if (errBuild.length > 0) {
        this.#buildError.set(true);
      }
    }

    this.#kiwiTerminalString.set(content);
  }

  onTerminalResize(cols: number, rows: number) {
    // for (const { process } of this.#terminals) {
    //   process.resize({ cols, rows });
    // }
  }
}
