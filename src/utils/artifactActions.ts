/** Read model-generated attributes consistently in live and restored messages. */
export function readActionAttribute(tag: string, name: string): string | undefined {
  const match = tag.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^\"]*)"|'([^']*)'|([^\\s>"']+))`, 'i'));
  return match ? (match[1] ?? match[2] ?? match[3]) : undefined;
}

export function completedMessageFiles(content: string): Record<string, string> {
  const files: Record<string, string> = {};
  for (const match of content.matchAll(/<kiwiAction\b([^>]*)>([\s\S]*?)<\/kiwiAction>/g)) {
    const type = readActionAttribute(match[1], 'type');
    if (type !== 'file' && (type || !readActionAttribute(match[1], 'filePath'))) continue;
    const filePath = readActionAttribute(match[1], 'filePath');
    if (filePath) files[filePath.replace(/^\/home\/project\//, '')] = match[2].trim() + '\n';
  }
  return files;
}
