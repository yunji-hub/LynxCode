/** Program-owned runtime messages only. Never translate commands, paths or tool output. */
let currentLanguage = 'zh_CN';
export function setRuntimeLanguage(language: string): void { currentLanguage = language; }
export function runtimeText(chinese: string, english: string): string {
  return currentLanguage.toLowerCase().startsWith('zh') ? chinese : english;
}
