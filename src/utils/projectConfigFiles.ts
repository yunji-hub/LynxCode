export function isProjectConfigFile(filePath: string): boolean {
  const segments = filePath.replace(/^\/home\/project\//, '').replace(/\\/g, '/').split('/').filter((segment) => segment);
  const fileName = segments.at(-1) ?? '';

  if (!fileName || segments.length !== 1) {
    return false;
  }

  // 仅项目根目录下的配置才收进配置模块，src/ 等子目录内的同名文件仍按普通源码展示
  if (fileName === 'package.json' || fileName === 'package-lock.json') {
    return segments.length === 1;
  }

  if (/^tsconfig(\..+)?\.json$/.test(fileName) || /^jsconfig(\..+)?\.json$/.test(fileName)) {
    return fileName === 'tsconfig.json' || fileName === 'jsconfig.json' || segments.length === 1;
  }

  if (/\.config\.(js|cjs|mjs|ts|cts|mts)$/.test(fileName)) {
    return true;
  }

  if (/^\.env/.test(fileName) || fileName === '.gitignore' || fileName === '.npmrc' || fileName === '.editorconfig') {
    return true;
  }

  if (/^(vite|vitest|uno)\.config\.(js|ts|mjs|mts)$/.test(fileName)) {
    return true;
  }

  return false;
}
