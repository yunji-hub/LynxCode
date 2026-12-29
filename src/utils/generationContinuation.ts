import { runtimeText } from '~/locales/runtimeText';
import { readActionAttribute } from './artifactActions';

const actionPattern = /<kiwiAction\b([^>]*)>([\s\S]*?)<\/kiwiAction>/g;
const pathKey = (path: string) => {
  const parts: string[] = [];
  for (const part of path.replace(/\\/g, '/').replace(/^\/home\/project\//, '').split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
};
const actionKey = (attributes: string, content: string) => {
  const path = readActionAttribute(attributes, 'filePath');
  const type = readActionAttribute(attributes, 'type');
  if (type === 'file' || (!type && path)) return path ? `file:${pathKey(path)}` : undefined;
  if (type === 'shell') return `shell:${content.trim()}`;
  return undefined;
};

/** Detect fenced source outside file actions, leaving fenced file contents intact. */
export function generationHasUnscopedCode(text: string): boolean {
  const outside = text.replace(/<kiwiAction\b[^>]*>[\s\S]*?(?:<\/kiwiAction>|$)/g, '');
  return /(?:^|\n)\s*```(?:tsx?|jsx?|html|css|json|javascript|typescript|vue|svelte)(?:\s|$)/i.test(outside);
}

/** A length finish cannot make bare Markdown executable. Correct the format
 * before continuing a response that has no recognizable project envelope.
 * Partial canonical opening tags remain resumable at arbitrary stream splits.
 */
export function generationNeedsContinuation(text: string, finishReason: string): boolean {
  const envelopeOnly = text.replace(/<kiwiAction\b[^>]*>[\s\S]*?(?:<\/kiwiAction>|$)/g, '');
  if (/\[\/?kiwi(?:Artifact|Action)\b/.test(envelopeOnly)) return false;
  if (generationHasUnscopedCode(text)) return false;
  const trimmed = text.trimEnd();
  const canonical = /<kiwiArtifact\b[^>]*>/.test(text);
  const partialOpening = trimmed.lastIndexOf('<');
  const partialTag = partialOpening >= 0 ? trimmed.slice(partialOpening) : '';
  const partialArtifact = partialTag.length > 1 && (
    '<kiwiArtifact'.startsWith(partialTag) || /^<kiwiArtifact(?:\s[^>]*)?$/.test(partialTag)
  );
  if (!canonical && !partialArtifact) return false;
  const unfinished = (text.match(/<kiwiAction\b/g) || []).length !== (text.match(/<\/kiwiAction>/g) || []).length
    || (text.match(/<kiwiArtifact\b/g) || []).length !== (text.match(/<\/kiwiArtifact>/g) || []).length;
  return ['length', 'max_tokens', 'MAX_TOKENS'].includes(finishReason) || unfinished;
}

export function continuationInstruction(previous: string): string {
  const completed = [...previous.matchAll(actionPattern)].map((m) => actionKey(m[1], m[2])).filter(Boolean);
  return `Continue exactly after the last character of your interrupted response. Do not repeat any prefix, restart a file/artifact, or use Markdown fences. Complete the current unfinished file and remaining project files, then close the action/artifact tags and provide missing installation/start actions. These actions are already complete and MUST NOT be generated or modified again:\n${JSON.stringify(completed)}\nThe full interrupted response above is the authoritative checkpoint.`;
}

/** Buffer a resumed round before exposing it to the live action parser. This
 * preserves the parser's existing cursor and makes completed files immutable
 * for automatic continuation (ordinary later user edits remain allowed).
 */
export function mergeGenerationContinuation(previous: string, response: string): string {
  let suffix = response;
  // Remove an exact replay prefix/overlapping tail, never fuzzy code matching.
  if (suffix.startsWith(previous)) suffix = suffix.slice(previous.length);
  else {
    // Linear-time prefix matching; long generated projects must not trigger
    // quadratic string comparisons at every continuation boundary.
    const prefix = new Uint32Array(suffix.length);
    for (let i = 1, j = 0; i < suffix.length; i++) {
      while (j && suffix[i] !== suffix[j]) j = prefix[j - 1];
      if (suffix[i] === suffix[j]) j++;
      prefix[i] = j;
    }
    let overlap = 0;
    for (let i = 0; i < previous.length; i++) {
      const char = previous[i];
      while (overlap && (overlap === suffix.length || char !== suffix[overlap])) overlap = prefix[overlap - 1];
      if (char === suffix[overlap]) overlap++;
    }
    if (overlap >= 32) suffix = suffix.slice(overlap);
  }

  const lastOpen = previous.lastIndexOf('<kiwiAction');
  const lastClose = previous.lastIndexOf('</kiwiAction>');
  const artifactOpen = previous.lastIndexOf('<kiwiArtifact');
  const artifactClose = previous.lastIndexOf('</kiwiArtifact>');
  if (lastOpen <= lastClose && artifactOpen > artifactClose) {
    // Some models restart the envelope even though the original is still open.
    suffix = suffix.replace(/^\s*<kiwiArtifact\b[^>]*>/, '');
  } else if (artifactOpen >= 0 && artifactClose > artifactOpen && /^\s*<kiwiAction\b/.test(suffix)) {
    suffix = `<kiwiArtifact id="continuation" title="Project files">${suffix}</kiwiArtifact>`;
  }

  if (lastOpen > lastClose && /^\s*<(?:kiwiArtifact|kiwiAction)\b/.test(suffix)) {
    const tagEnd = previous.indexOf('>', lastOpen);
    if (tagEnd !== -1) {
      const attributes = previous.slice(lastOpen, tagEnd + 1);
      const path = readActionAttribute(attributes, 'filePath');
      const partial = previous.slice(tagEnd + 1);
      const restarted = [...suffix.matchAll(/<kiwiAction\b([^>]*)>/g)].find((m) =>
        path && pathKey(readActionAttribute(m[1], 'filePath') || '') === pathKey(path));
      if (!restarted) throw new Error(runtimeText('续写未从当前未完成文件接续，已保留现有文件，请重试。', 'Continuation did not resume the unfinished file. Existing files are preserved; please retry.'));
      const contentStart = restarted.index! + restarted[0].length;
      if (!suffix.slice(contentStart).startsWith(partial)) {
        throw new Error(runtimeText('续写内容与文件断点不一致，已阻止覆盖现有文件，请重试。', 'Continuation does not match the file checkpoint. Existing files were protected from being overwritten; please retry.'));
      }
      suffix = suffix.slice(contentStart + partial.length);
    }
  }

  const completed = new Set<string>();
  for (const match of previous.matchAll(actionPattern)) {
    const key = actionKey(match[1], match[2]);
    if (key) completed.add(key);
  }
  // Scan the combined text: a file closed by this round is protected too.
  const combined = previous + suffix;
  let result = '';
  let cursor = 0;
  for (const match of combined.matchAll(actionPattern)) {
    const start = match.index!;
    const end = start + match[0].length;
    if (end <= previous.length) continue;
    const key = actionKey(match[1], match[2]);
    if (start >= previous.length && key && completed.has(key)) {
      result += combined.slice(cursor, start);
      cursor = end;
    } else if (key) completed.add(key);
  }
  result += combined.slice(cursor);
  // A duplicate file may itself have been truncated. Hold it back entirely.
  const open = result.lastIndexOf('<kiwiAction');
  if (open >= previous.length && open > result.lastIndexOf('</kiwiAction>')) {
    const end = result.indexOf('>', open);
    if (end !== -1) {
      const attrs = result.slice(open, end + 1);
      const key = actionKey(attrs, result.slice(end + 1));
      if (key && completed.has(key)) result = result.slice(0, open);
    }
  }
  return result;
}
