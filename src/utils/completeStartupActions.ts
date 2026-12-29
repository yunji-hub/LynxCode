import { runtimeText } from '~/locales/runtimeText';
import { readActionAttribute, completedMessageFiles } from './artifactActions';
import { parseCommandCwd } from './commandCwd';

/** Complete only missing root startup steps, using the actual package scripts.
 * The appended actions become normal visible, persisted and retryable cards. */
export function completeStartupActions(content: string, files: Record<string, string>, options: { repairing: boolean; isNewWorkspace: boolean; baseline?: Record<string, string> }): string {
  let pkg: any;
  try { pkg = JSON.parse(files['package.json']); } catch { return content; }
  const script = ['dev', 'start', 'serve'].find(name => typeof pkg.scripts?.[name] === 'string' && pkg.scripts[name].trim());
  if (!script) return content;
  const commands = [...content.matchAll(/<kiwiAction\b([^>]*)>([\s\S]*?)<\/kiwiAction>/g)]
    .map(match => ({ type: readActionAttribute(match[1], 'type'), ...parseCommandCwd(match[2]) }))
    .filter(action => ['shell', 'start'].includes(action.type || '') && !action.cwd);
  const hasInstall = commands.some(action => /\b(?:npm|pnpm|yarn|bun)\s+(?:install|ci|i|add)\b|^yarn\s*$/.test(action.command));
  const hasStart = commands.some(action => action.type === 'start' || /\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:dev|start|serve)\b/.test(action.command));
  let changedDependencies = false;
  if (options.repairing && completedMessageFiles(content)['package.json']) {
    try {
      const before = JSON.parse(options.baseline?.['package.json'] || '{}');
      const dependencies = (value: any) => JSON.stringify(Object.entries({ ...value.dependencies, ...value.devDependencies, ...value.optionalDependencies }).sort(([a], [b]) => a.localeCompare(b)));
      changedDependencies = dependencies(before) !== dependencies(pkg);
    } catch { changedDependencies = true; }
  }
  const missing: string[] = [];
  if (!hasInstall && (options.isNewWorkspace || changedDependencies)) missing.push('<kiwiAction type="shell">npm install</kiwiAction>');
  if (!hasStart) missing.push(`<kiwiAction type="start">npm run ${script}</kiwiAction>`);
  return missing.length ? `${content}\n<kiwiArtifact id="preview-startup" title="${runtimeText('启动项目预览', 'Start project preview')}" type="app">\n${missing.join('\n')}\n</kiwiArtifact>` : content;
}
