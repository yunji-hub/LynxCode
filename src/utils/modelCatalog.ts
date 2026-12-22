import type { ModelInfo } from './types';

const catalogErrors: Record<string, string> = {};
export const getCatalogErrors = () => ({ ...catalogErrors });
export function clearCatalogError(provider:string) { delete catalogErrors[provider]; }
export function recordCatalogError(provider:string,error:unknown) {
  const message=error instanceof Error?error.message:'';
  catalogErrors[provider]=/^HTTP \d{3}$|^(network|timeout|invalid-catalog|empty-catalog)$/.test(message)?message:error instanceof Error&&['AbortError','TimeoutError'].includes(error.name)?'timeout':'network';
}

async function catalogResponse(provider:string,url:string,apiKey:string,headers:Record<string,string>,signal:AbortSignal){
  const bridge=typeof window!=='undefined'?(window as any).electronAPI?.fetchModelCatalog:undefined;
  if(bridge&&['Kimi','Qwen'].includes(provider)){
    const result=await bridge({provider,endpoint:url,apiKey});
    if(result.supported){
      if(!result.ok)throw new Error(result.status?`HTTP ${result.status}`:result.error||'network');
      return {ok:true,status:result.status,json:async()=>result.data};
    }
  }
  return fetch(url,{headers,signal});
}

const endpoints: Record<string, string> = {
  Kimi: 'https://api.moonshot.cn/v1/models',
  Qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1/models',
  OpenAI: 'https://api.openai.com/v1/models',
  Anthropic: 'https://api.anthropic.com/v1/models',
  Google: 'https://generativelanguage.googleapis.com/v1beta/models',
  Cohere: 'https://api.cohere.com/v1/models',
  Groq: 'https://api.groq.com/openai/v1/models',
  Deepseek: 'https://api.deepseek.com/v1/models',
  Mistral: 'https://api.mistral.ai/v1/models',
  xAI: 'https://api.x.ai/v1/models',
  HuggingFace: 'https://router.huggingface.co/v1/models',
  Together: 'https://api.together.xyz/v1/models',
};

export function uniqueModels(models: ModelInfo[]): ModelInfo[] {
  const seen = new Set<string>();
  return models.filter((model) => {
    if (!model.name?.trim() || !model.provider) return false;
    const key = `${model.provider}\0${model.name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Fetch the provider's actual catalog, including every page where applicable. */
export async function fetchProviderModels(provider: string, apiKey = '', baseUrl?: string): Promise<ModelInfo[]> {
  if (!endpoints[provider] || (!apiKey && provider !== 'HuggingFace')) return [];
  const endpoint = baseUrl ? `${baseUrl.replace(/\/+$/, '')}/models` : endpoints[provider];
  const headers: Record<string, string> = provider === 'Google'
    ? { 'x-goog-api-key': apiKey }
    : provider === 'Anthropic'
      ? { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }
      : apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
  const result: ModelInfo[] = [];
  const visited = new Set<string>();
  let cursor = '';
  // One deadline covers the whole paginated request, not each page separately.
  const signal = AbortSignal.timeout(10000);
  do {
    visited.add(cursor);
    const url = new URL(endpoint);
    if (provider === 'Google') {
      url.searchParams.set('pageSize', '1000');
      if (cursor) url.searchParams.set('pageToken', cursor);
    } else if (provider === 'Anthropic') {
      url.searchParams.set('limit', '1000');
      if (cursor) url.searchParams.set('after_id', cursor);
    } else if (provider === 'Cohere') {
      url.searchParams.set('endpoint', 'chat');
      url.searchParams.set('page_size', '1000');
      if (cursor) url.searchParams.set('page_token', cursor);
    }
    const response = await catalogResponse(provider,url.toString(),apiKey,headers,signal);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const rows = Array.isArray(payload) ? payload : payload.data ?? payload.models;
    if (!Array.isArray(rows)) throw new Error('invalid-catalog');
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const id = row.id ?? row.name;
      if (typeof id !== 'string' || !id.trim()) continue;
      if (provider === 'Qwen' && !/(^|\/)(qwen|qwq|qvq)(?:[-\d.]|$)/i.test(id)) continue;
      if (provider === 'Google' && !row.supportedGenerationMethods?.includes('generateContent')) continue;
      if (row.capabilities?.completion_chat === false) continue;
      if (provider === 'Together' && row.type && row.type !== 'chat') continue;
      if (provider === 'Cohere' && row.endpoints && !row.endpoints.includes('chat')) continue;
      // Model-only endpoints also return embedding, speech, image and moderation models.
      if (/(embed|rerank|whisper|tts|transcrib|moderation|dall-e|image|realtime|audio|sora|video|ocr)/i.test(id)) continue;
      result.push({
        name: provider === 'Google' ? id.replace(/^models\//, '') : id,
        label: row.displayName || row.display_name || row.name || id,
        provider,
        maxTokenAllowed: 8000,
      });
    }
    cursor = provider === 'Google' ? payload.nextPageToken
      : provider === 'Cohere' ? payload.next_page_token
        : provider === 'Anthropic' && payload.has_more ? payload.last_id : '';
  } while (cursor && !visited.has(cursor));
  return uniqueModels(result);
}
