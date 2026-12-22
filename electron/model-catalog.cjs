function isOfficialCatalog(provider, endpoint) {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash || url.search) return false;
    if (provider === 'Kimi') return ['api.moonshot.cn', 'api.moonshot.ai'].includes(url.hostname) && url.pathname === '/v1/models';
    if (provider === 'Qwen') return (['dashscope.aliyuncs.com', 'dashscope-intl.aliyuncs.com', 'dashscope-us.aliyuncs.com', 'cn-hongkong.dashscope.aliyuncs.com'].includes(url.hostname) || /^[a-z0-9-]+\.[a-z0-9-]+\.maas\.aliyuncs\.com$/.test(url.hostname)) && url.pathname === '/compatible-mode/v1/models';
  } catch { /* Invalid endpoints never reach the native network layer. */ }
  return false;
}

async function fetchModelCatalog({ provider, endpoint, apiKey }, fetcher) {
  if (!isOfficialCatalog(provider, endpoint)) return { supported: false };
  if (typeof apiKey !== 'string' || !apiKey.trim() || apiKey.length > 16384) return { supported: true, ok: false, status: 401 };
  try {
    const response = await fetcher(endpoint, {
      method: 'GET', headers: { Authorization: `Bearer ${apiKey.trim()}` },
      redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) return { supported: true, ok: false, status: response.status };
    // Do not forward response headers, keys or provider error bodies to the renderer.
    const text = await response.text();
    if (text.length > 5 * 1024 * 1024) return { supported: true, ok: false, status: 0, error: 'invalid-catalog' };
    const data=JSON.parse(text);
    if(!Array.isArray(Array.isArray(data)?data:data?.data??data?.models))return {supported:true,ok:false,status:0,error:'invalid-catalog'};
    return { supported: true, ok: true, status: response.status, data };
  } catch (error) {
    return { supported: true, ok: false, status: 0, error: ['AbortError', 'TimeoutError'].includes(error?.name) ? 'timeout' : error instanceof SyntaxError ? 'invalid-catalog' : 'network' };
  }
}
module.exports = { isOfficialCatalog, fetchModelCatalog };
