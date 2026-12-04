export function injectIframeDebugger(iframe: HTMLIFrameElement) {
  try {
    console.log('开始脚本注入:');
    const script = iframe.contentDocument?.createElement('script');
    if (script) {
      script.innerHTML = `
        console.error = (function(original) {
          return function(...args) {
            parent.postMessage({ type: 'iframe_runtime_error', error: { message: args[0]?.message || args[0], stack: args[0]?.stack } }, '*');
            original.apply(console, args);
          };
        })(console.error);
        
        window.onerror = function(message, source, lineno, colno, error) {
          parent.postMessage({ type: 'iframe_runtime_error', error: { message, source, lineno, colno, stack: error?.stack } }, '*');
        };
      `;
      iframe.contentDocument.head.appendChild(script);
      console.log('注入完成:');
    }
  } catch (e) {
    console.warn('调试脚本注入失败:', e);
  }
}
