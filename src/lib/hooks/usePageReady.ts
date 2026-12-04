import { useEffect, useState } from 'react';

/**
 * usePageReady Hook
 * 检测页面是否完全加载（React 渲染 + 所有资源）
 * 并统计加载耗时
 */
export function usePageReady() {
  const [isReady, setIsReady] = useState(false);
  const [loadTime, setLoadTime] = useState(0);

  useEffect(() => {
    const start = performance.now();

    function markAsReady() {
      if (!isReady) {
        const end = performance.now();
        setIsReady(true);
        setLoadTime(end - start);
      }
    }

    // Step 1: 等 React 渲染到屏幕（下一帧）
    const raf = requestAnimationFrame(() => {
      // Step 2: 如果资源都加载完了（包括图片）
      if (document.readyState === 'complete') {
        markAsReady();
      } else {
        // 否则监听 window.load
        window.addEventListener('load', markAsReady, { once: true });
      }
    });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('load', markAsReady);
    };
  }, []);

  return { isReady, loadTime };
}
