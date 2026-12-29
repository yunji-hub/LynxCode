import { runtimeText } from '~/locales/runtimeText';
import { referenceImageInstructions } from '~/utils/referenceImages';
import { useState, useEffect } from 'react';
import { createScopedLogger } from '~/utils/logger';
import { streamChat } from '~/lib/llm';
import { getLlmConfig } from '~/lib/stores/llmConfig';
import { toast } from 'react-toastify';
import { useTranslation } from 'react-i18next';
import { toastConfigNone } from '~/utils/toast.config';

const logger = createScopedLogger('usePromptEnhancement');

const enhancePromptSystem = `You are a prompt enhancement assistant. Rewrite the user's request into a clear, detailed, and unambiguous prompt suitable for an AI coding assistant that builds web applications. Preserve the original intent and output ONLY the enhanced prompt text with no preamble or explanation. Clarify features, layout, visual style, and interactions. Do not invent a technology stack, dependency restriction, CDN requirement, single-file requirement, or instruction to open files directly in a browser. Preserve technical constraints only when the user explicitly supplied them. The application builder handles project files and preview startup.
Preserve the language of the user's original request. Chinese requests must produce Chinese prose, headings, and lists; English requests must produce English prose, headings, and lists. For mixed-language requests, use the language of the natural-language requirements, ignoring programming identifiers and technical terms. Preserve code, filenames, framework names, and API names in their original form. Do not translate the prompt into English merely because these instructions are in English.`;

export function usePromptEnhancer() {
  const { t } = useTranslation();
  const [enhancingPrompt, setEnhancingPrompt] = useState(false);
  const [promptEnhanced, setPromptEnhanced] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);

  const resetEnhancer = () => {
    setEnhancingPrompt(false);
    setPromptEnhanced(false);
  };

  const enhancePrompt = async (input: string, setInput: (value: string) => void, images: string[] = []) => {
    setEnhancingPrompt(true);
    setPromptEnhanced(false);
    const originalInput = input;
    let accumulated = '';

    try {
      const cfg = getLlmConfig();
      if (!cfg.apiKey && !['Ollama', 'LMStudio'].includes(cfg.provider)) {
        throw new Error(runtimeText(`请先在「设置」中配置 ${cfg.provider} 的 API Key`, `Configure the ${cfg.provider} API key in Settings first.`));
      }
      const response = await streamChat({
        provider: cfg.provider,
        model: cfg.model,
        apiKey: cfg.apiKey,
        baseUrl: cfg.baseUrl,
        system: `${enhancePromptSystem}${images.length ? referenceImageInstructions + '\nEnhance the request only. Preserve the reference design; do not invent sections or a different visual style.' : ''}\n${/\p{Script=Han}/u.test(input) ? 'The original request contains Chinese requirements. Write the enhanced prompt in Chinese, including all headings and explanations.' : 'Use the same natural language as the original request; for English input, write the entire enhanced prompt in English.'}`,
        messages: [{ role: 'user', content: input, images }],
        disableThinking: images.length === 0,
        thinkingTask: images.length ? 'visual' : 'prompt-enhancement',
      });

      if (!response.body) throw new Error('No response body');

      setIsStreaming(true);
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value || new Uint8Array(), { stream: true });
        accumulated += chunk;
        setInput(accumulated);
      }

      setInput(accumulated || originalInput);
    } catch (error: any) {
      logger.error('enhancePrompt error', error);
      setInput(originalInput);
      if (error.name !== 'AbortError') {
        toast.error(error?.message || t('chatTask.subTitleError'), toastConfigNone);
      }
    } finally {
      setIsStreaming(false);
      setEnhancingPrompt(false);
      setPromptEnhanced(true);
      setTimeout(() => setPromptEnhanced(false), 500);
    }
  };

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        // 页面恢复可见，无需额外处理
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  return { enhancingPrompt, promptEnhanced, enhancePrompt, resetEnhancer };
}
