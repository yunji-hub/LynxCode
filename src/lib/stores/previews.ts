import { atom } from 'nanostores';
import { boolean } from 'zod';
import { unreachable } from '~/utils/unreachable';

export interface PreviewInfo {
  port: number;
  ready: boolean;
  baseUrl: string;
}

export class PreviewsStore {
  previews = atom<string>('');
  buildCommandType = atom<number>(0);

  constructor() {
    /**
     * {
    "port": 5173,
    "ready": true,
    "baseUrl": "https://go43evs18f1lph73hm8x3cybh3c0m2-g0r2--5173--33edf5bb.local-corp.webcontainer-api.io"
}
     */
  }

  updatePreviews(previews: string) {
    if (!previews) {
      unreachable('Previews not found')
    } else {
      this.previews.set(previews);
    }
  }

  updateBuildCommandType(type: number) {
    this.buildCommandType.set(type);
  }

  /** 切换 / 新建项目时清掉上一个项目的预览地址与构建命令类型 */
  reset() {
    this.previews.set('');
    this.buildCommandType.set(0);
  }
}
