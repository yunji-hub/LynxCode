export const aiFanfanChatCode = '';

// 1. 纯净的检测函数：增加对屏幕宽度的检测，处理 PC 浏览器模拟移动端的情况
export const checkIsMobile = () => {
  const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;
  const isMobileUA = /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(userAgent);

  // 结合宽度判断：如果是移动端 UA 或者 屏幕宽度小于 768px
  const isMobile = isMobileUA || window.innerWidth < 768;

  // 更新全局状态
  // @ts-ignore
  window.isMobile = isMobile;
  return isMobile;
};

// 2. 脚本执行函数
export const createExecuteScript = (scriptId: string, script: string, isRemove?: boolean) => {
  // 实时检测一次，确保状态最新
  const isMobile = checkIsMobile();

  if (isRemove) {
    const insAffImRoot = document.getElementsByTagName('ins');
    if (insAffImRoot.length > 0) insAffImRoot[0].remove();
    return;
  }

  // 如果是移动端，直接拦截并移除可能已存在的旧脚本
  if (isMobile) {
    const existingScript = document.getElementById(scriptId);
    if (existingScript) existingScript.remove();
    const insAffImRoot = document.getElementsByTagName('ins');
    if (insAffImRoot.length > 0) insAffImRoot[0].remove();
    return;
  }

  // 如果已存在则不再重复创建
  if (document.getElementById(scriptId)) return;

  const scriptElement = document.createElement('script');
  scriptElement.id = scriptId;
  scriptElement.textContent = script;
  document.head.appendChild(scriptElement);
  return scriptElement;
};
