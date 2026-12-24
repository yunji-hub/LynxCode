/** New AI actions are frontend-only; restoring existing history does not use this guard. */
export function frontendFileIssue(filePath: string, content: string): string | undefined {
  const path = filePath.replace(/\\/g, '/').replace(/^\/home\/project\//, '').replace(/^\.\//, '');
  if (/(^|\/)(?:backend|server|servers)(?:\/|$)/i.test(path) ||
      /\.(?:py|php|java|sql|sh|bat|ps1)$/i.test(path) ||
      /(?:^|\/)(?:requirements[^/]*\.txt|Pipfile|poetry\.lock|pyproject\.toml|manage\.py|server\.[cm]?[jt]s)$/i.test(path)) {
    return `Backend or non-frontend file is not supported: ${path}`;
  }
  if (path === 'package.json') {
    try {
      const pkg = JSON.parse(content);
      const dependencies = { ...pkg.dependencies, ...pkg.devDependencies };
      if (!dependencies.react || !dependencies['react-dom'] || !dependencies.vite) return 'package.json must use React, react-dom and Vite';
      const unsupported = ['express', 'fastify', 'koa', '@nestjs/core', 'next', 'nuxt', 'vue', '@angular/core', 'svelte'];
      if (unsupported.some(name => dependencies[name])) return 'Only React + Vite frontend dependencies are supported';
      if (Object.values(pkg.scripts || {}).some(value => /\b(?:python3?|pip3?|uvicorn|gunicorn|flask|django)\b|node\s+(?:\.\/)?(?:server|backend)/i.test(String(value)))) return 'Backend startup scripts are not supported';
    } catch { return 'package.json is not valid JSON'; }
  }
}

export function frontendCommandIssue(command: string): string | undefined {
  if (/(?:^|[;&|])\s*rm\s+-[^\n;&|]*\b(?:node_modules|package-lock\.json|yarn\.lock|pnpm-lock\.yaml)\b/.test(command)) return 'Dependency cleanup with rm is not portable. Preserve lockfiles and use npm install; repair the actual package or stylesheet configuration instead of deleting dependencies.';
  if (/^\s*(?:&&|\|\|)|(?:&&|\|\|)\s*$/.test(command)) return 'Incomplete shell command. Return one complete command per action.';
  if (/(?:^|&&\s*)(?:[A-Za-z_][\w]*=[^\s]+\s+|(?:rm|chmod|sudo|export)\s)/.test(command)) return 'Unix-only shell syntax is not portable to Windows. Use file actions and portable npm scripts.';
  if (/^\s*cd\b[^\r\n]*(?:;|\|\|)/.test(command)) return 'Use cd relative/path && command; do not use semicolon or fallback operators for the working directory.';
  if (/\b(?:install|ci)\b[\s\S]*&&\s*npm\s+(?:run\s+)?(?:dev|start)\b/.test(command)) return 'Separate dependency installation and preview startup into two actions so failure and readiness can be verified independently.';
  if (/\b(?:python3?|pip3?|uvicorn|gunicorn|flask|django|docker)\b|(?:^|[;&|])\s*(?:bash|sh|powershell)\s|\bnode\s+(?:\.\/)?(?:server|backend)/i.test(command)) return 'Only frontend installation and preview commands are supported';
}
