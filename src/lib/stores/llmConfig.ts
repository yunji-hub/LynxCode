import { modelDisplayName } from '~/lib/modelDisplay';
/**
 * 本地模型配置：当前选中的 provider / model，以及各 provider 的 API Key、自定义 baseUrl。
 *
 * 存储策略（v2 起）：
 * - **主存储**：IndexedDB `kiwiHistory` → 对象仓库 `settings`（key: `llm-config` / `llm-api-keys` / `llm-providers`）
 * - **内存缓存**：模块级变量，保证 getApiKeys() / getProviderSettings() 等同步调用可用（调用方无需改成 async）
 * - **兼容兜底**：localStorage 仍同步写入一份，IndexedDB 不可用时自动降级为纯 localStorage；
 *   首次启动时若 IndexedDB 为空而 localStorage 有旧数据，自动迁移到 IndexedDB（迁移后保留 localStorage 副本）
 *
 * 启动流程：模块加载时先用 localStorage 完成同步初始化 → `hydrateLlmConfig()` 异步用 IndexedDB 覆盖内存缓存。
 * 应用入口（App.tsx）会 await 该函数，确保首屏渲染前配置已就绪。
 */
import { map } from 'nanostores';
import { DEFAULT_MODEL, DEFAULT_PROVIDER, PROVIDER_LIST } from '~/utils/constants';
import { createScopedLogger } from '~/utils/logger';
import { getAllSettings, openDatabase, setSetting, SETTINGS_STORE } from '~/lib/persistence/db';

const logger = createScopedLogger('LlmConfig');

export type LlmConfig = {
  provider: string;
  model: string;
};

export type ProviderSetting = { baseUrl?: string; enabled?: boolean };

/** IndexedDB settings 仓库中使用的 key（与 localStorage 的 key 保持一致，便于迁移） */
const CONFIG_KEY = 'llm-config';
const API_KEYS_KEY = 'llm-api-keys';
const PROVIDERS_KEY = 'llm-providers';

const DEFAULT_PROVIDER_NAME = DEFAULT_PROVIDER?.name || 'OpenAI';

/* ------------------------------------------------------------------ */
/* 内存缓存 + localStorage 兜底                                         */
/* ------------------------------------------------------------------ */

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);

    if (!raw) {
      return fallback;
    }

    const parsed = JSON.parse(raw);

    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore：隐私模式或配额满时忽略 */
  }
}

function normalizeConfig(raw: any): LlmConfig {
  return {
    provider: raw?.provider || DEFAULT_PROVIDER_NAME,
    model: typeof raw?.model === 'string' ? raw.model : raw?.model ? String(raw.model) : DEFAULT_MODEL,
  };
}

function normalizeApiKeys(raw: any): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }

  const result: Record<string, string> = {};

  Object.keys(raw).forEach((name) => {
    const value = raw[name];

    if (typeof value === 'string' && value) {
      result[name] = value;
    }
  });

  return result;
}

function normalizeProviderSettings(raw: any): Record<string, ProviderSetting> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }

  const result: Record<string, ProviderSetting> = {};

  Object.keys(raw).forEach((name) => {
    const item = raw[name];

    if (!item || typeof item !== 'object') {
      return;
    }

    const setting: ProviderSetting = {};

    if (typeof item.baseUrl === 'string') {
      setting.baseUrl = item.baseUrl;
    }

    if (typeof item.enabled === 'boolean') {
      setting.enabled = item.enabled;
    }

    result[name] = setting;
  });

  return result;
}

// 同步初始化（localStorage），保证模块加载后同步读取即可用
let configCache: LlmConfig = normalizeConfig(readLocalJson(CONFIG_KEY, null));
let apiKeysCache: Record<string, string> = normalizeApiKeys(readLocalJson(API_KEYS_KEY, {}));
let providerSettingsCache: Record<string, ProviderSetting> = normalizeProviderSettings(
  readLocalJson(PROVIDERS_KEY, {}),
);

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
function persistToDb(key: string, value: unknown) {
  void getDb()
    .then(async (db) => {
      if (!db) {
        return;
      }

      await setSetting(db, key, value);
    })
    .catch((error) => {
      logger.error(`persist ${key} to IndexedDB failed`, error);
    });
}

/* ------------------------------------------------------------------ */
/* 当前 provider / model                                               */
/* ------------------------------------------------------------------ */

export const llmConfigStore = map<LlmConfig>(configCache);

llmConfigStore.subscribe((cfg) => {
  configCache = cfg;
  writeLocalJson(CONFIG_KEY, cfg);
  persistToDb(CONFIG_KEY, cfg);
});

export function setLlmProvider(provider: string) {
  llmConfigStore.setKey('provider', provider);
  llmConfigStore.setKey('model', '');
}

export function setLlmModel(model: string) {
  llmConfigStore.setKey('model', model);
}

/* -------------------- API Keys -------------------- */

export function getApiKeys(): Record<string, string> {
  return apiKeysCache;
}

export function setApiKey(provider: string, apiKey: string) {
  const keys = { ...apiKeysCache };

  if (apiKey) {
    keys[provider] = apiKey;
  } else {
    delete keys[provider];
  }

  apiKeysCache = keys;
  writeLocalJson(API_KEYS_KEY, keys);
  persistToDb(API_KEYS_KEY, keys);
}

/* -------------------- Provider settings (baseUrl 等) -------------------- */

export function getProviderSettings(): Record<string, ProviderSetting> {
  return providerSettingsCache;
}

export function setProviderSettings(name: string, settings: ProviderSetting) {
  const all = { ...providerSettingsCache };
  all[name] = { ...all[name], ...settings };

  providerSettingsCache = all;
  writeLocalJson(PROVIDERS_KEY, all);
  persistToDb(PROVIDERS_KEY, all);
}

/* -------------------- 读取当前可用的模型调用配置 -------------------- */

export function getLlmConfig() {
  const cfg = llmConfigStore.get();
  const apiKeys = getApiKeys();
  const providerSettings = getProviderSettings();

  return {
    provider: cfg.provider,
    model: cfg.model,
    modelLabel: modelDisplayName(cfg.provider,cfg.model,PROVIDER_LIST.find(p=>p.name===cfg.provider)?.staticModels.find(m=>m.name===cfg.model)?.label),
    apiKey: apiKeys[cfg.provider] || '',
    baseUrl: providerSettings[cfg.provider]?.baseUrl || '',
  };
}

/* ------------------------------------------------------------------ */
/* 启动预热：IndexedDB 为主，localStorage 为迁移来源                     */
/* ------------------------------------------------------------------ */

let hydratePromise: Promise<void> | null = null;

/**
 * 从 IndexedDB 加载配置到内存缓存（幂等，多次调用共享同一 Promise）。
 * - IndexedDB 有值 → 覆盖内存缓存，并回写 localStorage 保持一致
 * - IndexedDB 无值且 localStorage 有旧数据 → 迁移写入 IndexedDB
 * - IndexedDB 不可用 → 保持 localStorage 初始化结果
 */
export function hydrateLlmConfig(): Promise<void> {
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

    const hasDbConfig = stored[CONFIG_KEY] !== undefined;
    const hasDbApiKeys = stored[API_KEYS_KEY] !== undefined;
    const hasDbProviders = stored[PROVIDERS_KEY] !== undefined;

    if (hasDbConfig) {
      const cfg = normalizeConfig(stored[CONFIG_KEY]);
      configCache = cfg;
      llmConfigStore.set(cfg);
      writeLocalJson(CONFIG_KEY, cfg);
    }

    if (hasDbApiKeys) {
      const keys = normalizeApiKeys(stored[API_KEYS_KEY]);
      apiKeysCache = keys;
      writeLocalJson(API_KEYS_KEY, keys);
    }

    if (hasDbProviders) {
      const settings = normalizeProviderSettings(stored[PROVIDERS_KEY]);
      providerSettingsCache = settings;
      writeLocalJson(PROVIDERS_KEY, settings);
    }

    // 迁移：IndexedDB 缺失而 localStorage 有旧数据时，写入 IndexedDB
    const migrate: Record<string, any> = {};

    if (!hasDbConfig && localStorage.getItem(CONFIG_KEY)) {
      migrate[CONFIG_KEY] = configCache;
    }

    if (!hasDbApiKeys && localStorage.getItem(API_KEYS_KEY)) {
      migrate[API_KEYS_KEY] = apiKeysCache;
    }

    if (!hasDbProviders && localStorage.getItem(PROVIDERS_KEY)) {
      migrate[PROVIDERS_KEY] = providerSettingsCache;
    }

    if (Object.keys(migrate).length > 0) {
      try {
        await Promise.all(Object.entries(migrate).map(([key, value]) => setSetting(db, key, value)));
        logger.info(`migrated ${Object.keys(migrate).join(', ')} from localStorage to IndexedDB`);
      } catch (error) {
        logger.error('migrate llm config to IndexedDB failed', error);
      }
    }
  })();

  return hydratePromise;
}

/** 供调试使用：settings 仓库名 */
export const LLM_SETTINGS_STORE = SETTINGS_STORE;
