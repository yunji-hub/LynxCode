/**
 * 本地模型调用层：前端直连用户配置的模型服务（14 家 provider），
 * 返回可读文本流（ReadableStream<Uint8Array>），供 useChat / usePromptEnhancer 消费。
 * 无第三方依赖，基于 fetch + SSE 解析。
 */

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
   * 是否关闭模型 thinking / 推理模式，默认开启（即默认关闭 thinking）。
   * 仅对已明确支持该开关的服务商注入对应参数，其余服务商保持原请求体，避免被严格校验拒掉。
   */
  disableThinking?: boolean;
  maxTokens?: number;
};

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
 * 向 OpenAI 兼容协议的请求体注入“关闭 thinking”参数。
 * 按服务商语义分派，未登记的服务商保持原样，保证现有可用的厂商不被影响。
 */
function applyDisableThinkingForOpenAi(provider: string, model: string, body: Record<string, any>): void {
  if (provider === 'Qwen') { body.enable_thinking = false; return; }
  if (provider === 'Kimi' && /^kimi-k2\.5(?:$|-)/.test(model)) { body.thinking = { type: 'disabled' }; delete body.temperature; return; }
  if (provider === 'Deepseek') {
    /*
     * DeepSeek V4 系列（deepseek-flash / deepseek-v4-pro）默认开启思考：
     * 请求成功后会先持续流式输出 reasoning_content，正文 content 要等思考结束才出现。
     * 前端只消费 content，因此表现为长时间“生成中”且没有回复。
     * 官方关闭思考的参数是 thinking: { type: 'disabled' }（chat_template_kwargs 会被忽略）。
     */
    body.thinking = { type: 'disabled' };
    return;
  }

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
  // 默认统一关闭 thinking / 推理模式；仅当显式传 disableThinking: false 时保留服务商默认行为
  const disableThinking = opts.disableThinking !== false;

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

  if (disableThinking) {
    applyDisableThinkingForOpenAi(opts.provider, opts.model, openAiBody);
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

/**
 * 把 provider 的 SSE 响应体转换为纯文本字节流。
 */
function sseToText(body: ReadableStream<Uint8Array>, format: ApiFormat): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = body.getReader();
      let buffer = '';

      const emit = (text: string) => {
        if (text) controller.enqueue(encoder.encode(text));
      };

      let finished = false;
      const processLine = (line: string) => {
        if (!line.startsWith('data:')) return;
        const payload = line.slice(5).trim();
        if (!payload) return;
        if (payload === '[DONE]') { finished = true; return; }
        let parsed: any;
        try { parsed = JSON.parse(payload); } catch { return; }
        if (parsed.error) throw new Error(parsed.error.message || JSON.stringify(parsed.error));
        const reason = parsed.choices?.[0]?.finish_reason || parsed.delta?.stop_reason || parsed.candidates?.[0]?.finishReason;
        if (['length', 'max_tokens', 'MAX_TOKENS'].includes(reason)) {
          throw Object.assign(new Error('Model output reached its token limit'), { code: 'MODEL_OUTPUT_LIMIT' });
        }
        emit(extractDeltaText(format, parsed) ?? '');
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
            break;
          }
        }
        controller.close();
      } catch (error) {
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

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body,
    signal: opts.signal,
  });

  if (!response.ok || !response.body) {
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
      throw new Error(`鉴权失败 (${response.status})：API Key 无效或未配置。${String(detail).slice(0, 200)}`);
    }

    throw new Error(`模型请求失败 (${response.status}): ${String(detail).slice(0, 200)}`);
  }

  const format = getFormat(opts.provider);
  const textStream = sseToText(response.body, format);

  return new Response(textStream, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
