/**
 * 命令工作目录解析
 *
 * 模型输出的命令可能带有目录前缀，例如：
 *   - `cd frontend && npm install`
 *   - `cd backend && pip install -r requirements.txt`
 *   - `cd ./server && npm run dev`
 *
 * Electron 端执行命令时默认 cwd 为「工作目录/{siteUUID}」，
 * 这里把命令里的 `cd xxx` 前缀解析成相对项目根目录的子目录，
 * 并把剩余命令作为真正要执行的命令，保证在对应子目录中执行。
 */

export interface ParsedCommand {
  /** 相对项目根目录的子目录，空字符串表示项目根目录 */
  cwd: string;
  /** 去掉 cd 前缀后真正要执行的命令 */
  command: string;
}

/** 匹配开头的 cd 片段：cd xxx && / cd xxx ; / cd xxx\n */
const CD_PREFIX_REGEX = /^\s*cd\s+(?:"([^"]+)"|'([^']+)'|([^\s&;|]+))\s*(?:&&|;|\|\|)\s*/i;

/** 匹配开头的 cd 片段（无后续命令，仅切换目录） */
const CD_ONLY_REGEX = /^\s*cd\s+(?:"([^"]+)"|'([^']+)'|([^\s&;|]+))\s*$/i;

/** 归一化目录：去掉 ./ 前缀、结尾斜杠，统一为 / 分隔 */
function normalizeDir(dir: string): string {
  return String(dir || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');
}

/**
 * 解析命令中的工作目录
 * 支持多级前缀，如 `cd a && cd b && npm install`
 */
export function parseCommandCwd(rawCommand: string): ParsedCommand {
  let command = String(rawCommand || '').trim();
  const dirs: string[] = [];

  // 最多解析 5 层，避免异常输入导致死循环
  for (let i = 0; i < 5; i++) {
    const match = command.match(CD_PREFIX_REGEX);

    if (!match) {
      // 只有 cd 没有后续命令时，也记录目录
      const only = command.match(CD_ONLY_REGEX);

      if (only) {
        const dir = normalizeDir(only[1] || only[2] || only[3] || '');

        if (dir) dirs.push(dir);
        command = '';
      }

      break;
    }

    const dir = normalizeDir(match[1] || match[2] || match[3] || '');

    if (dir) dirs.push(dir);
    command = command.slice(match[0].length).trim();
  }

  return { cwd: dirs.join('/'), command };
}

/**
 * 从命令中取用于展示的简短描述（去掉 cd 前缀）
 */
export function stripCdPrefix(rawCommand: string): string {
  const { command } = parseCommandCwd(rawCommand);
  return command || String(rawCommand || '').trim();
}