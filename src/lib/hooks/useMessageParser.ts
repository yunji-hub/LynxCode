type Message = any;
import { useCallback, useRef, useState } from 'react';
import { StreamingMessageParser } from '~/lib/runtime/message-parser';
import { workbenchStore } from '~/lib/stores/workbench';
import { chatStore } from '~/lib/stores/chat';
import { authStore } from '~/lib/stores/auth';
import { createScopedLogger } from '~/utils/logger';
import { actionsEditor, addActionAndRunAction } from '~/utils/addAndRunAction';
import { isLastChatNormal, isLastChatNormalId, isManage } from '~/lib/persistence';

const logger = createScopedLogger('useMessageParser');

const closed = new Set<string>();

/** 已调度过 actionsEditor 的消息，避免一条消息里的多个 artifact 重复触发命令执行 */
const editorScheduled = new Set<string>();

/**
 * 调度命令补全 / 自动执行（actionsEditor 内部会等待流式结束后再执行）。
 * artifact 的 action 全部挂在以 messageId 为 key 的 runner 上，因此这里只认 messageId。
 */
const scheduleActionsEditor = (messageId: string) => {
  if (!messageId || editorScheduled.has(messageId)) return;

  const runner = workbenchStore.artifacts.get()[messageId]?.runner;

  if (!runner) return;

  editorScheduled.add(messageId);
  actionsEditor(runner, isManage.get(), messageId);
};

const createBaseCallbacks = (mode: 'live' | 'history') => {
  const isHistory = mode === 'history';

  return {
    onArtifactOpen: (data: any) => {
      logger.trace('onArtifactOpen', data);

      if (localStorage.getItem('auth.window') !== '"app"') {
        workbenchStore.showWorkbench.set(true);
      }
      workbenchStore.addArtifact(data);
      workbenchStore.updateLastArtifactId(data.id);
    },
    onArtifactClose: (data: any) => {
      logger.trace('onArtifactClose');

      const key = `${data.messageId}:${data.id}`;
      if (closed.has(key)) return;
      closed.add(key);

      // 直接用当前关闭的 artifact 的 messageId：不能优先用 lastMessageId（可能还是上一个对话的 id），否则查不到 runner
      if (!isHistory) scheduleActionsEditor(data.messageId);
      workbenchStore.updateArtifact(data, { closed: true });
    },
    onActionOpen: (data: any) => {
      logger.trace('onActionOpen', data.action);

      if (data.action.type !== 'shell' && data.action.type !== 'start') {
        workbenchStore.addAction(data, isHistory ? { history: true } : undefined);
      }
    },
    onActionClose: (data: any) => {
      logger.trace('onActionClose', data.action);

      if (isHistory) {
        if (data.action.type === 'shell' || data.action.type === 'start') {
          workbenchStore.addAction(data, { history: true });
        }
        return;
      }

      if (data.action.type === 'shell' || data.action.type === 'start') {
        let isRun = true;
        if (isManage.get() > 1) {
          workbenchStore.addAction(data);
        } else {
          if (data.action.content.includes('Processing Database')) {
            workbenchStore.addAction(data);
            workbenchStore.runAction(data);
            return;
          } else {
            if (workbenchStore.lastMessageId !== data.messageId) {
              workbenchStore.addAction(data);
            } else {
              isRun = false;
            }
          }
        }
        // 兜底：即使没收到 artifact 关闭回调，也保证 npm 命令会被调度执行
        scheduleActionsEditor(data.messageId);
        if (workbenchStore.lastMessageId !== data.messageId && !workbenchStore.nowEndingStreaming && isRun) {
          workbenchStore.runAction(data);
        }
      } else {
        workbenchStore.runAction(data);
      }
    },
    onActionStream: (data) => {
      logger.trace('onActionStream', data.action);

      if (isHistory && data.action.type === 'file') {
        return;
      }

      const status = workbenchStore.chatAppended.get();
      workbenchStore.runAction(data, status);
    },
  };
};

const liveMessageParser = new StreamingMessageParser({
  callbacks: createBaseCallbacks('live'),
});

const historyMessageParser = new StreamingMessageParser({
  callbacks: createBaseCallbacks('history'),
  skipFileContent: true,
});

export function useMessageParser() {
  const [parsedMessages, setParsedMessages] = useState<{ [key: number]: string }>({});
  const parsedMessageKeys = useRef(new Map<number, string>());

  // 记录上一次解析的状态，用于判断是否需要整体重解析
  const parserStateRef = useRef<{ mode: 'live' | 'history' | null; first: boolean }>({
    mode: null,
    first: true,
  });

  const parseMessages = useCallback((messages: Message[] | any, isLoading: boolean) => {
    const mode = workbenchStore.chatAppended.get() ? 'live' : 'history';
    const parser = mode === 'live' ? liveMessageParser : historyMessageParser;
    const prev = parserStateRef.current;

    /**
     * 以下情况需要整体重解析（替换而不是追加），否则同一内容会被渲染多次：
     * 1. 首次解析（组件重新挂载时模块级解析器仍保留旧游标）；
     * 2. 解析器模式切换（打开历史对话后发送新消息）：新解析器对已有 messageId 没有游标，
     *    按“追加”处理会把历史内容再输出一遍，出现重复的项目文件卡片。
     */
    let reset = prev.first || prev.mode !== mode;

    if (import.meta.env.DEV && !isLoading) {
      reset = true;
    }

    if (reset) {
      liveMessageParser.reset();
      historyMessageParser.reset();
    }

    parserStateRef.current = { mode, first: false };

    for (const [index, message] of messages.entries()) {
      if (message.role === 'assistant') {
        (async () => {
          /*
           * 本地流式消息的 chat_id 是空字符串，直接作为 key 会让多条消息共用同一个解析游标、
           * 同一个 artifact（标题 / action 列表串台），这里按消息自身 id 兜底生成唯一 key。
           */
          const messageKey = message.chat_id || message.id || String(index);
          const replaced = parsedMessageKeys.current.get(index) !== messageKey;
          parsedMessageKeys.current.set(index, messageKey);
          const newParsedContent = parser.parse(messageKey, message.content);
          setParsedMessages((prevParsed) => ({
            ...prevParsed,
            [index]: !reset && !replaced ? (prevParsed[index] || '') + newParsedContent : newParsedContent,
          }));
        })();
      }
    }
  }, []);

  return { parsedMessages, parseMessages };
}
