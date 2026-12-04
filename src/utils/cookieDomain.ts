const setCookitDomain = () => {
  const mode = import.meta.env.MODE;
  if (mode === 'development') {
    return window.origin.includes('example.com') ? { domain: '.example.com' } : {};
  } else {
    const hostname = window.location.hostname;
    if (hostname === 'localhost') return {};
    const hostArr = hostname.split('.');
    const domain = `.${hostArr.slice(-2).join('.')}`;
    return { domain };
  }
};

/**
 * 获取主域名（去掉子域名）
 * @param {string} host - 域名字符串，例如 "app.example.com"
 * @returns {string} 主域名，例如 "example.com"
 */
function getMainDomain(host: string) {
  const parts = host.split('.');
  if (parts.length <= 2) return host;
  return parts.slice(-2).join('.');
}

/**
 * 替换链接的主域名为当前页面主域名
 * @param {string} url - 要替换的链接
 * @param {boolean} keepProtocol - 是否保持原协议（默认 true）
 * @returns {string} 替换后的新链接
 */
export function replaceDomainWithCurrent(url: string, keepProtocol = true) {
  try {
    const currentHost = window.location.hostname;
    const currentMainDomain = getMainDomain(currentHost);

    const target = new URL(url, window.location.origin);
    const targetMainDomain = getMainDomain(target.hostname);

    // 替换域名部分
    const newHost = target.hostname.replace(targetMainDomain, currentMainDomain);

    // 组装新的 URL
    const newUrl = `${keepProtocol ? target.protocol : window.location.protocol}//${newHost}${target.pathname}${target.search}${target.hash}`;
    return newUrl;
  } catch (err) {
    console.warn('replaceDomainWithCurrent error:', err);
    return url;
  }
}

export function replaceHostWithCurrent(url: string) {
  if (import.meta.env.MODE === 'development') return url;
  try {
    const oldUrl = new URL(url);
    const current = window.location;
    // 使用当前页面的协议和主机（含端口）
    oldUrl.protocol = current.protocol;
    oldUrl.host = current.host;
    return oldUrl.toString();
  } catch (e) {
    console.error('URL 无效:', e);
    return url;
  }
}

// 检查 URL 可访问性的函数
export const checkUrlImagePath = async (url: string): Promise<boolean> => {
  try {
    return new Promise((resolve, reject) => {
      const newURL = new URL(url);
      const img = new Image();

      // ✅ 加载成功：说明是有效图片，且网络通畅
      img.onload = () => {
        resolve(true);
      };

      // ❌ 加载失败：可能是 404，可能是网络断了，也可能它根本不是张图片
      img.onerror = () => {
        resolve(false); // 或者 reject
      };

      img.src = `${newURL.origin}/test.png`; // 开始加载
    });
  } catch (error) {
    return false;
  }
};

export default setCookitDomain;

/**
 * 使用fetch API检测URL是否可以访问
 * @param {string} url - 要检测的URL
 * @param {number} timeout - 超时时间（毫秒），默认5000
 * @returns {Promise<{success: boolean, message: string, status?: number}>}
 */
export const checkUrlWithFetch = async (url: string, timeout = 25000) => {
  try {
    // 创建AbortController用于超时控制
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    // 发送HEAD请求（更高效）
    const newURL = new URL(url);
    const response = await fetch(newURL.origin, {
      method: 'HEAD',
      mode: 'no-cors', // 允许跨域检测（但只能检测网络连通性）
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; URL-Checker/1.0)',
      },
    });

    clearTimeout(timeoutId);

    // 如果是no-cors模式，response.status为0，但仍表示网络可达
    return {
      success: response.ok || response.status === 0,
      message: response.ok ? `URL可访问 (状态码: ${response.status})` : '网络可达但可能有限制',
      status: response.status,
    };
  } catch (error: any) {
    // 处理不同类型的错误
    let errorMessage = '访问失败';

    if (error.name === 'AbortError') {
      errorMessage = `请求超时 (${timeout}ms)`;
    } else if (error.name === 'TypeError') {
      errorMessage = '网络错误或URL格式不正确';
    } else if (error.message.includes('CORS')) {
      errorMessage = '跨域限制，但URL可能存在';
    } else {
      errorMessage = `错误: ${error.message}`;
    }

    console.error('checkUrlWithFetch error:', url, errorMessage);

    return {
      success: false,
      message: errorMessage,
      status: null,
    };
  }
};
