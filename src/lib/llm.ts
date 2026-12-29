import { runtimeText } from '~/locales/runtimeText';
/**
 * 本地模型调用层：前端直连用户配置的模型服务（14 家 provider），
 * 返回可读文本流（ReadableStream<Uint8Array>），供 useChat / usePromptEnhancer 消费。
 * 无第三方依赖，基于 fetch + SSE 解析。
 */

import { reportClientError, observeClientOperation } from './telemetry';

export type ChatMessage = {
  role: 'user' | 'assistant' | 'system';
  content: string;
  /** base64 图片（data URL 或裸 base64），仅 user 消息使用 */
  images?: string[];
};

export type StreamChatOptions = {
  provider: string;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  system?: string;
  messages: ChatMessage[];
  signal?: AbortSignal;
  /**
   * 未指定业务时默认关闭推理；仅思考型号按模型能力使用。
   */
  disableThinking?: boolean;
  thinkingTask?: 'generation' | 'repair' | 'visual' | 'prompt-enhancement' | 'title';
  maxTokens?: number;
  onFinishReason?: (reason: string) => void;
};

/** Official specifications checked 2026-12-24. Unknown/legacy snapshots are
 * negotiated against the selected endpoint's explicit parameter range, never
 * assigned another model's limits. No messages are shortened or models changed.
 * https://platform.kimi.com/docs/api/chat
 * https://platform.kimi.com/docs/api/models-overview
 * https://www.alibabacloud.com/help/en/model-studio/text-generation-model
 */
export function modelOutputCeiling(provider: string, model: string, thinking = false): number | undefined {
  const id = model.toLowerCase();
  if (provider === 'Kimi') {
    // Kimi automatically reduces generation to the remaining context. K2's
    // context ceiling is not a promise of this many visible output tokens.
    if (/^kimi-k3(?:[.-]|$)/.test(id)) return 1048576;
    // 640000 cannot increase a 256K context window. This is an upper bound,
    // not a claim that 256K visible output fits alongside the user's input.
    if (/^kimi-k2(?:[.-]|$)/.test(id)) return 262144;
    const legacy = /^moonshot-v1-(8|32|128)k(?:-vision-preview)?$/.exec(id);
    if (legacy) return Number(legacy[1]) * 1024;
    return undefined;
  }
  if (provider === 'Deepseek') {
    // Official V4 API: max_tokens 1..393216 (384K), including thinking.
    if (/^deepseek-(?:flash|v4(?:[.-]|$))/.test(id)) return 393216;
    return undefined; // Never apply V4's limit to historical/custom models.
  }
  if (provider !== 'Qwen') return undefined;
  if (/^qwen4-max(?:$|-)/.test(id)) return thinking ? 262144 : 131072;
  if (/^qwen(?:3\.8-(?:max|flash)|3\.7-(?:max|plus))(?:$|-)/.test(id)) return 131072;
  if (/^qwen(?:3\.7-flash|3\.6-(?:plus|flash|35b-a3b)|3\.5-(?:plus|flash))(?:$|-)/.test(id)) return 65536;
  // For an unknown Qwen snapshot the official default is its maximum output.
  // Omit the field rather than inventing a 1M limit and paying for a 400 retry.
  return undefined;
}

export function reportedTokenCeiling(detail: string): number | undefined {
  const match = detail.match(/(?:max_tokens|max_completion_tokens)[\s\S]{0,100}?(?:\[\s*1\s*,\s*([\d,]+)\s*\]|(?:at most|less than or equal to|maximum(?: value)?(?: is)?|<=)\s*([\d,]+))/i);
  const value = Number((match?.[1] || match?.[2] || '').replace(/,/g, ''));
  return Number.isSafeInteger(value) && value > 0 && value <= 1048576 ? value : undefined;
}

export function reportedRemainingOutput(detail: string): number | undefined {
  const context = detail.match(/maximum context length(?: is| of)?\s*([\d,]+)\s*tokens/i);
  const input = detail.match(/([\d,]+)\s*(?:in (?:the|your) messages|of text input|input tokens)/i);
  if (!context || !input || /of tool input/i.test(detail)) return undefined;
  const remaining = Number(context[1].replace(/,/g, '')) - Number(input[1].replace(/,/g, ''));
  return Number.isSafeInteger(remaining) && remaining > 0 && remaining <= 1048576 ? remaining : undefined;
}

const endpointOutputLimits = new Map<string, number>();

export function thinkingDisabled(opts: Pick<StreamChatOptions, 'provider' | 'model' | 'disableThinking' | 'thinkingTask'>): boolean {
  if (!['Kimi', 'Qwen', 'Deepseek'].includes(opts.provider)) return opts.disableThinking !== false;
  if (isReasoningOnlyModel(opts.provider, opts.model)) return false;
  if (opts.thinkingTask) return !['repair', 'visual'].includes(opts.thinkingTask);
  return opts.disableThinking !== false;
}

export function isReasoningOnlyModel(provider: string, model: string): boolean {
  const id = model.toLowerCase().split('/').pop() || '';
  const onlyThinking = provider === 'Kimi'
    ? /^kimi-k3(?:[.-]|$)|^kimi-k2\.7(?:$|-)|^kimi-(?:k2-)?thinking(?:$|-)/.test(id)
    : provider === 'Qwen'
      ? /^(?:qwq|qvq)(?:$|-)|(?:^|-)thinking(?:$|-)|^qwen3\.7-max-(?:preview|2026-05-17)$|^qwen3\.8-2\.4t-a95b(?:$|-)/.test(id)
      : provider === 'Deepseek' && /^(?:deepseek-reasoner|deepseek-r1)(?:$|-)/.test(id);
  return onlyThinking;
}

function qwenSupportsThinkingToggle(model: string): boolean {
  const id = model.toLowerCase();
  // Fixed Instruct and legacy models have no thinking mode to disable.
  if (/(?:^|-)instruct(?:$|-)/.test(id) || /^qwen3-coder(?:$|-)/.test(id)) return false;
  if (/^qwen[3-9]/.test(id) || /^qwen-flash(?:$|-)/.test(id)) return true;
  if (/^qwen-(?:plus|turbo)(?:$|-latest$)/.test(id)) return true;
  const snapshot = /^qwen-(?:plus|turbo)-(\d{4}-\d{2}-\d{2})$/.exec(id);
  return !!snapshot && snapshot[1] >= '2025-04-28';
}

/* ------------------------------------------------------------------ */
/* Provider 默认地址与 API 格式                                        */
/* ------------------------------------------------------------------ */

export type ApiFormat = 'openai' | 'anthropic' | 'google';

const PROVIDER_DEFAULTS: Record<string, { baseUrl: string; format: ApiFormat }> = {
  Kimi: { baseUrl: 'https://api.moonshot.cn/v1', format: 'openai' },
  Qwen: { baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', format: 'openai' },
  OpenAI: { baseUrl: 'https://api.openai.com/v1', format: 'openai' },
  OpenRouter: { baseUrl: 'https://openrouter.ai/api/v1', format: 'openai' },
  Deepseek: { baseUrl: 'https://api.deepseek.com/v1', format: 'openai' },
  Mistral: { baseUrl: 'https://api.mistral.ai/v1', format: 'openai' },
  xAI: { baseUrl: 'https://api.x.ai/v1', format: 'openai' },
  Groq: { baseUrl: 'https://api.groq.com/openai/v1', format: 'openai' },
  Together: { baseUrl: 'https://api.together.xyz/v1', format: 'openai' },
  Cohere: { baseUrl: 'https://api.cohere.ai/v1', format: 'openai' },
  HuggingFace: { baseUrl: 'https://router.huggingface.co/v1', format: 'openai' },
  Ollama: { baseUrl: 'http://localhost:11434/v1', format: 'openai' },
  LMStudio: { baseUrl: 'http://localhost:1234/v1', format: 'openai' },
  OpenAILike: { baseUrl: 'http://localhost:11434/v1', format: 'openai' },
  Anthropic: { baseUrl: 'https://api.anthropic.com', format: 'anthropic' },
  Google: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', format: 'google' },
};

export function getProviderBaseUrl(provider: string, baseUrl?: string): string {
  if (baseUrl) return baseUrl.replace(/\/+$/, '');
  return (PROVIDER_DEFAULTS[provider]?.baseUrl || 'http://localhost:11434/v1').replace(/\/+$/, '');
}

function getFormat(provider: string): ApiFormat {
  return PROVIDER_DEFAULTS[provider]?.format || 'openai';
}

/* ------------------------------------------------------------------ */
/* 请求构造                                                            */
/* ------------------------------------------------------------------ */

/** 把 base64（data URL 或裸 base64）规整为 { mimeType, data } */
function normalizeImage(img: string): { mimeType: string; data: string } {
  const match = /^data:(image\/[a-zA-Z+.-]+);base64,(.+)$/.exec(img);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/png', data: img };
}

function toDataUrl(img: string): string {
  if (img.startsWith('data:')) return img;
  return `data:image/png;base64,${img}`;
}

/** 构建单个消息的多模态 content（openai 兼容：text + image_url） */
function openAiContent(m: ChatMessage, highDetail = false): any {
  if (!m.images || m.images.length === 0) return m.content;
  return [
    { type: 'text', text: m.content },
    ...m.images.map((img) => ({ type: 'image_url', image_url: { url: toDataUrl(img), ...(highDetail ? { detail: 'high' } : {}) } })),
  ];
}

/** 构建单个消息的多模态 content（anthropic：text + image source） */
function anthropicContent(m: ChatMessage): any {
  if (!m.images || m.images.length === 0) return m.content;
  return [
    { type: 'text', text: m.content },
    ...m.images.map((img) => {
      const { mimeType, data } = normalizeImage(img);
      return { type: 'image', source: { type: 'base64', media_type: mimeType, data } };
    }),
  ];
}

/** 构建单个消息的多模态 parts（google：text + inline_data） */
function googleParts(m: ChatMessage): any[] {
  const parts: any[] = m.content ? [{ text: m.content }] : [];
  if (m.images) {
    for (const img of m.images) {
      const { mimeType, data } = normalizeImage(img);
      parts.push({ inline_data: { mime_type: mimeType, data } });
    }
  }
  return parts.length ? parts : [{ text: '' }];
}

/* ------------------------------------------------------------------ */
/* thinking / 推理模式开关                                              */
/* ------------------------------------------------------------------ */

/**
 * 已确认接受 `chat_template_kwargs.thinking = false` 的服务商（vLLM / SGLang 系）。
 * 注意：不能无差别注入，OpenAI 官方、Groq 等对未知字段会直接 400。
 */
const CHAT_TEMPLATE_THINKING_PROVIDERS = new Set(['Ollama', 'LMStudio', 'OpenAILike']);

/** 已确认接受 `reasoning: { enabled: false }` 的服务商（OpenRouter 统一网关） */
const REASONING_ENABLED_PROVIDERS = new Set(['OpenRouter']);

/** Gemini 2.5 系列才接受 thinkingConfig.thinkingBudget，其余模型不注入 */
function isGeminiThinkingModel(model: string): boolean {
  return /^gemini-2\.5/i.test(model);
}

/**
 * 按服务商和型号设置思考模式。其他服务商保持已有关闭逻辑。
 */
function applyThinkingForOpenAi(provider: string, model: string, body: Record<string, any>, disabled: boolean): void {
  if (provider === 'Qwen') {
    if (!isReasoningOnlyModel(provider, model) && qwenSupportsThinkingToggle(model)) body.enable_thinking = !disabled;
    return;
  }
  if (provider === 'Kimi') {
    if (/^kimi-k2\.[56](?:$|-)/i.test(model)) { body.thinking = { type: disabled ? 'disabled' : 'enabled' }; delete body.temperature; }
    return;
  }
  if (provider === 'Deepseek') {
    /*
     * DeepSeek V4 系列（deepseek-flash / deepseek-v4-pro）默认开启思考：
     * 请求成功后会先持续流式输出 reasoning_content，正文 content 要等思考结束才出现。
     * 前端只消费 content，因此表现为长时间“生成中”且没有回复。
     * 官方开关为 thinking.type = enabled / disabled；不能用其他服务商的字段代替。
     */
    if (!isReasoningOnlyModel(provider, model)) body.thinking = { type: disabled ? 'disabled' : 'enabled' };
    return;
  }

  if (!disabled) return;

  if (CHAT_TEMPLATE_THINKING_PROVIDERS.has(provider)) {
    body.chat_template_kwargs = { ...(body.chat_template_kwargs ?? {}), thinking: false };

    // 部分部署（vLLM / SGLang）通过顶层开关控制，二者同时给不会冲突
    body.enable_thinking = false;
    return;
  }

  if (REASONING_ENABLED_PROVIDERS.has(provider)) {
    body.reasoning = { ...(body.reasoning ?? {}), enabled: false };
    return;
  }

  // 其余厂商（OpenAI / Mistral / xAI / Groq / Together / Cohere / HuggingFace）保持原请求体
  void model;
}

function buildRequest(opts: StreamChatOptions): { url: string; headers: Record<string, string>; body: string } {
  const format = getFormat(opts.provider);
  const baseUrl = getProviderBaseUrl(opts.provider, opts.baseUrl);
  const disableThinking = thinkingDisabled(opts);

  if (format === 'anthropic') {
    const messages = opts.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role, content: anthropicContent(m) }));
    return {
      url: `${baseUrl}/v1/messages`,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': opts.apiKey || '',
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: opts.model,
        system: opts.system || '',
        messages,
        max_tokens: opts.maxTokens || 8192,
        stream: true,
        // extended thinking 只有在显式传 thinking 对象时才开启，这里固定不传即保持关闭
      }),
    };
  }

  if (format === 'google') {
    const contents = opts.messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: googleParts(m),
    }));
    const googleBody: Record<string, any> = {
      contents,
      systemInstruction: opts.system ? { parts: [{ text: opts.system }] } : undefined,
    };

    // Gemini 2.5 系列：thinkingBudget = 0 即关闭思考；老模型不认该字段，不注入
    if (disableThinking && isGeminiThinkingModel(opts.model)) {
      googleBody.generationConfig = {
        ...(googleBody.generationConfig ?? {}),
        thinkingConfig: { thinkingBudget: 0 },
      };
    }

    if (opts.maxTokens) googleBody.generationConfig = { ...googleBody.generationConfig, maxOutputTokens: opts.maxTokens };
    return {
      url: `${baseUrl}/models/${opts.model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(opts.apiKey || '')}`,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(googleBody),
    };
  }

  // OpenAI 兼容（OpenAI / OpenRouter / Deepseek / Mistral / xAI / Groq / Together / Cohere / HuggingFace / Ollama / LMStudio / OpenAILike）
  const messages = [
    ...(opts.system ? [{ role: 'system' as const, content: opts.system }] : []),
    ...opts.messages.map((m) => ({ role: m.role, content: openAiContent(m, opts.provider === 'OpenAI') })),
  ];
  const openAiBody: Record<string, any> = {
    model: opts.model,
    messages,
    stream: true,
    ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : opts.provider === "Deepseek" ? { max_tokens: /flash|v4/i.test(opts.model) ? 32768 : 8192 } : {}),
  };

  const ceiling = modelOutputCeiling(opts.provider, opts.model, !disableThinking);
  const key = `${baseUrl}\0${opts.provider}\0${opts.model}\0${disableThinking}`;
  const knownLimit = endpointOutputLimits.get(key) ?? ceiling;
  if (knownLimit) {
    const field = outputTokenField(opts.provider, opts.model);
    delete openAiBody.max_tokens;
    openAiBody[field] = knownLimit;
  }

  applyThinkingForOpenAi(opts.provider, opts.model, openAiBody, disableThinking);
  if (opts.provider === 'Kimi' && /^kimi-k3(?:[.-]|$)/i.test(opts.model)) {
    openAiBody.reasoning_effort = ['repair', 'visual'].includes(opts.thinkingTask || '') ? 'high' : 'low';
  }

  return {
    url: `${baseUrl}/chat/completions`,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${opts.apiKey || ''}`,
    },
    body: JSON.stringify(openAiBody),
  };
}

/* ------------------------------------------------------------------ */
/* SSE → 文本流                                                        */
/* ------------------------------------------------------------------ */

function extractDeltaText(format: ApiFormat, parsed: any): string | null {
  try {
    if (format === 'anthropic') {
      if (parsed?.type === 'content_block_delta' && parsed?.delta?.text) return parsed.delta.text;
      if (parsed?.delta?.text) return parsed.delta.text;
      return null;
    }
    if (format === 'google') {
      return parsed?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') ?? null;
    }
    return parsed?.choices?.[0]?.delta?.content ?? null;
  } catch {
    return null;
  }
}

function outputTokenField(provider: string, model: string): string {
  // Moonshot-v1 predates the newer completion parameter; keep its documented
  // max_tokens field instead of assuming all Kimi models share one contract.
  return provider === 'Kimi' && !/^moonshot-v1-/i.test(model) ? 'max_completion_tokens' : 'max_tokens';
}

/**
 * 把 provider 的 SSE 响应体转换为纯文本字节流。
 */
function sseToText(body: ReadableStream<Uint8Array>, format: ApiFormat, onFinishReason?: (reason: string) => void, enforceNonThinking = false): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = body.getReader();
      let buffer = '';
      let visibleText = false;

      const emit = (text: string) => {
        if (text) {if(text.trim()) visibleText = true; controller.enqueue(encoder.encode(text));}
      };

      let finished = false;
      const processLine = (line: string) => {
        if (!line.startsWith('data:')) return;
        const payload = line.slice(5).trim();
        if (!payload) return;
        if (payload === '[DONE]') { finished = true; return; }
        let parsed: any;
        try { parsed = JSON.parse(payload); } catch (error) { reportClientError('model_response', error, 'parse'); return; }
        if (parsed.error) throw new Error(parsed.error.message || JSON.stringify(parsed.error));
        if (enforceNonThinking && (parsed.choices?.[0]?.delta?.reasoning_content || parsed.choices?.[0]?.delta?.reasoning)) {
          throw new Error(runtimeText('模型服务端仍返回思考内容，关闭思考未生效，已停止本次生成；未自动切换模型。', 'The model still returned reasoning after it was disabled. Generation stopped; the selected model was not changed.'));
        }
        const reason = parsed.choices?.[0]?.finish_reason || parsed.delta?.stop_reason || parsed.candidates?.[0]?.finishReason;
        if (['content_filter','SAFETY','refusal'].includes(reason) || parsed.choices?.[0]?.delta?.refusal) reportClientError('model_response', null, 'refused');
        emit(extractDeltaText(format, parsed) ?? '');
        if (reason && onFinishReason) onFinishReason(reason);
        if (['length', 'max_tokens', 'MAX_TOKENS'].includes(reason)) {
          reportClientError('model_response', null, 'output_limit');
          // Close normally with finish metadata so queued final bytes are not
          // discarded by controller.error before the consumer reads them.
          if (onFinishReason) { finished = true; return; }
          throw Object.assign(new Error('Model output reached its token limit'), { code: 'MODEL_OUTPUT_LIMIT' });
        }
        if (reason || parsed.type === 'message_stop') finished = true;
      };
      try {
        while (!finished) {
          let timer: ReturnType<typeof setTimeout> | undefined;
          const { done, value } = await Promise.race([
            reader.read(),
            new Promise<never>((_, reject) => {
              timer = setTimeout(() => reject(new Error('Model response timed out after 120 seconds. Please retry.')), 120000);
            }),
          ]).finally(() => clearTimeout(timer));
          buffer += decoder.decode(value, { stream: !done });
          let newlineIndex;
          while (!finished && (newlineIndex = buffer.indexOf('\n')) !== -1) {
            processLine(buffer.slice(0, newlineIndex).trim());
            buffer = buffer.slice(newlineIndex + 1);
          }
          if (done) {
            if (!finished && buffer.trim()) processLine(buffer.trim());
            if (!finished) {
              reportClientError('model_response', null, 'interrupted');
              // Deliver queued bytes before signalling the interruption, just
              // as for a token-limit finish. Otherwise controller.error drops
              // the final received file bytes before useChat can preserve them.
              if (onFinishReason) onFinishReason('stream_interrupted');
              else throw Object.assign(new Error(runtimeText('模型响应流意外中断，未收到结束标记；已接收的文件会保留，请检查网络后继续。', 'The model response stream ended without a completion marker. Received files are preserved. Check your network before continuing.')), {code: 'MODEL_STREAM_INTERRUPTED'});
            }
            break;
          }
        }
        if (!visibleText) reportClientError('model_response', null, 'empty');
        controller.close();
      } catch (error) {
        reportClientError('model_response', error);
        controller.error(error);
      } finally {
        void reader.cancel().catch(() => {});
      }
    },
  });
}

/* ------------------------------------------------------------------ */
/* 主入口                                                              */
/* ------------------------------------------------------------------ */

export async function streamChat(opts: StreamChatOptions): Promise<Response> {
  const { url, headers, body } = buildRequest(opts);

  const send = (requestBody: string) => observeClientOperation('model_request', async () => {const response = await fetch(url, {
    method: 'POST',
    headers,
    body: requestBody,
    signal: opts.signal,
  });
    if(!response.ok) reportClientError('model_request', new Error(String(response.status)), response.status === 400 ? 'http' : undefined);
    return response;
  });
  let response = await send(body);
  let requestBody = body;
  for (let correction = 0; correction < 2 && response.status === 400 && ['Kimi', 'Qwen', 'Deepseek'].includes(opts.provider); correction++) {
    const detail = await response.clone().text();
    const limit = reportedTokenCeiling(detail);
    const request = JSON.parse(requestBody);
    const field = outputTokenField(opts.provider, opts.model);
    const available = limit ?? reportedRemainingOutput(detail);
    if (available && request[field] > available) {
      const key = `${getProviderBaseUrl(opts.provider, opts.baseUrl)}\0${opts.provider}\0${opts.model}\0${thinkingDisabled(opts)}`;
      // Remaining context is specific to this input and must never become a
      // smaller permanent output cap for subsequent requests.
      if (limit) endpointOutputLimits.set(key, limit);
      request[field] = available;
      requestBody = JSON.stringify(request);
      response = await send(requestBody);
    } else break;
  }

  if (!response.ok || !response.body) {
    if(response.ok) reportClientError('model_response',null,'empty');
    const raw = await response.text().catch(() => '');
    let detail: string = raw;

    // 尝试从服务商返回的 JSON 中提取友好错误信息（如 401 的 "Incorrect API key"）
    try {
      const parsed = JSON.parse(raw);
      detail = parsed?.error?.message || parsed?.message || parsed?.error || raw;
      if (typeof detail !== 'string') detail = JSON.stringify(detail);
    } catch {
      detail = raw;
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error(`${runtimeText('鉴权失败', 'Authentication failed')} (${response.status}): ${runtimeText('API Key 无效或未配置。', 'The API key is invalid or missing. ')}${String(detail).slice(0, 200)}`);
    }

    throw new Error(`${runtimeText('模型请求失败', 'Model request failed')} (${response.status}): ${String(detail).slice(0, 200)}`);
  }

  const format = getFormat(opts.provider);
  const textStream = sseToText(response.body, format, opts.onFinishReason,
    ['Kimi', 'Qwen', 'Deepseek'].includes(opts.provider) && thinkingDisabled(opts));

  return new Response(textStream, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
