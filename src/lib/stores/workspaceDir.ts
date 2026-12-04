/**
 * 本地工作目录（项目根目录）配置。
 *
 * 存储策略（与 llmConfig 一致）：
 * - **主存储**：IndexedDB `kiwiHistory` → 对象仓库 `settings`，key 为 `workspace-dir`
 * - **内存缓存**：模块级变量，保证 getWorkspaceDir() 等同步调用可用
 * - **兼容兜底**：localStorage 同步写一份，IndexedDB 不可用时自动降级为纯 localStorage
 * - **Electron 双写**：桌面端同时通过 IPC 写入主进程 config.json，
 *   保证主进程落盘（fs:write-file / shell:run-command）使用的是同一份工作目录
 *
 * 启动流程：`hydrateWorkspaceDir()` 异步从 IndexedDB 加载到内存缓存，
 * 应用入口（main.tsx）在首屏渲染前 await，避免刷新后读到空目录。
 */
import { map } from 'nanostores';
import { createScopedLogger } from '~/utils/logger';
import { getAllSettings, openDatabase, setSetting } from '~/lib/persistence/db';
import { electronAPI, isElectron } from '~/lib/electronBridge';

const logger = createScopedLogger('WorkspaceDir');

/** IndexedDB settings 仓库中使用的 key（与 localStorage 的 key 保持一致，便于迁移） */
const WORKSPACE_DIR_KEY = 'workspace-dir';

/* ------------------------------------------------------------------ */
/* 内存缓存 + localStorage 兜底                                         */
/* ------------------------------------------------------------------ */

function readLocalString(key: string): string {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function writeLocalString(key: string, value: string) {
  try {
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    /* ignore：隐私模式或配额满时忽略 */
  }
}

function normalizeDir(raw: unknown): string {
  if (typeof raw !== 'string') {
    return '';
  }

  return raw.trim();
}

// 同步初始化（localStorage），保证模块加载后同步读取即可用
let workspaceDirCache: string = normalizeDir(readLocalString(WORKSPACE_DIR_KEY));

/** 工作目录变化时通知 UI（nanostores map，便于 useStore 订阅） */
export const workspaceDirStore = map<{ dir: string }>({ dir: workspaceDirCache });

/* ------------------------------------------------------------------ */
/* IndexedDB 连接（惰性、单例、失败自动降级）                            */
/* ------------------------------------------------------------------ */

let dbPromise: Promise<IDBDatabase | undefined> | null = null;

function getDb(): Promise<IDBDatabase | undefined> {
  if (!dbPromise) {
    dbPromise = openDatabase().catch((error) => {
      logger.error('openDatabase failed, fallback to localStorage', error);
      return undefined;
    });
  }

  return dbPromise;
}

/** 异步落库（不阻塞调用方，失败只记日志，localStorage 已有副本） */
function persistToDb(value: string) {
  void getDb()
    .then(async (db) => {
      if (!db) {
        return;
      }

      await setSetting(db, WORKSPACE_DIR_KEY, value);
    })
    .catch((error) => {
      logger.error('persist workspace-dir to IndexedDB failed', error);
    });
}

/* ------------------------------------------------------------------ */
/* 对外 API                                                            */
/* ------------------------------------------------------------------ */

/** 同步读取当前工作目录（未设置时返回空串，由调用方回退到默认目录） */
export function getWorkspaceDir(): string {
  return workspaceDirCache;
}

/**
 * 写入工作目录。
 * - 更新内存缓存 + 通知订阅者
 * - 同步写 localStorage 副本
 * - 异步写 IndexedDB
 * - Electron 下同时把路径同步给主进程（config.json），保证落盘目录一致
 */
export function setWorkspaceDir(dir: string) {
  const next = normalizeDir(dir);

  workspaceDirCache = next;
  workspaceDirStore.set({ dir: next });
  writeLocalString(WORKSPACE_DIR_KEY, next);
  persistToDb(next);

  if (isElectron && electronAPI?.setWorkingDir) {
    void electronAPI.setWorkingDir(next).catch((error) => {
      logger.error('sync workspace dir to Electron main process failed', error);
    });
  }
}

/**
 * 从 IndexedDB 加载工作目录到内存缓存（幂等，多次调用共享同一 Promise）。
 * - IndexedDB 有值 → 覆盖内存缓存，并回写 localStorage 保持一致
 * - IndexedDB 无值且 localStorage 有旧数据 → 迁移写入 IndexedDB
 * - IndexedDB 不可用 → 保持 localStorage 初始化结果
 */
let hydratePromise: Promise<void> | null = null;

export function hydrateWorkspaceDir(): Promise<void> {
  if (hydratePromise) {
    return hydratePromise;
  }

  hydratePromise = (async () => {
    const db = await getDb();

    if (!db) {
      return;
    }

    let stored: Record<string, any> = {};

    try {
      stored = await getAllSettings(db);
    } catch (error) {
      logger.error('read settings from IndexedDB failed', error);
      return;
    }

    const hasDbDir = stored[WORKSPACE_DIR_KEY] !== undefined;

    if (hasDbDir) {
      const dir = normalizeDir(stored[WORKSPACE_DIR_KEY]);

      workspaceDirCache = dir;
      workspaceDirStore.set({ dir });
      writeLocalString(WORKSPACE_DIR_KEY, dir);

      return;
    }

    // 迁移：IndexedDB 缺失而 localStorage 有旧数据时，写入 IndexedDB
    if (localStorage.getItem(WORKSPACE_DIR_KEY)) {
      try {
        await setSetting(db, WORKSPACE_DIR_KEY, workspaceDirCache);
        logger.info('migrated workspace-dir from localStorage to IndexedDB');
      } catch (error) {
        logger.error('migrate workspace-dir to IndexedDB failed', error);
      }
    }
  })();

  return hydratePromise;
}

/** 供调试使用：settings 仓库中工作目录的 key */
export const WORKSPACE_DIR_SETTING_KEY = WORKSPACE_DIR_KEY;
