import { referenceImages } from '~/utils/referenceImages';
import { snapshotConversation } from '~/utils/conversationSnapshot';
import { flushProjectSaves } from '~/utils/projectSaveQueue';
/*
 * @ts-nocheck
 * Preventing TS checks with files presented in the video for a better presentation.
 */
import { useStore } from '@nanostores/react';
import { usePreviewLease } from '~/lib/hooks/usePreviewLease';
import { useAnimate } from 'framer-motion';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { toastConfigNone } from '~/utils/toast.config';
import { useMessageParser, usePromptEnhancer, useShortcuts, useSnapScroll } from '~/lib/hooks';
import { description, isApplet, isManage, useChatHistory } from '~/lib/persistence';
import { chatStore } from '~/lib/stores/chat';
import { workbenchStore } from '~/lib/stores/workbench';
import {
  authStore,
  updateSignStatus,
  setInsufficientVisible,
  setToken,
  setRefreshToken,
  setGeneratorType,
  updateTaskInformations,
  setTaskViaible,
  setRechargeVisible,
  setRechargeTabValue,
  setRechargeTypeString,
  setAppletCallback,
  setTipType,
  setTipVisible,
  updateAutoFixProblemNums,
} from '~/lib/stores/auth';
import {
  oldEditorElements,
  currentEditorElementId,
  newEditorElements,
  injectElementPosition,
  isViewEditor,
  iframeLoaded,
} from '~/lib/stores/inject';
import { PROMPT_COOKIE_KEY } from '~/utils/constants';
import { cubicEasingFn } from '~/utils/easings';
import { createScopedLogger, renderLogger } from '~/utils/logger';
import { BaseChat } from './BaseChat';
import Cookies from 'js-cookie';
import { debounce } from '~/utils/debounce';
import useChat from '~/lib/hooks/useChat';
import { createGetNewProjectUUID, checkMemberStatusReminder, checkPayOrderLocalesStatus } from '~/http/api';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import setCookitDomain from '~/utils/cookieDomain';
import { getCurrmentAttrs } from '~/utils/replaceFileContent';
import { CODE_PLAN_FREE, CODE_PLAN_TASTE } from '~/utils/recharge';
import usePermissions from '~/lib/hooks/usePermissions';
import { classNames } from '~/utils/classNames';
import type { ITerminal } from '~/types/terminal';
import { createExecuteScript } from '~/utils/executeScript';
import { NEW_CHAT_EVENT } from '~/lib/utils/newChat';
import PreviewLoadingClient from '../workbench/PreviewLoading.Client';

const logger = createScopedLogger('Chat');
const domainRegex = /^(https?:\/\/)?(?:[a-z0-9\-]+\.)*example\.com$/i;
const PREVIEW_MEMBER_POPUP_TYPE = 1;
const PREVIEW_MEMBER_POPUP_DELAY = 10000;
const PREVIEW_MEMBER_POPUP_CHECKED_KEY = 'preview_member_popup_checked';

export function Chat() {
  const { t } = useTranslation();
  renderLogger.trace('Chat');

  const { ready, setReady, initialMessages, setInitialMessages, storeMessageHistory, importChat, exportChat } =
    useChatHistory();
  const title = useStore(description);
  const managerNum = useStore(isManage);
  const [hideLoading, setHideLoading] = useState(false);

  return (
    <>
      {ready && (
        <ChatImpl
          setReady={setReady}
          description={title}
          initialMessages={initialMessages}
          setInitialMessages={setInitialMessages}
          exportChat={exportChat}
          storeMessageHistory={storeMessageHistory}
          importChat={importChat}
        />
      )}

      {!hideLoading && (
        <div
          className={classNames(
            'absolute inset-0 flex flex-col items-center justify-center bg-white dark:bg-[#323232]',
            ready ? 'animate-fade-out' : 'opacity-100',
          )}
          onAnimationEnd={() => ready && setHideLoading(true)}
        >
          <PreviewLoadingClient />
          {/* {managerNum > 1 && (
            <>
            </>
          )} */}
        </div>
      )}
    </>
  );
}

interface ChatProps {
  setReady: (ready: boolean) => void;
  initialMessages: any[];
  setInitialMessages: (messages: any[]) => void;
  storeMessageHistory: (messages: any[], saveFiles?: boolean) => Promise<void>;
  importChat: (description: string, messages: any[]) => Promise<void>;
  exportChat: () => void;
  description?: string;
}

export const ChatImpl = memo(
  ({
    setReady,
    description,
    initialMessages,
    setInitialMessages,
    storeMessageHistory,
    importChat,
    exportChat,
  }: ChatProps) => {
    useShortcuts();

    const locales = import.meta.env.VITE_BASE_LOCALES;

    const [searchParams] = useSearchParams();
    const mathIDSearch = searchParams.get('mathID');

    const { t } = useTranslation();
    const navigate = useNavigate();
    const keeponce = useRef(false);

    const { member } = usePermissions();

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const previewPopupTimerRef = useRef<number | null>(null);
    const previewPopupRequestingRef = useRef(false);
    const [chatStarted, setChatStarted] = useState(initialMessages.length > 0);
    const [uploadedFiles, setUploadedFiles] = useState<File[]>([]); // Move here
    const [imageDataList, setImageDataList] = useState<string[]>([]); // Move here

    const { showChat } = useStore(chatStore);
    const auth = useStore(authStore);
    const isPreviewIframeLoaded = useStore(iframeLoaded);
    const isManageNum = useStore(isManage);
    const siteUUID = useStore(workbenchStore.site_uuid);
    usePreviewLease(siteUUID);
    const buildComplete = useStore(workbenchStore.buildComplete);

    // 后端技术栈或终端内容
    const terminal: ITerminal | undefined = workbenchStore.kiwiTerminal.terminal;

    const [animationScope, animate] = useAnimate();
    const runAnimation = async () => {
      if (chatStarted) {
        return;
      }

      try {
        await Promise.all([
          animate('#examples', { opacity: 0, display: 'none' }, { duration: 0.1 }),
          animate('#intro', { opacity: 0, flex: 1 }, { duration: 0.2, ease: cubicEasingFn }),
        ]);
      } catch (error) {
        // console.error('Error animating:', error);
      }
      chatStore.setKey('started', true);
      chatStore.setKey('openStarted', true);
      setChatStarted(true);
    };
    const resetRunAnimaton = async () => {
      setChatStarted(false);
      setInitialMessages([]);

      try {
        await new Promise((resolve) => setTimeout(resolve, 200));
        await Promise.all([
          animate('#examples', { opacity: 1, display: 'block' }, { duration: 0.1 }),
          animate('#intro', { opacity: 1 }, { duration: 0.2, ease: cubicEasingFn }),
        ]);
      } catch (error) {
        // console.error('Error animating:', error);
      }
    };

    const { messages, isLoading, input, handleInputChange, setInput, stop, append, resetMessages } = useChat({
      // url: '/chat',
      siteUUID: siteUUID,
      onError: (error: any) => {
        logger.error('Request failed\n\n', error);
        // toast.error(
        //   'There was an error processing your request: ' + (error.message ? error.message : 'No details were returned'),
        // );
      },
      onResponse: (response: Response) => {
        // console.info('chat onResponse', response);
        logger.debug('response streaming');
      },
      onFinish: async (message: any) => {
        // console.info('chat onFinish', message);
        logger.debug('Finished streaming');
      },
      initialMessages,
      resetRunAnimaton,
      initialInput: initialMessages.length > 0 ? '' : localStorage.getItem(PROMPT_COOKIE_KEY) || '',
    });

    // 意图识别增强
    const { enhancingPrompt, promptEnhanced, enhancePrompt, resetEnhancer } = usePromptEnhancer();
    const { parsedMessages, parseMessages } = useMessageParser();

    const TEXTAREA_MAX_HEIGHT = chatStarted ? 400 : 200;

    useEffect(() => {
      chatStore.setKey('started', initialMessages.length > 0);

      let time = auth.window === 'app' ? 2600 : 1800;

      setTimeout(() => {
        scrollToBottom();
      }, time);
    }, []);

    // 监听侧边栏「新建对话」发出的重置事件：
    // 路由不变时页面不会重新挂载，必须主动清空对话内容与界面状态
    useEffect(() => {
      const onReset = () => {
        resetMessages([]);
        setInput('');
        setChatStarted(false);
        chatStore.setKey('started', false);
        chatStore.setKey('openStarted', false);
        setInitialMessages?.([]);
      };
      window.addEventListener(NEW_CHAT_EVENT, onReset);
      return () => window.removeEventListener(NEW_CHAT_EVENT, onReset);
    }, [resetMessages]);

    useEffect(() => {
      parseMessages(messages, isLoading);
    }, [messages, isLoading, parseMessages]);

    useEffect(() => {
      if (!messages.length) return;
      const project = workbenchStore.siteUUID;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let actionUnsubscribers: Array<() => void> = [];
      const save = (saveFiles = false) => {
        clearTimeout(timer);
        if (workbenchStore.siteUUID !== project) return;
        const snapshot = snapshotConversation(messages, workbenchStore.artifacts.get(), {
          diagnostics: workbenchStore.errorShellArr.get(), terminal:workbenchStore.kiwiTerminalContent.get(),
        });
        const pending = storeMessageHistory(snapshot, saveFiles);
        void pending.catch(error => toast.error(error.message));
        return pending;
      };
      const schedule = () => { clearTimeout(timer); timer = setTimeout(() => save(false), 100); };
      const bindActions = () => {
        actionUnsubscribers.forEach(unsubscribe => unsubscribe());
        actionUnsubscribers = Object.values(workbenchStore.artifacts.get()).map(artifact => artifact.runner.actions.listen(schedule));
        schedule();
      };
      bindActions();
      const unsubscribeArtifacts = workbenchStore.artifacts.listen(bindActions);
      const unsubscribeErrors = workbenchStore.errorShellArr.listen(schedule);
      const unsubscribeTerminal = workbenchStore.kiwiTerminalContent.listen(schedule);
      const flush = () => save(false);
      const flushBeforeClose = async () => { await workbenchStore.saveAllFiles(); await save(false); if (project) await flushProjectSaves(project); };
      (window as any).__lynxFlushHistory = flushBeforeClose;
      window.addEventListener('pagehide', flush);
      // Reopening a conversation must not replay old AI source over restored
      // manual edits. Only a newly completed response may persist AI files.
      save(!isLoading && messages.length > initialMessages.length);
      return () => {
        save(false);
        actionUnsubscribers.forEach(unsubscribe => unsubscribe());
        unsubscribeArtifacts(); unsubscribeErrors(); unsubscribeTerminal();
        window.removeEventListener('pagehide', flush);
        if ((window as any).__lynxFlushHistory === flushBeforeClose) delete (window as any).__lynxFlushHistory;
      };
    }, [messages, isLoading, storeMessageHistory, initialMessages.length]);

    const clearPreviewPopupTimer = useCallback(() => {
      if (previewPopupTimerRef.current) {
        window.clearTimeout(previewPopupTimerRef.current);
        previewPopupTimerRef.current = null;
      }
    }, []);

    const runPreviewPopupCheck = useCallback(async () => {
      if (previewPopupRequestingRef.current) {
        return;
      }

      previewPopupRequestingRef.current = true;
      sessionStorage.setItem(PREVIEW_MEMBER_POPUP_CHECKED_KEY, '1');

      try {
        const res: any = await checkMemberStatusReminder({ type: PREVIEW_MEMBER_POPUP_TYPE });
        const popupType = Number(res?.data?.type ?? 0);

        if (res?.code === 200 && popupType === PREVIEW_MEMBER_POPUP_TYPE) {
          setTipType(PREVIEW_MEMBER_POPUP_TYPE);
          setTipVisible(true);
        }
      } catch (error) {
        sessionStorage.removeItem(PREVIEW_MEMBER_POPUP_CHECKED_KEY);
        console.error('Error checking preview member popup trigger:', error);
      } finally {
        previewPopupRequestingRef.current = false;
      }
    }, []);

    useEffect(() => {
      if (!isPreviewIframeLoaded) {
        clearPreviewPopupTimer();
        return;
      }

      if (sessionStorage.getItem(PREVIEW_MEMBER_POPUP_CHECKED_KEY) === '1') {
        return;
      }

      clearPreviewPopupTimer();
      previewPopupTimerRef.current = window.setTimeout(() => {
        previewPopupTimerRef.current = null;
        void runPreviewPopupCheck();
      }, PREVIEW_MEMBER_POPUP_DELAY);

      return () => {
        clearPreviewPopupTimer();
      };
    }, [isPreviewIframeLoaded, clearPreviewPopupTimer, runPreviewPopupCheck]);

    const HandlerBeforeunload = useCallback((ev: BeforeUnloadEvent) => {
      console.log('HandlerBeforeunload');
      ev.preventDefault();
      ev.returnValue = '';
      return '';
    }, []);

    useEffect(() => {
      if ((isLoading || buildComplete) && auth.window !== 'app') {
        window.addEventListener('beforeunload', HandlerBeforeunload);
      } else {
        window.removeEventListener('beforeunload', HandlerBeforeunload);
      }
      () => {
        window.removeEventListener('beforeunload', HandlerBeforeunload);
      };
    }, [isLoading, buildComplete, HandlerBeforeunload]);

    const scrollTextArea = () => {
      const textarea = textareaRef.current;
      if (textarea) {
        textarea.scrollTop = textarea.scrollHeight;
      }
    };

    const abort = () => {
      stop();
      chatStore.setKey('aborted', true);
      workbenchStore.abortAllActions();
    };

    useEffect(() => {
      const textarea = textareaRef.current;

      if (textarea) {
        textarea.style.height = 'auto';
        const scrollHeight = textarea.scrollHeight;
        textarea.style.height = `${Math.min(scrollHeight, TEXTAREA_MAX_HEIGHT)}px`;
        textarea.style.overflowY = scrollHeight > TEXTAREA_MAX_HEIGHT ? 'auto' : 'hidden';
      }

      if (input && !auth.token) {
        localStorage.setItem('append_start', Math.random().toString());
      }
    }, [input, textareaRef]);
    const onTextareaChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      handleInputChange(event);
    };

    const scrollToBottom = () => {
      const element = document.getElementById('chatMessageContainer');
      if (element) {
        element.scrollTo({
          top: 99999999,
          behavior: 'smooth',
        });
      }
    };

    const sendMessage = async (_event: React.UIEvent, messageInput?: string, isCreate?: boolean, imgs?: any) => {
      const imgsData = referenceImages(imgs || imageDataList || []);
      const _input = messageInput || input || (imgsData.length ? t('chat.generateFromReference') : '');
      if (_input.length === 0 || isLoading || workbenchStore.fixProblems.get()) {
        return;
      }


      if (workbenchStore.buildComplete.get() && chatStarted) {
        toast.error(t('chat.buildError'), toastConfigNone);
        return;
      }

      if (member === CODE_PLAN_FREE) {
        isApplet.set(false);
      }

      // Clear the shared draft before any await or route change can mount another chat.
      debouncedCachePrompt.cancel();
      localStorage.removeItem(PROMPT_COOKIE_KEY);
      setInput('');

      // 获取网站UUID（本地生成，无需后端）
      const isNewProject = (!siteUUID && !workbenchStore.siteUUID) || Boolean(isCreate);

      if (isNewProject) {
        createExecuteScript('', '', true);
        // 清空带补的命令
        workbenchStore.backendPendingRun.set([]);
        localStorage.removeItem('backendPendingRun');
        workbenchStore.setIsCreated(true);
        workbenchStore.setSiteUUID(crypto.randomUUID());
      } else {
        if (workbenchStore.chatRefererStatus) {
          workbenchStore.setIsCreated(true);
        } else {
          workbenchStore.setIsCreated(false);
        }
      }

      await workbenchStore.saveAllFiles();

      if (isNewProject) {
        // 进入新项目：上一个项目的文件 / 编辑器 / 预览不能残留，同时打开工作台
        workbenchStore.enterNewProject();
      }

      const fileModifications = workbenchStore.getFileModifcations();
      chatStore.setKey('aborted', false);
      setChatStarted(true);
      runAnimation();

      let promptData = {
        role: 'user',
        message_type: 'content',
        content: [
          {
            type: 'text',
            text: _input,
          },
          ...imgsData.map((imageData: any) => ({
            type: 'image',
            image: imageData,
          })),
        ],
      };

      append(promptData);
      if (fileModifications !== undefined) {
        workbenchStore.resetAllFileModifications();
      }

      debouncedCachePrompt.cancel();
      localStorage.removeItem(PROMPT_COOKIE_KEY);
      setInput('');
      // Add file cleanup here
      setUploadedFiles([]);
      setImageDataList([]);
      resetEnhancer();
      textareaRef.current?.blur();
      workbenchStore.setChatReferer(false);
      // 是后端技术栈时，需要定时心跳 清空控制台内容
      if (isManageNum > 1) {
        terminal?.reset();
        workbenchStore.updateTerminalContent('');
      }
      if (chatStarted) {
        setTimeout(() => {
          scrollToBottom();
        }, 200);
      }
    };

    const append_start = localStorage.getItem('append_start');
    useEffect(() => {
      if (append_start && auth && auth?.token) {
        if (!keeponce.current) {
          const append_db = localStorage.getItem('append_db');
          const append_applet = localStorage.getItem('append_applet');

          if (locales) {
            isManage.set(0);
          } else {
            if ([CODE_PLAN_FREE].includes(member)) {
              // 没权限
              isManage.set(0);
              isApplet.set(false);
            } else {
              // isManage.set(append_db ? 1 : 0);
              isApplet.set(append_applet ? true : false);
            }
          }
          keeponce.current = true;

          (async () => {
            await new Promise((resolve) => setTimeout(resolve, 200));
            localStorage.removeItem('append_start');
            localStorage.removeItem('append_db');
            localStorage.removeItem('append_applet');
            // sendMessage('' as any);
          })();
        }
      }
    }, [append_start, auth]);

    // 检查支付状态
    const checkPayOrderStatusFunc = async (orderNo: string) => {
      const res: any = await checkPayOrderLocalesStatus({ orderNo: orderNo });
      if (res.code === 200) {
        if (res.data.orderStatus === 'SUCCESS') {
          toast.success(t('pay.paySuccess'), toastConfigNone);
        } else if (res.data.orderStatus === 'FAIL') {
          toast.error(t('pay.payFailed'), toastConfigNone);
        }
      }
    };

    const postMessageDataParser = (event: any) => {
      // console.log('revices =', event.origin, '; event.data =', event.data);

      const preview = document.getElementById('previewIframe') as HTMLIFrameElement | null;
      let trustedPreview = false;
      try {
        trustedPreview = Boolean(preview && event.source === preview.contentWindow &&
          event.origin === new URL(preview.src).origin);
        const domain = setCookitDomain()?.domain ?? '';
        const host = new URL(event.origin).hostname;
        const sameDomain = Boolean(domain && (host === domain.replace(/^\./, '') || host.endsWith(domain.startsWith('.') ? domain : `.${domain}`)));
        if (!trustedPreview && !sameDomain && event.origin !== window.origin) return;
      } catch { return; }

      const { type, error, payload = {}, offset = {}, data = {} } = event.data || {};
      if (['iframe_runtime_error', 'iframe_runtime_console_error'].includes(type) && !trustedPreview) return;

      /** ---------- handlers 映射表 ---------- */
      const handlers: Record<string, (params: any) => void> = {
        // 小程序授权成功
        AUTH_SUCCESS_APPLET_FORMAL: () => {
          setAppletCallback(true);
        },
        /** iframe 错误 */
        iframe_runtime_error: ({ error }) => {
          workbenchStore.recordPreviewError(error);
        },
        /** iframe console 错误 */
        iframe_runtime_console_error: ({ error }) => {
          workbenchStore.recordPreviewError(error);
        },

        // 预览页打开事件
        WATERMARK_SHOW: () => {
          // @ts-ignore
          window?.tracker?.trackAction('pageview', {
            id: 'footer_guide_show',
            text: '预览页角标显示',
            url: location.href,
          });
        },
        WATERMARK_CLOSED: () => {
          // @ts-ignore
          window?.tracker?.trackAction('pageview', {
            id: 'footer_guide_cloded',
            text: '预览页角标关闭',
            url: location.href,
          });
        },
        WATERMARK_OPEN_MEMBERSHIP: async () => {
          // @ts-ignore
          window?.tracker?.trackAction('pageview', {
            id: 'footer_guide_level_up',
            text: '预览页角标点击会员',
            url: location.href,
          });
          try {
            if (locales) {
            } else {
              setRechargeTypeString('memberPro');
            }
            setRechargeVisible(true);
            setRechargeTabValue('PLAN');
          } catch (error) {
            setRechargeVisible(true);
            setRechargeTabValue('PLAN');
          }
        },

        /** 选中元素 */
        SELECTED_ELEMENT: ({ payload, offset }) => {
          const uniqueId = payload.attributes?.['data-plugin-component-unique-id'];
          if (!uniqueId) return;

          // 缓存选择的注入元素位置
          injectElementPosition.set(offset);

          let injectAttrsOld: any = oldEditorElements.get() || {}; // 旧的数据
          let currentElementInject: any = newEditorElements.get() || {}; // 新数据

          if (!injectAttrsOld[uniqueId]) {
            injectAttrsOld = {
              ...injectAttrsOld,
              [uniqueId]: { ...payload, isEdit: payload.isEdit ?? false },
            };
          }
          // 必须不是map才能修改
          const isMap = payload.attributes['data-plugin-element-map'] ?? false;
          const isEdit = payload.isEdit ?? false;

          if (!isMap && (!currentElementInject[uniqueId] || payload.isEdit)) {
            currentElementInject = {
              ...currentElementInject,
              [uniqueId]: {
                ...(currentElementInject[uniqueId] ? currentElementInject[uniqueId] : {}),
                ...getCurrmentAttrs(payload),
                isEdit,
              },
            };
          }

          isViewEditor.set(true);
          oldEditorElements.set(injectAttrsOld);
          currentEditorElementId.set(uniqueId);
          newEditorElements.set(currentElementInject);
        },

        /** prompt 消息 */
        send_prompt_message: ({ data }) => {
          const { prompt = '', create = false, window: winFlag = '', userImages = [], mathID = '' } = data;
          if (!prompt) return;
          const promptVlaue = decodeURIComponent(prompt);

          if (create) workbenchStore.setSiteUUID('');
          if (auth.window === 'app' || winFlag === 'app') {
            chatStore.setKey('showChat', true);
            workbenchStore.showWorkbench.set(false);
          }

          if ((auth.window === 'app' && winFlag === 'app') || (!auth.window && mathIDSearch === mathID)) {
            if (!auth.window && mathIDSearch === mathID) {
              if (location.search) {
                const cleanUrl = `${location.pathname}${location.hash || ''}`;
                window.history.replaceState({}, '', cleanUrl);
              }
              // 清空记录设置
              updateAutoFixProblemNums(0);
              localStorage.removeItem('autoFix');
              workbenchStore.setSiteUUID(mathID);
              workbenchStore.setChatReferer(true);
              setTimeout(() => {
                sendMessage('' as any, promptVlaue, false);
              }, 50);
            } else {
              if (create) {
                navigate('/chat/', { replace: true });
              }
              setChatStarted(true);
              setTimeout(() => {
                sendMessage('' as any, promptVlaue, create, userImages);
              }, 50);
            }
          } else {
            setTimeout(() => {
              sendMessage('' as any, promptVlaue, create, userImages);
            }, 50);
          }
        },

        /** 图片消息 */
        send_prompt_base64: ({ data }) => {
          const { window: winFlag = '', userImages = '' } = data;
          if (!userImages) return;

          if (auth.window === 'app' || winFlag === 'app') {
            chatStore.setKey('showChat', true);
            workbenchStore.showWorkbench.set(false);
          }
          if (userImages && userImages.length > 0) {
            setImageDataList((previous) => referenceImages([...previous, userImages]));
          }
        },

        // 接收提示词优化的方法
        send_promp_enhancer: ({ data }) => {
          const { prompt = '', window: winFlag = '' } = data;
          if (!prompt) return;

          if (auth.window === 'app' || winFlag === 'app') {
            enhancePrompt(prompt, (value) => {});
          }
        },

        /** 登录成功 */
        auth_success: ({ data }) => {
          // const { token, refreshToken } = data;
          const token = Cookies.get('Authorization') || null;
          const refreshToken = Cookies.get('Refresh-Token') || null;
          if (token && refreshToken) {
            Cookies.set('auth.token', JSON.stringify(token), { expires: 7, ...setCookitDomain() });
            Cookies.set('auth.refreshToken', JSON.stringify(refreshToken), { expires: 7, ...setCookitDomain() });

            updateSignStatus(false);
            setTimeout(() => {
              setToken(token);
              setRefreshToken(refreshToken);

              Cookies.remove('Authorization');
              Cookies.remove('Refresh-Token');
            }, 500);
          }
        },

        // iframe 加载成功
        IFRAME_LOAD_SUCCESS: () => {
          iframeLoaded.set(true);

          try {
            const iframe: Element | null = document.querySelector('iframe#previewIframe');
            if (!iframe) return;
            let iframeURL = iframe?.src || workbenchStore.previews.get();
            const eventOrigin = new URL(iframeURL).origin;
            iframe?.contentWindow?.postMessage(
              { type: 'IFRAME_READY', data: { eventOrigin: window.origin } },
              eventOrigin,
            );
          } catch (error) {
            console.error('Error loading iframe:', error);
          }
        },

        /** paypal 成功 */
        paypal_success: ({ data }) => {
          const { orderNo, spNo } = data;
          if (orderNo || spNo) {
            setGeneratorType(null);
            updateTaskInformations(null);
            setTaskViaible(false);
            setRechargeVisible(false);
            // navigate(location.pathname, { replace: true });
          }
        },
      };

      /** ---------- 调度 ---------- */
      const handler = handlers[type];
      if (handler) {
        handler({ type, error, payload, offset, data });
      }
    };

    useEffect(() => {
      window.addEventListener('message', postMessageDataParser);
      return () => {
        clearPreviewPopupTimer();
        window.removeEventListener('message', postMessageDataParser);
      };
    }, [clearPreviewPopupTimer]);

    /**
     * Debounced function to cache the prompt in cookies.
     * Caches the trimmed value of the textarea input after a delay to optimize performance.
     */
    const debouncedCachePrompt = useCallback(
      debounce((value: string) => {
        const trimmedValue = value.trim();
        if (trimmedValue) localStorage.setItem(PROMPT_COOKIE_KEY, trimmedValue);
        else localStorage.removeItem(PROMPT_COOKIE_KEY);
      }, 1000),
      [],
    );

    const [messageRef, scrollRef] = useSnapScroll();

    const handlerExample = (item: any) => {
      if (input.trim() && input !== item.label && !window.confirm(t('example.replaceConfirm'))) return;
      setInput(item.label);
      localStorage.setItem(PROMPT_COOKIE_KEY, item.label);
      if (!auth || !auth.token) {
        localStorage.setItem('append_start', Math.random().toString());
      }
    };

    return (
      <BaseChat
        ref={animationScope}
        textareaRef={textareaRef}
        input={input}
        showChat={showChat}
        chatStarted={chatStarted || Boolean(mathIDSearch)}
        isStreaming={isLoading}
        enhancingPrompt={enhancingPrompt}
        promptEnhanced={promptEnhanced}
        sendMessage={sendMessage}
        messageRef={messageRef}
        scrollRef={scrollRef}
        handleInputChange={(e) => {
          onTextareaChange(e);
          debouncedCachePrompt(e.target.value);
        }}
        handleStop={() => { abort(); void workbenchStore.kiwiTerminal.stopProject().catch(console.error); }}
        description={description}
        importChat={importChat}
        exportChat={exportChat}
        messages={messages.map((message, i) => {
          if (message.role === 'user') {
            return message;
          }

          return {
            ...message,
            content: parsedMessages[i] || '',
          };
        })}
        enhancePrompt={() => {
          enhancePrompt(input, (input) => {
            setInput(input);
            scrollTextArea();
          }, imageDataList);
        }}
        handlerExample={handlerExample}
        uploadedFiles={uploadedFiles}
        setUploadedFiles={setUploadedFiles}
        imageDataList={imageDataList}
        setImageDataList={setImageDataList}
        append={append}
      />
    );
  },
);
