/** Normalize only the model's alternative artifact envelope; never touch file bodies. */
export function normalizeArtifactEnvelope(input: string): string {
  const token = String.raw`<\s*(?:[|｜]\s*)+DSML\s*(?:[|｜]\s*)+`;
  const lastOpen = input.lastIndexOf('<');
  if (lastOpen >= 0) {
    const suffix = input.slice(lastOpen);
    const compact = suffix.replace(/\s/g, '').replace(/｜/g, '|').replace(/\|+/g, '|');
    if ('<|DSML|'.startsWith(compact) || (compact.startsWith('<|DSML|') && !suffix.includes('>'))) {
      input = input.slice(0, lastOpen);
    }
  }
  input = input.replace(new RegExp(`${token}/?calls\\s*>`, 'g'), '');
  const open = new RegExp(`${token}invoke\\s+name=["']kiwiArtifact["']?\\s+([^>]*)>`, 'g');
  let result = '';
  let position = 0;
  for (const match of input.matchAll(open)) {
    if (match.index! < position) continue;
    result += input.slice(position, match.index).replace(new RegExp(`${token}calls\\s*>`, 'g'), '');
    result += `<kiwiArtifact ${match[1]}>`;
    const start = match.index! + match[0].length;
    const tail = input.slice(start);
    const end = new RegExp(`${token}/invoke\\s*>`).exec(tail);
    if (!end) return result + tail;
    result += tail.slice(0, end.index) + '</kiwiArtifact>';
    position = start + end.index + end[0].length;
  }
  if (!position) return result ? result : input;
  return result + input.slice(position).replace(new RegExp(`${token}/?calls\\s*>`, 'g'), '');
}
