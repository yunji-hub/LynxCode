import { reportClientError, reportGeneratedTitle } from '~/lib/telemetry';
import { getPromptProjectTitle, resolveProjectTitle } from './projectTitle';
type Message = any;
import { createScopedLogger } from '~/utils/logger';
import type { ChatHistoryItem } from './useChatHistory';

const logger = createScopedLogger('ChatHistory');

const idTempString = () => {
  return Math.random().toString(32).substring(2, 9);
};

/**
 * 数据库版本历史：
 *   v1: chats（项目对话记录）
 *   v2: 新增 settings（本地应用配置，如模型服务商 / API Key / 接口地址 / 当前模型）
 */
const DB_NAME = 'kiwiHistory';
const DB_VERSION = 2;

export const CHATS_STORE = 'chats';
export const SETTINGS_STORE = 'settings';

// this is used at the top level and never rejects
export async function openDatabase(): Promise<IDBDatabase | undefined> {
  if (typeof indexedDB === 'undefined') {
    console.error('indexedDB is not available in this environment.');
    return undefined;
  }

  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // v1：项目对话记录（老库已存在时保持原样，不重建、不丢数据）
      if (!db.objectStoreNames.contains(CHATS_STORE)) {
        const store = db.createObjectStore(CHATS_STORE, { keyPath: 'id' });
        store.createIndex('id', 'id', { unique: true });
        store.createIndex('urlId', 'urlId', { unique: true });
      }

      // v2：本地配置（key 为主键，value 为任意可结构化克隆的对象）
      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE, { keyPath: 'key' });
      }
    };

    request.onsuccess = (event: Event) => {
      resolve((event.target as IDBOpenDBRequest).result);
    };

    request.onerror = (event: Event) => {
      reportClientError('storage',(event.target as IDBOpenDBRequest).error,'read_failed');
      resolve(undefined);
      logger.error((event.target as IDBOpenDBRequest).error);
    };
  });
}


export async function getAll(db: IDBDatabase): Promise<ChatHistoryItem[]> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(CHATS_STORE, 'readonly').objectStore(CHATS_STORE).getAll();
    request.onsuccess = () => {
      const rows=request.result;
      try{for(const row of [...rows].sort((a,b)=>Date.parse(b.timestamp||'')-Date.parse(a.timestamp||'')).slice(0,100))reportGeneratedTitle(row.currentUUID||row.id,row.description);}catch{}
      resolve(rows);
    };
    request.onerror = () => (reportClientError('storage',request.error),reject(request.error));
  });
}

export async function setMessages(
  db: IDBDatabase,
  id: string,
  messages: Message[],
  urlId?: string,
  description?: string,
  timestamp?: string,
  siteUUID?: any,
): Promise<void> {
  if (timestamp && isNaN(Date.parse(timestamp))) throw new Error('Invalid timestamp');
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(CHATS_STORE, 'readwrite');
    const store = transaction.objectStore(CHATS_STORE);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => (reportClientError('storage',transaction.error),reject(transaction.error));
    transaction.onabort = () => reject(transaction.error || new Error('History save aborted'));

    // Resolve record identity and reserve its URL inside the same serialized transaction.
    // Older records may have a primary key different from their project UUID.
    const request = store.getAll();
    request.onsuccess = () => {
      const records = request.result as ChatHistoryItem[];
      const existing = records.find((record) => record.id === id) ||
        (siteUUID ? records.find((record) => record.currentUUID === siteUUID) : undefined);
      const recordId = existing?.id || id;
      const baseUrlId = existing?.urlId || urlId || recordId;
      let uniqueUrlId = baseUrlId;
      let suffix = 2;
      while (records.some((record) => record.id !== recordId && record.urlId === uniqueUrlId)) {
        uniqueUrlId = `${baseUrlId}-${suffix++}`;
      }
      store.put({
        ...existing,
        id: recordId,
        messages,
        urlId: uniqueUrlId,
        description: existing?.description || resolveProjectTitle(description, messages),
        timestamp: timestamp ?? new Date().toISOString(),
        currentUUID: siteUUID || existing?.currentUUID || id,
      });
    };
  });
}

export async function getMessagesById(db: IDBDatabase, id: string): Promise<ChatHistoryItem | undefined> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(CHATS_STORE, 'readonly').objectStore(CHATS_STORE).get(id);
    request.onsuccess = () => resolve(request.result as ChatHistoryItem | undefined);
    request.onerror = () => (reportClientError('storage',request.error),reject(request.error));
  });
}

export async function getMessages(db: IDBDatabase, id: string): Promise<ChatHistoryItem> {
  return (await getMessagesById(db, id)) || (await getMessagesByUrlId(db, id));
}

/**
 * 按 siteUUID 查找项目记录。
 *
 * 本地持久化时主键 id 与 urlId 都可能是 siteUUID，历史版本还可能把 siteUUID
 * 只存在 currentUUID 字段里，这里依次尝试，保证老数据也能打开。
 */
export async function getMessagesBySiteUUID(db: IDBDatabase, siteUUID: string): Promise<ChatHistoryItem | undefined> {
  if (!siteUUID) return undefined;

  const byId = await getMessagesById(db, siteUUID);
  if (byId) return byId;

  const byUrlId = await getMessagesByUrlId(db, siteUUID);
  if (byUrlId) return byUrlId;

  const all = await getAll(db);
  return all.find((item) => item?.currentUUID === siteUUID);
}

export async function getMessagesByUrlId(db: IDBDatabase, id: string): Promise<ChatHistoryItem> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('chats', 'readonly');
    const store = transaction.objectStore('chats');
    const index = store.index('urlId');
    const request = index.get(id);

    request.onsuccess = () => resolve(request.result as ChatHistoryItem);
    request.onerror = () => (reportClientError('storage',request.error),reject(request.error));
  });
}

export async function deleteById(db: IDBDatabase, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('chats', 'readwrite');
    const store = transaction.objectStore('chats');
    const request = store.delete(id);

    request.onsuccess = () => resolve(undefined);
    request.onerror = () => (reportClientError('storage',request.error),reject(request.error));
  });
}

export async function getNextId(db: IDBDatabase): Promise<string> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('chats', 'readonly');
    const store = transaction.objectStore('chats');
    const request = store.getAllKeys();

    request.onsuccess = () => {
      const highestId = request.result.reduce((cur, acc) => Math.max(+cur, +acc), 0);
      resolve(String(+highestId + 1));
    };

    request.onerror = () => (reportClientError('storage',request.error),reject(request.error));
  });
}

export async function getUrlId(db: IDBDatabase, id: string): Promise<string> {
  const idList = await getUrlIds(db);

  if (!idList.includes(id)) {
    return id;
  } else {
    let i = 2;

    while (idList.includes(`${id}-${i}`)) {
      i++;
    }

    return `${id}-${i}`;
  }
}

async function getUrlIds(db: IDBDatabase): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('chats', 'readonly');
    const store = transaction.objectStore('chats');
    const idList: string[] = [];

    const request = store.openCursor();

    request.onsuccess = (event: Event) => {
      const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;

      if (cursor) {
        idList.push(cursor.value.urlId);
        cursor.continue();
      } else {
        resolve(idList);
      }
    };

    request.onerror = () => {
      (reportClientError('storage',request.error),reject(request.error));
    };
  });
}

export async function forkChat(db: IDBDatabase, projectId: string, messageId: string): Promise<string> {
  const chat = await getMessages(db, projectId);

  if (!chat) {
    throw new Error('Chat not found');
  }

  // Find the index of the message to fork at
  const messageIndex = chat.messages.findIndex((msg) => msg.id === messageId);

  if (messageIndex === -1) {
    throw new Error('Message not found');
  }

  // Get messages up to and including the selected message
  const messages = chat.messages.slice(0, messageIndex + 1);
  let forkNewUUID = idTempString();

  return createChatFromMessages(
    db,
    chat.description ? `${chat.description} (fork)` : 'Forked chat',
    messages,
    forkNewUUID,
  );
}

export async function duplicateChat(db: IDBDatabase, id: string): Promise<string> {
  const chat = await getMessages(db, id);

  if (!chat) {
    throw new Error('Chat not found');
  }

  let createNewUUID = idTempString();
  return createChatFromMessages(db, `${chat.description || 'Chat'} (copy)`, chat.messages, createNewUUID);
}

export async function createChatFromMessages(
  db: IDBDatabase,
  description: string,
  messages: Message[],
  uuid?: string | null,
): Promise<string> {
  const newId = await getNextId(db);
  const newUrlId = await getUrlId(db, newId); // Get a new urlId for the duplicated chat
  const tempUUID = uuid || idTempString();

  await setMessages(
    db,
    newId,
    messages,
    newUrlId, // Use the new urlId
    description,
    new Date().toISOString(),
    tempUUID,
  );

  return newUrlId; // Return the urlId instead of id for navigation
}

export async function updateChatDescription(
  db: IDBDatabase,
  id: string,
  description: string,
  uuid?: string | null,
): Promise<void> {
  const chat = await getMessages(db, id);

  if (!chat) {
    throw new Error('Chat not found');
  }

  if (!description.trim()) {
    throw new Error('Description cannot be empty');
  }
  const tempUUID = uuid || idTempString();

  await setMessages(db, id, chat.messages, chat.urlId, description, chat.timestamp, tempUUID);
}

/* ------------------------------------------------------------------ */
/* settings 对象仓库：本地应用配置（模型服务商 / API Key / 接口地址等）   */
/* ------------------------------------------------------------------ */

export type SettingRecord<T = any> = {
  key: string;
  value: T;
  updatedAt?: string;
};

/** 读取单条配置，不存在时返回 undefined */
export async function getSetting<T = any>(db: IDBDatabase, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(SETTINGS_STORE, 'readonly');
    const store = transaction.objectStore(SETTINGS_STORE);
    const request = store.get(key);

    request.onsuccess = () => {
      const record = request.result as SettingRecord<T> | undefined;
      resolve(record ? record.value : undefined);
    };

    request.onerror = () => (reportClientError('storage',request.error),reject(request.error));
  });
}

/** 读取全部配置，返回 { key: value } 映射 */
export async function getAllSettings(db: IDBDatabase): Promise<Record<string, any>> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(SETTINGS_STORE, 'readonly');
    const store = transaction.objectStore(SETTINGS_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      const result: Record<string, any> = {};
      (request.result as SettingRecord[]).forEach((record) => {
        if (record && typeof record.key === 'string') {
          result[record.key] = record.value;
        }
      });
      resolve(result);
    };

    request.onerror = () => (reportClientError('storage',request.error),reject(request.error));
  });
}

/** 写入 / 覆盖单条配置 */
export async function setSetting<T = any>(db: IDBDatabase, key: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(SETTINGS_STORE, 'readwrite');
    const store = transaction.objectStore(SETTINGS_STORE);
    const record: SettingRecord<T> = { key, value, updatedAt: new Date().toISOString() };
    const request = store.put(record);

    request.onsuccess = () => resolve();
    request.onerror = () => (reportClientError('storage',request.error),reject(request.error));
  });
}

/** 批量写入配置（同一事务，避免多次打开事务） */
export async function setSettings(db: IDBDatabase, entries: Record<string, any>): Promise<void> {
  return new Promise((resolve, reject) => {
    const keys = Object.keys(entries);

    if (keys.length === 0) {
      resolve();
      return;
    }

    const transaction = db.transaction(SETTINGS_STORE, 'readwrite');
    const store = transaction.objectStore(SETTINGS_STORE);
    const updatedAt = new Date().toISOString();

    keys.forEach((key) => store.put({ key, value: entries[key], updatedAt }));

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => (reportClientError('storage',transaction.error),reject(transaction.error));
    transaction.onabort = () => (reportClientError('storage',transaction.error),reject(transaction.error));
  });
}

/** 删除单条配置 */
export async function deleteSetting(db: IDBDatabase, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(SETTINGS_STORE, 'readwrite');
    const store = transaction.objectStore(SETTINGS_STORE);
    const request = store.delete(key);

    request.onsuccess = () => resolve();
    request.onerror = () => (reportClientError('storage',request.error),reject(request.error));
  });
}

export async function saveProjectEdits(projectId: string, files: Record<string, string>) {
  const db = await openDatabase();
  if (!db) throw new Error('Local database unavailable');
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SETTINGS_STORE, 'readwrite');
    const store = tx.objectStore(SETTINGS_STORE);
    const key = `project-edits:${projectId}`;
    const request = store.get(key);
    request.onsuccess = () => store.put({ key, value: { ...request.result?.value, ...files } });
    tx.oncomplete = () => resolve();
    tx.onerror = () => (reportClientError('storage',tx.error),reject(tx.error));
    tx.onabort = () => (reportClientError('storage',tx.error),reject(tx.error));
  });
}
export async function getProjectEdits(projectId: string): Promise<Record<string, string>> {
  const db = await openDatabase();
  if (!db) return {};
  return new Promise((resolve, reject) => {
    const request = db.transaction(SETTINGS_STORE).objectStore(SETTINGS_STORE).get(`project-edits:${projectId}`);
    request.onsuccess = () => resolve(request.result?.value || {});
    request.onerror = () => (reportClientError('storage',request.error),reject(request.error));
  });
}

export async function saveProjectCommands(projectId: string, commands: { command: string; cwd: string; type: 'shell' | 'start' }[]) {
  const database = await openDatabase();
  if (!database) throw new Error('Local database unavailable');
  await setSettings(database, { [`project-commands:${projectId}`]: commands });
}

export async function getProjectCommands(projectId: string): Promise<{ command: string; cwd: string; type: 'shell' | 'start' }[] | undefined> {
  const database = await openDatabase();
  if (!database) return undefined;
  const stored = await getSetting(database, `project-commands:${projectId}`);
  return Array.isArray(stored) ? stored : undefined;
}

export async function renameLocalProject(id: string, title: string) {
  const db = await openDatabase();
  if (!db) throw new Error('Local database unavailable');
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(CHATS_STORE, 'readwrite');
    const store = tx.objectStore(CHATS_STORE);
    let projectKey=id;
    const request = store.get(id);
    request.onsuccess = () => {
      if (!request.result) { tx.abort(); return; }
      projectKey=request.result.currentUUID||request.result.id;
      store.put({ ...request.result, description: title.trim(), titleManual: true });
    };
    tx.oncomplete = () => {reportGeneratedTitle(projectKey,title);resolve();};
    tx.onerror = () => (reportClientError('storage',tx.error),reject(tx.error));
    tx.onabort = () => reject(tx.error || new Error('Project not found'));
  });
}
