/**
 * 开源版：会员/套餐相关常量与工具。
 * 保留常量定义以避免其余代码引用报错；会员体系已移除，这些常量仅用于占位。
 */

export const CODE_PLAN_FREE = 'FREE';
export const CODE_PLAN_TASTE = 'TASTE';
export const CODE_PLAN_PRO = 'PRO';
export const CODE_PLAN_PRO_MONTH = 'PRO_MONTH';
export const CODE_PLAN_PRO_YEARLY = 'PRO_YEARLY';
export const CODE_PLAN_QUARTER = 'QUARTER';
export const CODE_PLAN_ADVANCE = 'ADVANCE';
export const CODE_PLAN_ENTERPRISE = 'ENTERPRISE';
export const CODE_PLAN_PERMIUM = 'PREMIUM';
export const DAYS7 = 7;

/** 把过期时间戳格式化为「X天 / X小时」 */
export function formatTimestampDiff(timestamp: number, t?: (key: string) => string): string {
  const diff = timestamp - Date.now();
  if (diff <= 0) return t?.('chatTask.expired') || '已过期';
  const days = Math.floor(diff / (24 * 3600 * 1000));
  const hours = Math.floor((diff % (24 * 3600 * 1000)) / (3600 * 1000));
  if (days > 0) return `${days}${t?.('chatTask.day') || '天'}`;
  return `${hours}${t?.('chatTask.hour') || '小时'}`;
}
