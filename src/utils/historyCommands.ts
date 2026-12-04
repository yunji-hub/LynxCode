import { parseCommandCwd } from './commandCwd';
import { readActionAttribute } from './artifactActions';

export interface HistoryCommand { command: string; cwd: string; type: 'shell' | 'start' }

export function resolveHistoryCommands(saved: HistoryCommand[] | undefined, messages: any[], files: Record<string, string>): HistoryCommand[] {
  if (saved?.length) return saved;
  const recorded = getHistoryCommands(messages);
  if (recorded.length) return recorded;
  try {
    const pkg = JSON.parse(files['package.json'] || '{}');
    if (pkg.dependencies?.react && /\bvite\b/.test(pkg.scripts?.dev || '')) {
      return [{ command: 'npm install', cwd: '', type: 'shell' }, { command: 'npm run dev', cwd: '', type: 'start' }];
    }
  } catch { /* An invalid or non-React historical project must not run guessed commands. */ }
  return [];
}

/** Only replay dependency installation and the latest recorded application start. */
export function getHistoryCommands(messages: any[]): HistoryCommand[] {
  const commands: HistoryCommand[] = [];
  for (const message of messages) {
    if (message.role !== 'assistant' || typeof message.content !== 'string') continue;
    for (const action of message.content.matchAll(/<kiwiAction\b([^>]*)>([\s\S]*?)<\/kiwiAction>/g)) {
      const type = readActionAttribute(action[1], 'type');
      if (type !== 'shell' && type !== 'start') continue;
      const parsed = parseCommandCwd(action[2]);
      for (const part of parsed.command.split(/\s*&&\s*|\r?\n/)) {
      const command = part.trim();
      if (!command || /[;|`]|\$\(/.test(command)) continue;
      const start = (type === 'start' && !/^(?:npm|pnpm|yarn|bun)\s+(?:install|ci|add)(?:\s|$)/.test(command)) || /^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:dev|start|serve)(?:\s|$)/.test(command);
      const install = /^(?:(?:npm|pnpm)\s+(?:install|ci|add)|yarn(?:\s+(?:install|add))?|bun\s+(?:install|add)|(?:python(?:3)?\s+-m\s+)?pip(?:3)?\s+install)(?:\s|$)/.test(command);
      if (start || install) commands.push({ command, cwd: parsed.cwd, type: start ? 'start' : 'shell' });
      }
    }
  }
  let lastStart = -1;
  commands.forEach((command, index) => { if (command.type === 'start') lastStart = index; });
  if (lastStart < 0) return [];
  const selected = commands.slice(0, lastStart + 1).filter((command, index) => command.type === 'shell' || index === lastStart);
  return selected.filter((command, index) => !selected.slice(index + 1).some((next) => next.cwd === command.cwd && next.command === command.command));
}
