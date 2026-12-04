/**
 * 预览地址解析工具
 * 用于从终端输出中识别项目启动后的本地 http 地址（如 http://localhost:5173/）
 * 以及把预览地址归一化成可直接展示 / 打开的形式。
 */

const ANSI_REG = /\u001b\[[0-9;]*[A-Za-z]/g;

// 常见本地开发地址：localhost / 127.0.0.1 / 0.0.0.0 / [::1]
const LOCAL_URL_REG = /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d{2,5})?(?:\/[^\s"'`<>)\]]*)?/gi;

// 端口号
const PORT_REG = /:(?:(\d{2,5}))/;

export interface LocalPreviewAddress {
  /** 归一化后的地址，如 http://localhost:5173/ */
  url: string;
  /** 端口号，无端口时为 0 */
  port: number;
}

/** 去掉终端 ANSI 颜色控制符 */
export function stripAnsi(text: string): string {
  return String(text || '').replace(ANSI_REG, '');
}

/** 把 0.0.0.0 / [::1] 归一化成 localhost，去掉结尾多余标点 */
function normalizeUrl(raw: string): string {
  let url = raw.trim();
  // 去掉结尾常见的标点符号（终端里地址后面常跟句号或逗号）
  url = url.replace(/[.,;:]+$/, '');

  try {
    const parsed = new URL(url);
    if (parsed.hostname === '0.0.0.0' || parsed.hostname === '[::1]' || parsed.hostname === '::1') {
      parsed.hostname = 'localhost';
    }
    // 只保留路径，丢弃 hash（dev server 的 hash 通常无意义）
    return `${parsed.protocol}//${parsed.host}${parsed.pathname === '' ? '/' : parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

/**
 * 从一段文本（通常是终端输出）中解析出本地预览地址
 * 返回最后一个匹配项，因为启动日志里真正可用的地址通常最后打印
 */
export function extractLocalPreviewUrl(text: string): LocalPreviewAddress | null {
  const plain = stripAnsi(text);
  const matches = plain.match(LOCAL_URL_REG);

  if (!matches || matches.length === 0) return null;

  const url = normalizeUrl(matches[matches.length - 1]);
  const portMatch = url.match(PORT_REG);

  return {
    url,
    port: portMatch ? Number(portMatch[1]) : 0,
  };
}

/**
 * 判断一个字符串是否是可直接展示的 http(s) 地址
 */
export function isHttpUrl(value: string): boolean {
  if (!value) return false;
  return /^https?:\/\/[^\s]+$/i.test(value.trim());
}

/**
 * 把任意预览地址归一化成可展示的完整地址
 * - 已经是 http(s) 开头 → 原样返回（去掉首尾空白）
 * - 形如 localhost:5173 → 补全 http://
 */
export function normalizePreviewUrl(value: string): string {
  const raw = String(value || '').trim();
  if (!raw) return '';

  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(raw)) {
    return normalizeUrl(`http://${raw}`);
  }

  return raw;
}

/**
 * 从预览地址中取出端口，取不到返回 0
 */
export function getPreviewPort(value: string): number {
  const match = String(value || '').match(PORT_REG);
  return match ? Number(match[1]) : 0;
}