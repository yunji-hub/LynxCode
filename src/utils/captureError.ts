// const keywords = ['err', 'errs', 'error', 'errors', 'failed', 'exception'];
// const regex = new RegExp(`(^|[^a-zA-Z0-9_-])(${keywords.join('|')})([^a-zA-Z0-9_-]|$)`, 'i');
const keywords = [
  'err',
  'errs',
  'error',
  'errors',
  'failed',
  'exception',
  'unexpected token',
  'unexpected end',
  'unterminated',
  'invalid syntax',
  'errno',
  "can't",
  'cannot',
  'could not',
  'should not',
  'vite: not found',
  'not recognized',
  'missing script',
  'ENOENT',
  'EACCES',
  'EPERM',
  'EADDRINUSE',
  '找不到',
  '无法将',
];
export const regexCaptureError = new RegExp(`(?:^|[^a-zA-Z0-9_-]|[a-z])(${keywords.join('|')})(?![a-z])`, 'i');

export const isIgnoredError = (line: string) => {
  // Stack frames describe the parser implementation, not the failing source.
  if (/^\s*at\s+/.test(line)) return true;
  // npm prints failed attempts while it is still retrying. These are progress,
  // not a failed command; final `npm error` / `npm ERR!` diagnostics stay visible.
  if (/^\s*npm\s+http\s+fetch\b.*\battempt\s+\d+\s+failed\s+with\s+(?:ECONNRESET|ETIMEDOUT|ERR_SOCKET_TIMEOUT|EAI_AGAIN|ECONNREFUSED|ENETUNREACH)\b/i.test(line)) return true;
  return (
    (line.includes('Will retry in') && /https?:\/\//.test(line)) ||
    line.includes('Directory alembic already exists and is not empty') ||
    line.includes('Error loading image') ||
    line.includes('Error loading background-image')
  );
};

export const normalize = (v: any) => {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object') {
    if (typeof v.stack === 'string') return v.stack;
    if (typeof v.message === 'string') return v.message;
    if (typeof v.name === 'string') return v.name;
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  }
  return String(v ?? '');
};
