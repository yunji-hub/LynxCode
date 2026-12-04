import { map, atom } from 'nanostores';

export const chatStore = map({
  started: false,
  aborted: false,
  showChat: true,
  openStarted: false,
  openMenu: false,
  chatStatus: 'none',
});

// 渐变背景的显示切换
export const showBgStore = atom(true);
export const setShowBg = (value: boolean) => {
  showBgStore.set(value);
}

