export function isMobile() {
  // we use sm: as the breakpoint for mobile. It's currently set to 640px
  return globalThis.innerWidth < 640;
}

export function isMobileBrowser() {
  const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;
  // 常见移动设备的 User-Agent 关键词
  return /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(userAgent);
}
