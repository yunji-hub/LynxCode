/** Check static relative imports in source files without changing generated code. */
export function missingProjectImports(files: Record<string, string>): string[] {
  const normalize = (value: string) => {
    const parts: string[] = [];
    for (const part of value.replace(/^\/home\/project\//, '').split('/')) {
      if (part === '..') parts.pop();
      else if (part && part !== '.') parts.push(part);
    }
    return parts.join('/');
  };
  const paths = new Set(Object.keys(files).map(normalize));
  const missing = new Set<string>();
  for (const [rawPath, content] of Object.entries(files)) {
    const path = normalize(rawPath);
    if (!/\.[cm]?[jt]sx?$/.test(path)) continue;
    // Only literal import/export declarations; ignore comments and dynamic expressions.
    const code = content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const match of code.matchAll(/(?:^|[;\n])\s*(?:import\s+(?:[^;\n]*?\s+from\s*)?|export\s+[^;\n]*?\s+from\s*)['"](\.[^'"]+)['"]/g)) {
      const specifier = match[1].split(/[?#]/)[0];
      const target = normalize(path.slice(0, path.lastIndexOf('/') + 1) + specifier);
      const candidates = [target, ...['.tsx', '.ts', '.jsx', '.js', '.mts', '.mjs', '.cts', '.cjs', '.json'].flatMap(ext => [target + ext, target + '/index' + ext])];
      // TypeScript permits runtime .js imports resolving to .ts/.tsx source.
      if (/\.[cm]?js$/.test(target)) candidates.push(target.replace(/\.js$/, '.ts'), target.replace(/\.js$/, '.tsx'), target.replace(/\.mjs$/, '.mts'), target.replace(/\.cjs$/, '.cts'));
      if (!candidates.some(candidate => paths.has(candidate))) missing.add(`${path} -> ${match[1]}`);
    }
  }
  return [...missing];
}
