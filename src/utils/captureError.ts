// const keywords = ['err', 'errs', 'error', 'errors', 'failed', 'exception'];
// const regex = new RegExp(`(^|[^a-zA-Z0-9_-])(${keywords.join('|')})([^a-zA-Z0-9_-]|$)`, 'i');
const keywords = [
  'err',
  'errs',
  'error',
  'errors',
  'failed',
  'exception',
  'raise',
  'errno',
  "can't",
  'cannot',
  'could not',
  'should not',
  'vite: not found',
];
export const regexCaptureError = new RegExp(`(?:^|[^a-zA-Z0-9_-]|[a-z])(${keywords.join('|')})(?![a-z])`, 'i');

export const isIgnoredError = (line: string) => {
  return (
    ((line.includes('ERR_SOCKET_TIMEOUT') ||
      line.includes('ERR_PNPM_META_FETCH_FAIL') ||
      line.includes('Socket timeout') ||
      line.includes('Will retry in')) &&
      line.includes('https://registry.npmjs.org')) ||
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
