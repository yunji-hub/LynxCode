
/**
 * Electron 窗口控制按钮（最小化 / 最大化 / 关闭）
 *
 * 背景：桌面端之前使用系统默认边框，但窗口关闭后进程未退出，
 * 用户会看到「点了 X 窗口没关掉」。
 * 这里额外提供一组自绘控制按钮，并通过 preload 暴露的 IPC 调用主进程动作，
 * 与系统边框按钮并存，任一入口都能正常工作。
 *
 * 浏览器环境下该组件直接返回 null，不影响 Web 版。
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isElectron, electronAPI } from '~/lib/electronBridge';

export function WindowControls() {
  const { t } = useTranslation();
  const [maximized, setMaximized] = useState(false);
  const [hovered, setHovered] = useState<null | 'min' | 'max' | 'close'>(null);

  useEffect(() => {
    if (!isElectron || !electronAPI) return;

    electronAPI
      .isWindowMaximized?.()
      .then((v) => setMaximized(Boolean(v)))
      .catch(() => {});

    const off = electronAPI.onWindowMaximizedChange?.((v: boolean) => setMaximized(Boolean(v)));
    return () => {
      off?.();
    };
  }, []);

  if (!isElectron || !electronAPI) return null;

  const btnBase =
    'w-[38px] h-[30px] flex items-center justify-center rounded-[4px] text-[13px] transition-colors select-none';

  const onMin = () => {
    electronAPI?.minimizeWindow?.();
  };

  const onMax = async () => {
    const next = await electronAPI?.toggleMaximizeWindow?.();
    setMaximized(Boolean(next));
  };

  const onClose = () => {
    electronAPI?.closeWindow?.();
  };

  return (
    <div className="flex items-center gap-[2px] mr-1" data-electron-window-controls="true">
      <button
        type="button"
        title={t('pageNavigation.minimize')}
        aria-label={t('pageNavigation.minimize')}
        onClick={onMin}
        onMouseEnter={() => setHovered('min')}
        onMouseLeave={() => setHovered(null)}
        className={btnBase}
        style={{
          color: 'var(--kiwi-elements-textPrimary, #333)',
          background: hovered === 'min' ? 'rgba(0,0,0,0.06)' : 'transparent',
        }}
      >
        <span className="i-ph:minus text-[14px]" />
      </button>

      <button
        type="button"
        title={t(maximized ? 'pageNavigation.restore' : 'pageNavigation.maximize')}
        aria-label={t(maximized ? 'pageNavigation.restore' : 'pageNavigation.maximize')}
        onClick={onMax}
        onMouseEnter={() => setHovered('max')}
        onMouseLeave={() => setHovered(null)}
        className={btnBase}
        style={{
          color: 'var(--kiwi-elements-textPrimary, #333)',
          background: hovered === 'max' ? 'rgba(0,0,0,0.06)' : 'transparent',
        }}
      >
        <span className={maximized ? 'i-ph:copy-simple text-[13px]' : 'i-ph:square text-[13px]'} />
      </button>

      <button
        type="button"
        title={t('pageNavigation.close')}
        aria-label={t('pageNavigation.close')}
        onClick={onClose}
        onMouseEnter={() => setHovered('close')}
        onMouseLeave={() => setHovered(null)}
        className={btnBase}
        style={{
          color: hovered === 'close' ? '#fff' : 'var(--kiwi-elements-textPrimary, #333)',
          background: hovered === 'close' ? '#e5484d' : 'transparent',
        }}
      >
        <span className="i-ph:x text-[14px]" />
      </button>
    </div>
  );
}

export default WindowControls;
