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
    const block = [...selected].sort((a, b) => a - b).map(i => lines[i]).join('\n').trim();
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
  const result = await options.execute(repairValidationCommand(files));
  if (!options.isCurrent()) throw new Error('Repair cancelled: project changed.');
  if (!result || result.exitCode !== 0) throw new Error(result?.output ? `Repair verification failed: ${result.output.length > 24000 ? result.output.slice(0, 20000) + '\n[Middle of build log omitted]\n' + result.output.slice(-4000) : result.output}` : 'Repair verification did not complete successfully.');
  if (JSON.stringify(options.files()) !== JSON.stringify(files)) throw new Error('Source changed during verification; run verification again.');
}
