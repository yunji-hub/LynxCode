import { runtimeText } from '~/locales/runtimeText';
/** Re-read diagnostics after queued writes/saves, instead of using a React render's stale closure. */
export function collectRepairDiagnostics(entries: any[], pattern: RegExp, ignored: (line: string) => boolean): string {
  const blocks = new Set<string>();
  for (const entry of entries) {
    if (!entry) continue;
    const raw = Array.isArray(entry.content) ? entry.content.join('\n') : String(entry.content || entry.title || '');
    const lines = raw.replace(/\x1b\[[0-9;]*m/g, '').split('\n');
    const selected = new Set<number>();
    for (let index = 0; index < lines.length; index++) {
      pattern.lastIndex = 0;
      if (!pattern.test(lines[index]) || ignored(lines[index]) || /^\s*at\s+/.test(lines[index])) continue;
      for (let i = Math.max(0, index - 3); i < Math.min(lines.length, index + 14); i++) {
        if (!/^\s*at\s+/.test(lines[i])) selected.add(i);
      }
    }
    // Verification failures must retain the complete captured log, including causes
    // far below a wrapper line and diagnostics without our keyword vocabulary.
    pattern.lastIndex = 0;
    const titledFailure = pattern.test(String(entry.title || '')) && !ignored(String(entry.title || ''));
    const block = (/Repair verification failed|LYNX_DIAGNOSTICS_MISSING|Action execution failed/i.test(raw) || (selected.size === 0 && titledFailure) ? lines : [...selected].sort((a, b) => a - b).map(i => lines[i])).join('\n').trim();
    if (block) blocks.add(block);
  }
  return [...blocks].join('\n\n');
}

export function repairValidationCommand(files: Record<string, string>): string {
  const pkg = JSON.parse(files['package.json'] || '{}');
  if (typeof pkg.scripts?.build !== 'string' || !pkg.scripts.build.trim()) {
    throw new Error('Cannot verify repair: package.json has no build script.');
  }
  const typecheck = ['typecheck', 'type-check'].find((name) => typeof pkg.scripts?.[name] === 'string' && pkg.scripts[name].trim());
  return typecheck ? `npm run ${typecheck} && npm run build` : 'npm run build';
}

/** Keep validation independent of model-provided shell actions. */
export async function validateRepair(options: {
  waitForWrites: () => Promise<void>;
  save: () => Promise<void>;
  files: () => Record<string, string>;
  execute: (command: string) => Promise<{ exitCode: number; output: string } | undefined>;
  isCurrent: () => boolean;
}): Promise<void> {
  await options.waitForWrites();
  if (!options.isCurrent()) throw new Error('Repair cancelled: project changed.');
  await options.save();
  const files = options.files();
  const styleIssues = projectStyleIssues(files);
  if (styleIssues.length) throw new Error(`Stylesheet configuration error:\n${styleIssues.join('\n')}`);
  const command = repairValidationCommand(files);
  let result = await options.execute(command);
  if (!options.isCurrent()) throw new Error('Repair cancelled: project changed.');
  if (result && result.exitCode !== 0 && !hasBuildDiagnostic(result.output)) {
    // Retry the same checks once with npm lifecycle output explicitly enabled.
    // Never ask the model to guess a source change from an exit code alone.
    const first = result;
    const diagnostic = await options.execute(command.replace(/npm run /g, 'npm --loglevel verbose --foreground-scripts run '));
    if (!options.isCurrent()) throw new Error('Repair cancelled: project changed.');
    if (JSON.stringify(options.files()) !== JSON.stringify(files)) throw new Error('Source changed during verification; run verification again.');
    result = diagnostic;
    if (!diagnostic || (diagnostic.exitCode !== 0 && !hasBuildDiagnostic(diagnostic.output))) {
      throw new Error(`Repair verification failed: [LYNX_DIAGNOSTICS_MISSING]\n${runtimeText('构建失败，但未取得具体诊断。已补跑一次详细日志；请检查构建命令、运行环境和执行日志，不能据此猜测源码错误。', 'The build failed without specific diagnostics. A detailed logging retry was attempted. Check the build command, environment and logs before changing source code.')}\n${runtimeText('首次构建（退出码', 'Initial build (exit code')} ${first.exitCode}):\n${first.output}\n${runtimeText('详细构建（退出码', 'Detailed build (exit code')} ${diagnostic?.exitCode ?? 'unknown'}):\n${diagnostic?.output || runtimeText('未收到执行结果', 'No execution result was returned')}`);
    }
  }
  if (!result || result.exitCode !== 0) throw new Error(result?.output ? `Repair verification failed:\n${repairFailureDetails(result.output, result.exitCode)}` : 'Repair verification did not complete successfully.');
  if (JSON.stringify(options.files()) !== JSON.stringify(files)) throw new Error('Source changed during verification; run verification again.');
}

/** Detect missing Tailwind pipeline, even when Vite itself can build successfully. */
export function projectStyleIssues(files: Record<string, string>): string[] {
  let pkg: any;
  try { pkg = JSON.parse(files['package.json'] || '{}'); } catch { return []; }
  const deps = {...pkg.dependencies, ...pkg.devDependencies};
  const sources = Object.entries(files).filter(([path]) => /\.[jt]sx?$/.test(path) && !/config\./.test(path)).map(([,text]) => text).join('\n');
  if (!deps.tailwindcss || !/className\s*=/.test(sources) || !/\b(?:flex|grid|items-center|justify-between|p[xy]?-\d|gap-\d)\b/.test(sources)) return [];
  const css = Object.entries(files).filter(([path]) => /\.css$/.test(path));
  const issues: string[] = [];
  const version = String(deps.tailwindcss);
  // Unknown/tag-based versions are left to the actual compiler.
  const v4 = /^\D*4\./.test(version);
  const v3 = /^\D*3\./.test(version);
  if (!v3 && !v4) return [];
  if (!css.some(([,text]) => v4 ? /@import\s+["']tailwindcss["']/.test(text) : /@tailwind\s+utilities\b/.test(text))) issues.push(v4 ? 'Tailwind v4 CSS entry must import "tailwindcss".' : 'Tailwind v3 CSS entry is missing @tailwind utilities.');
  const reachable = reachableProjectStyles(files);
  if (reachable && !css.some(([path, text]) => reachable.has(path) && (v4 ? /@import\s+["']tailwindcss["']/.test(text) : /@tailwind\s+utilities\b/.test(text)))) {
    issues.push('Tailwind stylesheet is not imported from the HTML/module entry. A CSS file existing on disk does not load it into the page.');
  }
  const configs = Object.entries(files).filter(([p])=>/(?:postcss|vite)\.config\./.test(p)).map(([,t])=>t).join('\n');
  if (v4 && !/@tailwindcss\/(?:vite|postcss)/.test(configs)) issues.push('Tailwind v4 requires @tailwindcss/vite or @tailwindcss/postcss integration.');
  if (v3 && !/tailwindcss/.test(configs)) issues.push('Tailwind v3 PostCSS integration is missing.');
  return issues;
}

/** Follow literal local imports only. Alias/plugin-driven imports are left to
 * Vite and the live preview rather than guessed at by this static check. */
function reachableProjectStyles(files: Record<string, string>): Set<string> | undefined {
  const normalize = (path: string) => {
    const parts: string[] = [];
    for (const part of path.split('/')) {
      if (part === '..') parts.pop();
      else if (part && part !== '.') parts.push(part);
    }
    return parts.join('/');
  };
  const html = (files['index.html'] || '').replace(/<!--[\s\S]*?-->/g, '');
  const entries = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)]
    .map(match => normalize(match[1].split(/[?#]/)[0])).filter(path => files[path] !== undefined);
  if (!entries.length) return undefined;
  const seen = new Set<string>();
  const pending = [...entries];
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    if (!/\brel\s*=\s*["']stylesheet["']/i.test(match[0])) continue;
    const href = match[0].match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
    if (href && !/^(?:[a-z]+:|\/\/)/i.test(href)) pending.push(normalize(href.split(/[?#]/)[0]));
  }
  while (pending.length) {
    const path = pending.pop()!;
    if (seen.has(path)) continue;
    seen.add(path);
    const text = (files[path] || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const imports = /\.css$/.test(path)
      ? [...text.matchAll(/@import\s+(?:url\(\s*)?["']([^"']+)["']/g)].map(match => match[1])
      : [...text.matchAll(/\b(?:import|export)\s+(?:[^;]*?\s+from\s*)?["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)/g)].map(match => match[1] || match[2]);
    for (const specifier of imports) {
      if (/^(?:@\/|~\/|#)/.test(specifier)) return undefined;
      if (!specifier.startsWith('.') && !specifier.startsWith('/')) continue;
      const target = normalize((specifier.startsWith('/') ? '' : path.slice(0, path.lastIndexOf('/') + 1)) + specifier.split(/[?#]/)[0]);
      const candidates = [target, ...['.tsx','.ts','.jsx','.js','.css'].flatMap(ext => [target + ext, target + '/index' + ext])];
      const resolved = candidates.find(candidate => files[candidate] !== undefined);
      if (resolved) pending.push(resolved);
    }
  }
  return seen;
}

export function hasBuildDiagnostic(output: string): boolean {
  return output.replace(/\x1b\[[0-9;]*m/g, '').split('\n').some(line =>
    !/Repair verification failed|Verification exited|\[exec\]|\[execution error\]|No specific compiler diagnostic|^\s*at\s/i.test(line)
    && !/^\s*npm\s+(?:error|ERR!)\s+(?:code\s+\d+|command failed|command\s+(?:sh|cmd|bash)\b|path\s|A complete log)/i.test(line)
    && /error\s+TS\d+|(?:Syntax|Type|Reference|Range)Error|Unexpected token|Failed to (?:resolve|load)|Cannot find|Module not found|ERR!|npm error|error during build|\berror:|not recognized|not found|ENOENT|EACCES|EPERM/i.test(line));
}


/** Collapse transport/verification wrappers; retain compiler causes and full context. */
export function repairFailureDetails(output: string, exitCode?: number): string {
  const clean = output.replace(/\x1b\[[0-9;]*m/g, '');
  const lines = clean.split('\n');
  const cause = lines.findIndex(line => !/Repair verification failed|Verification exited|\[exec\]|^\s*at\s/i.test(line)
    && /error\s+TS\d+|(?:Syntax|Type|Reference|Range)Error|Unexpected token|Failed to (?:resolve|load)|Cannot find|Module not found|ERR!|npm error|error during build|\berror:/i.test(line));
  const excerpt = cause >= 0 ? lines.slice(Math.max(0,cause-2)).join('\n') : clean;
  const bounded = excerpt.length > 24000 ? excerpt.slice(0,20000) + '\n[Build log excerpt truncated]\n' + excerpt.slice(-4000) : excerpt;
  return cause >= 0 ? bounded : `Command failed (exit ${exitCode ?? 'unknown'}). No specific compiler diagnostic was captured; do not guess a source-code cause. Inspect the build command, configuration and captured output first.\n${bounded}`;
}

export function repairProblemGroups(entries: any[], pattern: RegExp, ignored: (line: string) => boolean): Array<{title: string; content: string}> {
  const groups = new Map<string, {title: string; content: string}>();
  for (const entry of entries) {
    const content = collectRepairDiagnostics([entry], pattern, ignored);
    if (!content || groups.has(content)) continue;
    const title = content.split('\n').find(line => {
      pattern.lastIndex = 0;
      return !/Repair verification failed|Verification exited|\[execution error\]|\[exec\]/i.test(line) && pattern.test(line) && !ignored(line);
    }) || 'Repair verification failed';
    groups.set(content, {title:title.trim(), content});
  }
  return [...groups.values()];
}
