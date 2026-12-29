import { runtimeText } from '~/locales/runtimeText';
import { ensureModelProjectTitle } from './modelProjectTitle';
import { getPromptProjectTitle, resolveProjectTitle } from './projectTitle';
import { getProjectEdits, saveProjectEdits, getProjectCommands } from './db';
import { completedMessageFiles } from '~/utils/artifactActions';
import { queueProjectSave } from '~/utils/projectSaveQueue';
import { getHistoryCommands, resolveHistoryCommands } from '~/utils/historyCommands';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useState, useEffect, useRef, useMemo } from 'react';
import { atom } from 'nanostores';
import { useStore } from '@nanostores/react';
type Message = any;
import { toast } from 'react-toastify';
import { workbenchStore } from '~/lib/stores/workbench';
import {
  updatCurrentChatInfo,
  authStore,
  setMemberShipType,
  setMemberShipVisible,
  updateAutoFixProblemNums,
  setRiskOpenVisible,
} from '~/lib/stores/auth';
import { chatStore, setShowBg } from '~/lib/stores/chat';
import { openDatabase, setMessages, getNextId, getUrlId, getMessages, getMessagesBySiteUUID } from './db';
import { chatXHROperation, createChatProject, getChatProjectInfoById, updateChatProject } from '~/http/api';
import { toastConfigNone } from '~/utils/toast.config';
import il8n from '~/locales/il8n';
import { throttle } from 'lodash';
import { callFlutterNoticeHandler } from '~/utils/appRun';
import { CODE_PLAN_FREE, DAYS7 } from '~/utils/recharge';
import usePermissions from '../hooks/usePermissions';
import { startHeartbeat } from '../stores/heartbeat';

export interface ChatHistoryItem {
  id: string;
  isManage: number;
  urlId?: string;
  siteUUID?: string;
  description?: string;
  messages: Message[];
  timestamp: string;
  currentUUID?: string | null;
  createTime: string | number | any;
  updateTime: string | number;
  createdBy: null | string;
  updatedBy: null | string;
  projectId: string | number;
  title: string;
  uuid: string;
  status: number;
  formId: string | number;
  fromType: number;
  expired?: boolean;
  risk?: number;
  riskMark?: string | null;
  aiCheck?: number;
}

const persistenceEnabled = !import.meta.env.VITE_DISABLE_PERSISTENCE;

export const db = persistenceEnabled ? await openDatabase() : undefined;
export const projectId = atom<string | undefined>(undefined); // 保存projectId
export const description = atom<string | undefined>(undefined); // 保存项目name
export const projectVisibility = atom<number>(2);
export const hasPreviewURL = atom<string>('');
export const isStreaming = atom<boolean>(false); // 是否对话过程中
export const isManage = atom<number>(0); // 是否是生成数据库和管理后台
export const isManageChatId = atom<string>(''); // 管理后台开始的对话id
export const isAtomLLM = atom<boolean>(false); // 是否接入大模型
export const isAtomLLMOpened = atom<boolean>(false); // 大模型是否已经接入
export const isManageStarted = atom<boolean>(false); // 是否是生成数据库和管理后台 - 数据绑定出事状态
export const isLastChatNormal = atom<boolean>(false); // 最后一个是不是普通对话
export const isLastChatNormalId = atom<string>(''); // 最后一个可以执行的chat_id
export const generatorCLIType = atom<string | null>('react'); // 生成器类型
export const isSaveTitle = atom<boolean>(false);

export const isApplet = atom<boolean>(false); // 是否需要生成小程序

export const isTechStack = atom<number>(0); // 技术栈
export const isCache = atom<number>(0); // 是否有缓存
export const isDatabase = atom<number>(0); // 是否数据库

export const isBackendChatLength = atom<number>(0); // 后端技术栈 - 对话数据长度
export const isBackendHertBeat = atom<boolean>(false); // 后端心跳
export const isShowDockerLogs = atom<boolean>(false); // 是否是管理docker日志
export const isWebStartDev = atom<boolean>(false); // 后端技术栈是否开启dev

export function useChatHistory() {
  const navigate = useNavigate();
  const hasRun = useRef(false);
  const { id: mixedId } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const prompt = searchParams.get('prompt');
  const create = searchParams.get('create');
  const auth = useStore(authStore);

  const { member } = usePermissions();

  const [initialMessages, setInitialMessages] = useState<Message[]>([]);
  const [ready, setReady] = useState<boolean>(false);
  const [urlId, setUrlId] = useState<string | undefined>();
  const [isSetTitle, setIsSetTitle] = useState(false);
  const [chatInfo, setChatInfo] = useState<any>(null);
  const savedFileSnapshots = useRef(new Map<string, string>());
  const historyStartup = useRef<{ project: string; files: Record<string, string> }>();
  const historyStartupStarted = useRef(false);

  /*
   * 本地模式判定：开源版本地运行时没有后端项目接口，
   * 项目数据完全依赖 IndexedDB 持久化。
   * 判定依据：IndexedDB 可用，且未配置后端代理地址（VITE_API_PROXY_URL）。
   */
  const isLocalMode = Boolean(db) && !import.meta.env.VITE_API_PROXY_URL;

  useEffect(() => {
    const startup = historyStartup.current;
    if (!ready || !startup || historyStartupStarted.current) return;
    historyStartupStarted.current = true;
    const notice = toast.loading(runtimeText('正在检查历史项目并启动预览…', 'Checking the saved project and starting its preview…'));
    let superseded = false;
    const clearNotice = () => { superseded = true; toast.dismiss(notice); };
    // A later repair/manual startup owns the current result. Its successful
    // preview must not leave the earlier history-start failure on screen.
    const unsubscribePreview = workbenchStore.previews.listen(url => { if (url) clearNotice(); });
    const unsubscribeRepair = workbenchStore.repairResult.listen(result => {
      if (result?.status === 'verifying' || result?.status === 'passed') clearNotice();
    });
    void (async () => {
      try {
        const saved = await getProjectCommands(startup.project);
        if (workbenchStore.siteUUID !== startup.project) return;
        const commands = resolveHistoryCommands(saved, initialMessages, startup.files);
        if (!commands.some(command => command.type === 'start')) {
          throw new Error(runtimeText('历史项目未保存可用的预览启动指令，请补充启动指令后重试。', 'The saved project has no usable preview startup command. Add one and retry.'));
        }
        await workbenchStore.restartHistory(commands);
        if (workbenchStore.siteUUID !== startup.project) return;
        workbenchStore.currentView.set('preview');
        if (!superseded) toast.update(notice, { render: runtimeText('历史项目预览已启动', 'Saved project preview started'), type: 'success', isLoading: false, autoClose: 3000 });
      } catch (error: any) {
        if (superseded || workbenchStore.siteUUID !== startup.project) return;
        // Detailed output is already retained in the terminal/problem history.
        // Never put the full stack trace in a non-dismissible overlay.
        toast.update(notice, { render: runtimeText('历史项目启动失败，请查看左侧问题记录或终端详情，修复后重试。', 'Could not start the saved project. Check its issue records or terminal, fix the problem and retry.'), type: 'error', isLoading: false, autoClose: 5000, closeButton: true, closeOnClick: true, pauseOnHover: false });
      } finally {
        if (workbenchStore.siteUUID !== startup.project) toast.dismiss(notice);
      }
    })();
    return () => { clearNotice(); unsubscribePreview(); unsubscribeRepair(); };
  }, [ready, initialMessages]);

  const chatInfoFailed = (error: any) => {
    if (auth.window === 'app') {
      callFlutterNoticeHandler({ type: 'fetchChatFailed', message: error.message });
    } else {
      toast.error(JSON.stringify(error.message), toastConfigNone);
      setTimeout(() => {
        workbenchStore.setSiteUUID('');
        navigate('/', { replace: true });
      }, 1500);
    }
  };

  useEffect(() => {
    if (mixedId) {
      if (prompt && create) {
        setInitialMessages([]);
        chatStore.setKey('started', true);
        chatStore.setKey('openStarted', true);
        chatStore.setKey('chatStatus', 'start');
        workbenchStore.setSiteUUID(mixedId);
        setReady(true);
        return;
      }

      /*
       * 本地模式（开源版）：项目数据只存在 IndexedDB 中，没有可用的后端接口。
       * 之前这里直接调用 getChatProjectInfoById，请求失败后 chatInfoFailed 会把地址
       * 重定向回首页，表现就是「点项目列表没任何反应」。
       * 因此本地模式改为直接从 IndexedDB 恢复对话，并打开工作台展示代码。
       */
      if (isLocalMode) {
        (async () => {
          try {
            workbenchStore.setSiteUUID(mixedId);
            chatStore.setKey('chatStatus', 'none');
            workbenchStore.readonlyAction.set(true);

            const record = await getMessagesBySiteUUID(db!, mixedId);

            if (!record) {
              chatInfoFailed({ message: il8n.t('toast.errorChatInfo') });
              return;
            }

            const localMessages: Message[] = Array.isArray(record.messages) ? record.messages : [];
            const localTitle = (record.description || record.title) || runtimeText('未命名项目', 'Untitled project');

            // Restore the latest version of each file without executing historical commands.
            const restoredFiles: Record<string, string> = {};
            for (const message of localMessages) {
              if (message.role !== 'assistant' || typeof message.content !== 'string') continue;
              Object.assign(restoredFiles, completedMessageFiles(message.content));
            }
            workbenchStore.setChatAppend(false);
            Object.assign(restoredFiles, await getProjectEdits(record.currentUUID || record.id || mixedId));
            workbenchStore.fastPopulateFiles(restoredFiles);
            workbenchStore.restoreConversationPresentation(localMessages);
            if (Object.keys(restoredFiles).length) workbenchStore.setSelectedFile(`/home/project/${Object.keys(restoredFiles)[0]}`);
            setInitialMessages(localMessages);
            setUrlId(record.urlId || record.id);
            workbenchStore.setSiteUUID(record.currentUUID || record.id || mixedId);
            projectId.set(record.id || mixedId);
            description.set(localTitle);
            setIsSetTitle(true);
            document.title = `${localTitle} - ${il8n.t('documentTitle')}`;

            // 有历史对话即视为已开始，工作台才会渲染
            chatStore.setKey('started', localMessages.length > 0);
            chatStore.setKey('openStarted', localMessages.length > 0);

            // 打开工作台并默认停在代码视图，让用户直接看到项目代码
            workbenchStore.currentView.set('code');
            workbenchStore.showWorkbench.set(true);
            // Start only after the workbench/terminal has mounted. Historical actions
            // remain read-only; this is a separate runtime startup, not action replay.
            historyStartup.current = { project: workbenchStore.siteUUID, files: restoredFiles };
          } catch (error: any) {
            chatInfoFailed(error);
          } finally {
            workbenchStore.setBuildComplete(false);
            workbenchStore.readonlyAction.set(false);
            setReady(true);
          }
        })();
        return;
      }

      (async () => {
        try {
          workbenchStore.setBuildComplete(true);
          workbenchStore.readonlyAction.set(true);
          chatStore.setKey('chatStatus', 'start');
          let tempInfo = null;
          const resInfo: any = await getChatProjectInfoById(mixedId);
          if (resInfo.code === 200) {
            tempInfo = resInfo.data;
            updateAutoFixProblemNums(0);

            // 免费会员项目只有7天有效期
            if (tempInfo.expired) {
              setMemberShipType('member');
              setMemberShipVisible(true);
              if (auth.window === 'app') {
                callFlutterNoticeHandler({ type: 'memberProjectExpired' });
              } else {
                navigate('/', { replace: true });
              }
              return false;
            }
            // 免费会员项目只有7天有效期
            if (member === CODE_PLAN_FREE) {
              const currentTime = Date.now();
              const createTime = tempInfo.createTime;

              if (currentTime - createTime >= DAYS7) {
                setMemberShipType('member');
                setMemberShipVisible(true);
                if (auth.window === 'app') {
                  callFlutterNoticeHandler({ type: 'memberProjectExpired' });
                } else {
                  navigate('/', { replace: true });
                }
                return false;
              }
            }

            if (tempInfo.risk === 3) {
              if (auth.window === 'app') {
                callFlutterNoticeHandler({ type: 'riskProject' });
              } else {
                setRiskOpenVisible(true);
                navigate('/', { replace: true });
              }
              return;
            }

            setChatInfo(resInfo.data);
            updatCurrentChatInfo(resInfo.data);

            if (tempInfo.isManage > 1) {
              isManage.set(tempInfo.isManage);
              isManageStarted.set(true);
              workbenchStore.runPendingActions(mixedId);
              localStorage.removeItem('isBackManager');
            }
          } else {
            chatInfoFailed({ message: resInfo.message || il8n.t('toast.errorChatInfo') });
            return;
          }

          workbenchStore.setSiteUUID(mixedId);
          const res: any = await chatXHROperation({ site_uuid: mixedId, type: 0, request_type: 'get_chat' });
          if (res.code === 200) {
            try {
              const data: any = JSON.parse(res.data.data);
              if (data === '' || res.data.status === false || res.data.errorMessage !== '') {
                chatInfoFailed({ message: res.data.errorMessage || il8n.t('toast.errorChatInfo') });
              } else {
                // Fast pass: Extract files immediately to populate the editor
                // 快速通道：立即提取文件以填充编辑器
                setTimeout(() => {
                  // try {
                  //   const actionRegex = /<kiwiAction([^>]+)>([\s\S]*?)<\/kiwiAction>/g;
                  //   const pendingFiles: Record<string, string> = {};
                  //   const pendingActions: any[] = [];

                  //   for (const msg of data) {
                  //     if (msg['@type'] === 'AIMessage' || msg.role === 'assistant') {
                  //       let match;
                  //       while ((match = actionRegex.exec(msg.content)) !== null) {
                  //         const attrs = match[1];
                  //         const content = match[2];
                  //         const typeMatch = attrs.match(/type="([^"]+)"/);
                  //         const pathMatch = attrs.match(/filePath="([^"]+)"/);

                  //         if (typeMatch?.[1] === 'file' && pathMatch?.[1]) {
                  //           pendingFiles[pathMatch[1]] = content;
                  //         }
                  //       }
                  //     }
                  //   }

                  //   console.log('pendingFiles', pendingFiles);
                  //   if (Object.keys(pendingFiles).length > 0) {
                  //     workbenchStore.fastPopulateFiles(pendingFiles);
                  //   }
                  // } catch (e) {
                  //   console.error('Fast pass file parsing failed', e);
                  // }

                  try {
                    (async () => {
                      const res: any = await chatXHROperation({
                        site_uuid: mixedId,
                        type: 1,
                        request_type: 'get_website_file',
                      });
                      const filesData = JSON.parse(res.data.data);
                      let pendingFiles: Record<string, string> = {};
                      for (const item of filesData) {
                        pendingFiles[item.path] = item.content;
                      }
                      if (Object.keys(pendingFiles).length > 0) {
                        workbenchStore.fastPopulateFiles(pendingFiles);
                      }
                    })();
                  } catch (e) {
                    console.error('get_website_file failed', e);
                  }
                }, 0); // 从最后一个消息往前遍历，查找包含 <kiwiArtifact 的 AIMessage
                let found = false;
                for (let i = data.length - 1; i >= 0; i--) {
                  const item = data[i];
                  if (item['@type'] === 'AIMessage' && item.content && item.content.includes('<kiwiArtifact')) {
                    workbenchStore.setLastMessageId(item.chat_id);
                    found = true;
                    break;
                  }
                }
                // 如果未找到，则默认使用最后一条消息的 chat_id
                if (!found && data.length > 0) {
                  workbenchStore.setLastMessageId(null);
                }
                const newData = data.map((item: any) => {
                  return {
                    ...item,
                    content: item.content,
                    ...{ role: item['@type'] === 'HumanMessage' ? 'user' : 'assistant' },
                  };
                });
                setInitialMessages(newData);

                if (tempInfo.previewUrl) {
                  hasPreviewURL.set(tempInfo.previewUrl);
                }

                // 没有找到 chatId
                const assistantArr = newData.filter((item: any) => item.role === 'assistant');
                let chatIdManager = '';
                for (const item of assistantArr) {
                  if (item.content.indexOf(`Processing Database`) >= 0) {
                    chatIdManager = item.chat_id;
                  }
                }

                if (tempInfo.isManage <= 1) {
                  // deepbase项目，需要判断是否有 chatId
                  if (chatIdManager) {
                    if (tempInfo.isManage === 0 || !tempInfo.chatId) {
                      isManageChatId.set(chatIdManager);
                      await updateChatProject(tempInfo.projectId, {
                        isManage: 1,
                        uuid: tempInfo.uuid,
                        chatId: chatIdManager,
                      });
                    }
                    isManage.set(1);
                    isManageStarted.set(true);
                    isManageChatId.set(tempInfo?.chatId || chatIdManager);
                  } else {
                    if (tempInfo.isManage === 1) {
                      isManageChatId.set('');
                      await updateChatProject(tempInfo.projectId, {
                        isManage: 0,
                        uuid: tempInfo.uuid,
                        chatId: '',
                      });
                    }
                    isManage.set(0);
                    isManageStarted.set(false);
                    isManageChatId.set('');
                  }
                } else {
                  // 是后端技术栈时，需要定时心跳
                  // 需要内容数据大于2条以上时，才会执行这个心跳
                  isBackendChatLength.set(newData.length);
                  if (newData.length > 2) {
                    isShowDockerLogs.set(true);
                    startHeartbeat(45000, tempInfo.uuid);
                  }
                }
                // 是否是小程序
                if (tempInfo?.webType === 1) {
                  isApplet.set(true);
                }

                // 是否接入大模型
                if (tempInfo.isLlm) {
                  isAtomLLMOpened.set(true);
                  isAtomLLM.set(true);
                }

                // 设置后台信息内容
                isDatabase.set(tempInfo.chooseDatabase);
                isCache.set(tempInfo.chooseCache);
                isTechStack.set(isManage.get());

                projectId.set(tempInfo.projectId);
                description.set(tempInfo.title);
                setIsSetTitle(true);
                workbenchStore.setBuildComplete(false);
                document.title = `${tempInfo.title} - ${il8n.t('documentTitle')}`;
                projectVisibility.set(tempInfo.grade || 2);
              }
              setTimeout(() => {
                setReady(true);
              }, 160);
            } catch (error) {
              chatInfoFailed(error);
            }
          } else {
            chatInfoFailed(res);
          }
        } catch (error: any) {
          chatInfoFailed(error);
        } finally {
          workbenchStore.setBuildComplete(false);
          workbenchStore.readonlyAction.set(false);
        }
      })();
    }
  }, []);

  const artifactRegex = /<kiwiArtifact[^>]*>/g;
  const extractAttribute = (tag: string, attributeName: string): string | undefined => {
    const match = tag.match(new RegExp(`${attributeName}="([^"]*)"`, 'i'));
    return match ? match[1] : undefined;
  };

  return {
    ready: !mixedId || ready,
    setReady,
    initialMessages,
    setInitialMessages,
    storeMessageHistory: async (messages: Message[], saveFiles = false) => {
      if (messages.length === 0) {
        return;
      }
      const { firstArtifact } = workbenchStore;

      if (workbenchStore.siteUUID) {
        throttledNavigateChat(workbenchStore.siteUUID);
        workbenchStore.setSiteUUID(workbenchStore.siteUUID);
        setShowBg(false);
      }
      if (!workbenchStore.chatCreated && !workbenchStore.siteUUID) return;
      const currentUUID = workbenchStore.siteUUID;
      const savedMessages = messages.map(message => ({ ...message }));
      const snapshotId = currentUUID || (db ? await getNextId(db) : 'no-local-history');
      let firstTitle: any = '';
      const firstAssistantText = messages.find(message => message.role === 'assistant' && typeof message.content === 'string')?.content;
      const artifactMatches = typeof firstAssistantText === 'string' ? firstAssistantText.match(artifactRegex) : undefined;
      if (artifactMatches && artifactMatches.length > 0) {
        let matchStr = artifactMatches[0];
        firstTitle = extractAttribute(matchStr, 'title');
      }

      // 标题（从 artifact 提取）
      if (!description.get() && (getPromptProjectTitle(messages) || firstTitle || firstArtifact?.title)) {
        description.set(getPromptProjectTitle(messages) || firstTitle || firstArtifact?.title || runtimeText('未命名项目', 'Untitled project'));
      }
      const savedTitle = description.get();
      const savedUrlId = urlId || snapshotId;
      return queueProjectSave(snapshotId, async () => {
        // 本地持久化到 IndexedDB（用 siteUUID 作为主键）
        if (saveFiles && currentUUID) {
          // Save only complete actions from the newest response, never an editor's partial buffer.
          // Merging just this response also preserves earlier visual edits and unchanged files.
          const newest = [...savedMessages].reverse().find(message => message.role === 'assistant');
          const files = completedMessageFiles(typeof newest?.content === 'string' ? newest.content : '');
          const responseKey = `${currentUUID}:${newest?.chat_id || newest?.id || savedMessages.length}`;
          if (Object.keys(files).length && savedFileSnapshots.current.get(responseKey) !== newest.content) {
            await saveProjectEdits(currentUUID, files);
            savedFileSnapshots.current.set(responseKey, newest.content);
          }
        }
        if (db) {
          const id = snapshotId;
          if (workbenchStore.siteUUID === currentUUID) projectId.set(id);
          await setMessages(db, id, savedMessages, savedUrlId, savedTitle, new Date().toISOString(), currentUUID);
          if (saveFiles && initialMessages.length === 0) void ensureModelProjectTitle({ id, currentUUID, messages: savedMessages });
        }
      });
    },
    duplicateCurrentChat: async (listItemId: string) => {
      // if (!db || (!mixedId && !listItemId)) {
      //   return;
      // }
      // try {
      //   const newId = await duplicateChat(db, mixedId || listItemId);
      //   navigate(`/chat/${newId}`);
      //   toast.success('Chat duplicated successfully');
      // } catch (error) {
      //   toast.error('Failed to duplicate chat');
      //   console.log(error);
      // }
    },
    importChat: async (description: string, messages: Message[]) => {
      // if (!db) {
      //   return;
      // }
      // try {
      //   const newId = await createChatFromMessages(db, description, messages);
      //   window.location.href = `/chat/${newId}`;
      //   toast.success('Chat imported successfully');
      // } catch (error) {
      //   if (error instanceof Error) {
      //     toast.error('Failed to import chat: ' + error.message);
      //   } else {
      //     toast.error('Failed to import chat');
      //   }
      // }
    },
    exportChat: async (id = urlId) => {
      // if (!db || !id) {
      //   return;
      // }
      // const chat = await getMessages(db, id);
      // const chatData = {
      //   messages: chat.messages,
      //   description: chat.description,
      //   exportDate: new Date().toISOString(),
      // };
      // const blob = new Blob([JSON.stringify(chatData, null, 2)], { type: 'application/json' });
      // const url = URL.createObjectURL(blob);
      // const a = document.createElement('a');
      // a.href = url;
      // a.download = `chat-${new Date().toISOString()}.json`;
      // document.body.appendChild(a);
      // a.click();
      // document.body.removeChild(a);
      // URL.revokeObjectURL(url);
    },
  };
}

export function clearAtomData() {
  hasPreviewURL.set('');
  projectVisibility.set(2);
  description.set(undefined);
  projectId.set(undefined);
  isManage.set(0);
}

function navigateChat(nextId: string) {
  /**
   * FIXME: Using the intended navigate function causes a rerender for <Chat /> that breaks the app.
   *
   * `navigate(`/chat/${nextId}`, { replace: true });`
   */
  const url = new URL(window.location.href);
  url.pathname = `/chat/${nextId}`;

  window.history.replaceState({}, '', url);
}

function navigateChatMatch(nextId: string) {
  const newPath = `/chat/${nextId}`;
  if (window.location.pathname !== newPath) {
    const url = new URL(window.location.href);
    url.pathname = newPath;
    window.history.replaceState({}, '', url);
  }
}

const throttledNavigateChat = throttle((nextId: string) => {
  const newPath = `/chat/${nextId}`;
  if (window.location.pathname !== newPath) {
    const url = new URL(window.location.href);
    url.pathname = newPath;
    window.history.replaceState({}, '', url);
  }
}, 300);


/**
 * 从本地 IndexedDB 读取某个 siteUUID 的对话消息
 * 开源版本地持久化以 siteUUID 为主键（见 storeMessageHistory）
 */
export async function loadStoredMessages(id: string): Promise<any[]> {
  if (!db || !id) return [];
  try {
    const chat = await getMessages(db, id);
    return Array.isArray(chat?.messages) ? chat.messages : [];
  } catch (error) {
    console.error('[useChatHistory] loadStoredMessages failed', error);
    return [];
  }
}
