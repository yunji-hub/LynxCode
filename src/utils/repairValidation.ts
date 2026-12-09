/** Re-read diagnostics after queued writes/saves, instead of using a React render's stale closure. */
export function collectRepairDiagnostics(entries: any[], pattern: RegExp, ignored: (line: string) => boolean): string {
  const result = new Set<string>();
  for (const entry of entries) {
    if (!entry?.title) continue;
    const lines = (Array.isArray(entry.content) ? entry.content : String(entry.content || entry.title).split('\n'))
      .map((line: any) => String(line).replace(/\x1b\[[0-9;]*m/g, '').trim());
    for (let index = 0; index < lines.length; index++) {
      if (!pattern.test(lines[index]) || ignored(lines[index])) continue;
      for (const line of lines.slice(Math.max(0, index - 1), index + 5)) if (line) result.add(line);
    }
  }
  return [...result].join('\n');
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
  if (!result || result.exitCode !== 0) throw new Error(result?.output ? `Repair verification failed: ${result.output.slice(-1000)}` : 'Repair verification did not complete successfully.');
  if (JSON.stringify(options.files()) !== JSON.stringify(files)) throw new Error('Source changed during verification; run verification again.');
}
