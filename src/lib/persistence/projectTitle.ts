export function isGenericProjectTitle(title?: string): boolean {
  return !title?.trim() || /^(?:(?:blog|website|web|app)\s+)?project(?:\s+config)?\s+files?$/i.test(title.trim()) || /^(?:untitled|new project)$/i.test(title.trim());
}

export function getFirstProjectPrompt(messages: any[]): string | undefined {
  for (const message of messages || []) {
    if (message.role !== 'user') continue;
    const content = typeof message.content === 'string' ? message.content :
      Array.isArray(message.content) ? message.content.filter((part: any) => part.type === 'text').map((part: any) => part.text || '').join(' ') : '';
    const text = content.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const chars = Array.from(text);
    return chars.length > 40 ? chars.slice(0, 40).join('') + '…' : text;
  }
}

export function resolveProjectTitle(title: string | undefined, messages: any[]): string {
  return isGenericProjectTitle(title) ? getPromptProjectTitle(messages) || title || 'Untitled project' : title!;
}

export function getPromptProjectTitle(messages: any[]): string | undefined {
  const prompt = getFirstProjectPrompt(messages);
  if (!prompt) return;
  const text = prompt.replace(/^(?:你好[，,！!]?\s*)?(?:请)?(?:帮我|给我|为我)?(?:设计|制作|创建|生成|开发|搭建|做)(?:一下|一个|一套|个)?\s*/, '').replace(/^(?:please\s+)?(?:help me\s+)?(?:create|build|make|design)\s+(?:a|an|the)?\s*/i, '').split(/[\n。！？!?；;，,]/)[0].trim();
  const chars = Array.from(text || prompt);
  return chars.length > 16 ? chars.slice(0, 16).join('') + '…' : chars.join('');
}
