/**
 * Electron 桥：检测是否运行在 Electron 中，并封装 preload 暴露的 API。
 * 非 Electron（浏览器）环境下 API 为 null，调用方需自行回退。
 */

export interface ElectronCommandOutput {
  /** data = 正常输出，error = 进程出错，END = 执行结束，cwd = 实际执行目录 */
  status: 'data' | 'error' | 'END' | 'cwd';
  /** 本次执行的唯一标识，渲染层用于过滤上一次执行残留的输出 */
  runId?: string;
  data?: string;
  /** cwd 事件中的绝对执行目录 */
  cwd?: string;
  /** END 事件中的退出码 */
  code?: number;
}

export interface ElectronAPI {
  isElectron: boolean;
  fetchModelCatalog?: (request: {provider:string;endpoint:string;apiKey:string}) => Promise<{supported:boolean;ok?:boolean;status?:number;data?:unknown;error?:string}>;
  setLanguage?: (language: string) => void;
  setTheme: (theme: 'dark' | 'light') => Promise<void>;
  getWorkingDir: () => Promise<string>;
  getProjectDir: (siteUUID: string) => Promise<string>;
  openProjectDir: (siteUUID: string) => Promise<void>;
  /** 把渲染层保存的工作目录同步给主进程（写入 config.json） */
  setWorkingDir: (dir: string) => Promise<string>;
  selectDirectory: () => Promise<string | null>;
  editFiles: (siteUUID: string, edits: unknown[]) => Promise<{ files: Record<string, string> }>;
  writeFile: (siteUUID: string, relPath: string, content: string) => Promise<{ ok: boolean; path: string }>;
  runCommand: (
    siteUUID: string,
    command: string,
    options?: { cwd?: string; runId?: string },
  ) => Promise<{ ok: boolean; runId?: string; cwd?: string }>;
  stopCommand: () => Promise<{ ok: boolean }>;
  /** 窗口控制（仅无边框自绘标题栏使用） */
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isWindowMaximized: () => Promise<boolean>;
  onWindowMaximizedChange: (callback: (maximized: boolean) => void) => () => void;
  onCommandOutput: (callback: (data: ElectronCommandOutput) => void) => () => void;
}

const api = (typeof window !== 'undefined' ? (window as any).electronAPI : undefined) as ElectronAPI | undefined;

export const isElectron = Boolean(api?.isElectron);
export const electronAPI: ElectronAPI | null = isElectron ? api! : null;
