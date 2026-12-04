import { getEncoding } from 'istextorbinary';
import { map, type MapStore } from 'nanostores';
import { Buffer } from 'node:buffer';
import * as nodePath from 'node:path';
import { bufferWatchEvents } from '~/utils/buffer';
import { WORK_DIR } from '~/utils/constants';
import { computeFileModifications } from '~/utils/diff';
import { createScopedLogger } from '~/utils/logger';
import { unreachable } from '~/utils/unreachable';

const logger = createScopedLogger('FilesStore');

const utf8TextDecoder = new TextDecoder('utf8', { fatal: true });

export interface File {
  type: 'file';
  content: string;
  isBinary: boolean;
}

export interface Folder {
  type: 'folder';
}

type Dirent = File | Folder;

export type FileMap = Record<string, Dirent | undefined>;

export class FilesStore {
  /**
   * Tracks the number of files without folders.
   */
  #size = 0;

  /**
   * @note Keeps track all modified files with their original content since the last user message.
   * Needs to be reset when the user sends another message and all changes have to be submitted
   * for the model to be aware of the changes.
   */
  #modifiedFiles: Map<string, string> = import.meta.hot?.data.modifiedFiles ?? new Map();

  /**
   * Map of files that matches the state of WebContainer.
   */
  files: MapStore<FileMap> = import.meta.hot?.data.files ?? map({});

  #locks: Map<string, Promise<void>> = new Map();

  get filesCount() {
    return this.#size;
  }

  constructor() {
    if (import.meta.hot) {
      import.meta.hot.data.files = this.files;
      import.meta.hot.data.modifiedFiles = this.#modifiedFiles;
    }

    this.#init();
  }

  getFile(filePath: string) {
    const dirent = this.files.get()[filePath];

    if (dirent?.type !== 'file') {
      return undefined;
    }

    return dirent;
  }

  getFolder(folderPath: string) {
    const dirent = this.files.get()[folderPath];

    if (dirent?.type !== 'folder') {
      return undefined;
    }
    return dirent;
  }

  createFilesFolder(folderPath: string) {
    return new Promise((resolve) => {
      if (!this.getFolder(folderPath)) {
        this.files.setKey(`${WORK_DIR}/${folderPath}`, { type: 'folder' });
        resolve(true);
      } else {
        resolve(true);
      }
    });
  }

  async createOrUpdateFile(action: any) {
    const { filePath, content: fileContent, type } = action;
    const fullPath = `${WORK_DIR}/${filePath}`;
    const prev = this.#locks.get(fullPath) ?? Promise.resolve();

    let resolveLock: () => void;
    const current = new Promise<void>((resolve) => (resolveLock = resolve));
    this.#locks.set(fullPath, current);

    try {
      await prev;

      return new Promise(async (resolve) => {
        // 👇 这部分一定是在上一次执行完之后
        this.files.setKey(fullPath, {
          type: 'file',
          content: fileContent,
          isBinary: false,
        });
        resolve(true);
      });
    } finally {
      // @ts-ignore
      resolveLock && resolveLock?.();
      if (this.#locks.get(fullPath) === current) {
        this.#locks.delete(fullPath);
      }
    }

    // return new Promise(async (resolve) => {
    //   // let content = '';
    //   // const isBinary = isBinaryFile(fileContent);
    //   // if (!isBinary) {
    //   //   content = this.#decodeFileContent(fileContent);
    //   // } else {
    //   //   content = fileContent;
    //   // }
    //   this.files.setKey(`${fullPath}`, { type: 'file', content: fileContent, isBinary: false });
    //   resolve(true);
    // });
  }

  populateFiles(files: Record<string, string>) {
    const currentFiles = this.files.get();
    const updates: FileMap = {};
    let newCount = 0;

    for (const [filePath, content] of Object.entries(files)) {
      if (!currentFiles[filePath]) {
        newCount++;
      }
      updates[filePath] = { type: 'file', content, isBinary: false };
    }

    this.files.set({ ...currentFiles, ...updates });
    this.#size += newCount;
  }

  getFileModifications() {
    return computeFileModifications(this.files.get(), this.#modifiedFiles);
  }

  resetFileModifications() {
    this.#modifiedFiles.clear();
  }

  /** 切换 / 新建项目时清空文件树，避免上一个项目的文件残留在工作台 */
  reset() {
    this.files.set({});
    this.#modifiedFiles.clear();
    this.#locks.clear();
    this.#size = 0;
  }

  async saveFile(filePath: string, content: string) {
    try {
      if (!filePath) {
        throw new Error(`EINVAL: invalid file path, write '${filePath}'`);
      }

      // 检查文件是否存在
      const file = this.getFile(filePath);
      if (!file) {
        throw new Error(`ENOENT: no such file, open '${filePath}'`);
      }

      const oldContent = this.getFile(filePath)?.content;
      if (!oldContent) {
        unreachable('Expected content to be defined');
      }

      if (!this.#modifiedFiles.has(filePath)) {
        this.#modifiedFiles.set(filePath, oldContent);
      }

      // we immediately update the file and don't rely on the `change` event coming from the watcher
      this.files.setKey(filePath, { type: 'file', content, isBinary: false });

      logger.info(`File updated filePath = ${filePath}`);
    } catch (error) {
      logger.error('Failed to update file content\n\n', error);

      throw error;
    }
  }

  async #init() {}

  #processEventBuffer(events: Array<any>) {
    const watchEvents = events.flat(2);

    for (const { type, path, buffer } of watchEvents) {
      // remove any trailing slashes
      const sanitizedPath = path.replace(/\/+$/g, '');

      switch (type) {
        case 'add_dir': {
          // we intentionally add a trailing slash so we can distinguish files from folders in the file tree
          this.files.setKey(sanitizedPath, { type: 'folder' });
          break;
        }
        case 'remove_dir': {
          this.files.setKey(sanitizedPath, undefined);

          for (const [direntPath] of Object.entries(this.files)) {
            if (direntPath.startsWith(sanitizedPath)) {
              this.files.setKey(direntPath, undefined);
            }
          }

          break;
        }
        case 'add_file':
        case 'change': {
          if (type === 'add_file') {
            this.#size++;
          }

          let content = '';

          /**
           * @note This check is purely for the editor. The way we detect this is not
           * bullet-proof and it's a best guess so there might be false-positives.
           * The reason we do this is because we don't want to display binary files
           * in the editor nor allow to edit them.
           */
          const isBinary = isBinaryFile(buffer);

          if (!isBinary) {
            content = this.#decodeFileContent(buffer);
          }

          this.files.setKey(sanitizedPath, { type: 'file', content, isBinary });

          break;
        }
        case 'remove_file': {
          this.#size--;
          this.files.setKey(sanitizedPath, undefined);
          break;
        }
        case 'update_directory': {
          // we don't care about these events
          break;
        }
      }
    }
  }

  #decodeFileContent(buffer?: Uint8Array) {
    if (!buffer || buffer.byteLength === 0) {
      return '';
    }

    try {
      return utf8TextDecoder.decode(buffer);
    } catch (error) {
      console.log(error);
      return '';
    }
  }
}

function isBinaryFile(buffer: Uint8Array | undefined) {
  if (buffer === undefined) {
    return false;
  }
  return getEncoding(convertToBuffer(buffer), { chunkLength: 100 }) === 'binary';
}

/**
 * Converts a `Uint8Array` into a Node.js `Buffer` by copying the prototype.
 * The goal is to  avoid expensive copies. It does create a new typed array
 * but that's generally cheap as long as it uses the same underlying
 * array buffer.
 */
function convertToBuffer(view: Uint8Array): Buffer {
  return Buffer.from(view.buffer, view.byteOffset, view.byteLength);
}
