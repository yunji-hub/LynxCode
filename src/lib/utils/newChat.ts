/**
 * 新建对话的公共逻辑
 *
 * 背景：侧边栏「新建对话」原先只做了 `window.location.href = '/chat'`。
 * 当当前已经在 `/chat` 且没有 id 时，浏览器（Electron 渲染层同样是 Chromium）
 * 认为是一次同地址跳转，不会重新加载页面；同时 React Router 的 root 级路由
 * 因 pathname 未变化也不会重新挂载 <Chat />，于是 useChat 内部已经累积的
 * 历史消息、chatStarted 状态、终端内容等全部保留下来 —— 表现就是「点了没反应」。
 *
 * 这里统一做一个「软重置」：清掉对话相关的全局状态后再跳转，
 * 即使页面没有重新加载，界面也会回到空的新对话状态。
 *
 * 另外：Electron 使用自定义 app:// 协议加载页面，`window.location.href = '/chat'`
 * 会被解析成 app://localhost/chat，页面同样不会重新加载，问题比浏览器更明显。
 */
import { clearAtomData, projectId, description, hasPreviewURL, projectVisibility, isManage } from '~/lib/persistence';
import { workbenchStore } from '~/lib/stores/workbench';
import { chatStore } from '~/lib/stores/chat';

/** 与 layout 中的 patternChat 保持一致：/chat 或 /chat/{id} */
export const CHAT_PATH_PATTERN = /^\/chat(\/.*)?$/;

/** 新建对话时广播给 <Chat /> 的自定义事件名 */
export const NEW_CHAT_EVENT = 'kiwi:new-chat';

/**
 * 清空当前对话相关的运行时状态（不涉及文件产物本身）
 * - 项目标识 / 标题 / 预览地址等 nano stores
 * - workbench 的 siteUUID、对话创建标记、终端内容
 * - chatStore 的对话开始状态
 */
export function resetChatRuntimeState(options: { keepSiteUUID?: boolean } = {}) {
  const { keepSiteUUID = false } = options;

  try {
    clearAtomData();
    projectId.set(undefined);
    description.set(undefined);
    hasPreviewURL.set('');
    projectVisibility.set(2);
    isManage.set(0);

    workbenchStore.setIsCreated(false);
    workbenchStore.setChatReferer(false);
    workbenchStore.setEndingStreaming(false);
    workbenchStore.setLastMessageId(null);
    workbenchStore.setBuildComplete(false);
    workbenchStore.updateBuildError(false);
    workbenchStore.backendPendingRun.set([]);

    if (!keepSiteUUID) {
      workbenchStore.setSiteUUID('');
    }

    // 终端残留内容清掉，避免新对话里看到上一条命令的输出
    workbenchStore.kiwiTerminal.terminal?.clear();
    workbenchStore.updateTerminalContent('');

    chatStore.setKey('started', false);
    chatStore.setKey('openStarted', false);
    chatStore.setKey('chatStatus', 'none');
    chatStore.setKey('openMenu', false);
  } catch (error) {
    console.error('[newChat] resetChatRuntimeState failed', error);
  }
}

/**
 * 新建对话入口
 *
 * 1) 先重置全局状态（保证即使页面不重载，界面也回到干净状态）
 * 2) 路径真的变了才做 history 跳转；路径没变则依赖调用方广播 NEW_CHAT_EVENT，
 *    由 <Chat /> 监听后清空自身消息列表
 */
export function startNewChat(navigate?: (path: string) => void) {
  const target = '/chat';
  const current = window.location.pathname;
  const hasQueryOrHash = Boolean(window.location.search || window.location.hash);

  resetChatRuntimeState();

  // 已在 /chat 且无残留 query/hash：URL 不变，靠 NEW_CHAT_EVENT 刷新界面
  if (current === target && !hasQueryOrHash) {
    return { navigated: false as const };
  }

  if (navigate) {
    navigate(target);
    return { navigated: true as const };
  }

  // 用 replace 而不是 push，避免「新建对话」在历史里堆出连续相同的记录
  window.history.replaceState({}, '', target);
  // replaceState 不会触发 popstate，手动派发一次让 React Router 感知
  window.dispatchEvent(new PopStateEvent('popstate'));

  return { navigated: true as const };
}