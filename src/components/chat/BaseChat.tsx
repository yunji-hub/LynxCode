/*
 * @ts-nocheck
 * Preventing TS checks with files presented in the video for a better presentation.
 */
type Message = any;
import { useStore } from '@nanostores/react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import React, { type RefCallback, useEffect, useState, useRef, useImperativeHandle, useMemo } from 'react';
import { IconButton } from '~/components/ui/IconButton';
import { Workbench } from '~/components/workbench/Workbench.client';
import { classNames } from '~/utils/classNames';
import { Messages } from './Messages.client';
import { SendButton } from './SendButton.client';

import * as RadixTooltip from '@radix-ui/react-tooltip';
// import { Tooltip } from 'antd';
import { toast } from 'react-toastify';
import { toastConfigNone } from '~/utils/toast.config';
import { debounce } from '~/utils/debounce';
import { workbenchStore } from '~/lib/stores/workbench';
import useViewport from '~/lib/hooks';

import styles from './BaseChat.module.scss';

import FilePreview from './FilePreview';
import type { IProviderSetting, ProviderInfo } from '~/types/model';

import { useTranslation } from 'react-i18next';
import {
  authStore,
  updateSignStatus,
  setGeneratorType,
  setTaskViaible,
  updateTaskInformations,
  updateStepVideoVisible,
  updateCaseVisible,
  setRechargeTabValue,
  setRechargeVisible,
  setMemberShipVisible,
  setMemberShipType,
  setBackupVisible,
} from '~/lib/stores/auth';
import { chatStore } from '~/lib/stores/chat';
import { themeStore } from '~/lib/stores/theme';
import {
  isManage,
  isApplet,
  generatorCLIType,
  description as descriptionStore,
  projectVisibility as projectVisibilityStore,
  isLastChatNormal,
  isTechStack,
  isDatabase,
  isCache,
  isAtomLLMOpened,
  isAtomLLM,
} from '~/lib/persistence';
import { isInjectElement, newEditorElements } from '~/lib/stores/inject';
import { callbackInFlutterComponent, callFlutterNoticeHandler } from '~/utils/appRun';
import dayjs from 'dayjs';

import ReactSvg from '/images/react.svg';
import VueSvg from '/images/vue.svg';
import HTMLSvg from '/images/html.svg';
import ExampleListWindow from './ExampleList';
import {
  CODE_PLAN_ADVANCE,
  CODE_PLAN_ENTERPRISE,
  CODE_PLAN_FREE,
  CODE_PLAN_PERMIUM,
  CODE_PLAN_PRO,
} from '~/utils/recharge';
import { SpeechRecognitionButton } from './SpeechRecognition';
import usePermissions from '~/lib/hooks/usePermissions';
import il8n from '~/locales/il8n';
import SpeakScrollCllient from './SpeakScroll.Cllient';

const TEXTAREA_MIN_HEIGHT = 106;
const TEXTAREA_MIN_HEIGHT_CHAT = 76;

interface BaseChatProps {
  textareaRef?: React.RefObject<HTMLTextAreaElement> | undefined;
  messageRef?: RefCallback<HTMLDivElement> | undefined;
  scrollRef?: RefCallback<HTMLDivElement> | undefined;
  showChat?: boolean;
  chatStarted?: boolean;
  isStreaming?: boolean;
  messages?: Message[];
  description?: string;
  enhancingPrompt?: boolean;
  promptEnhanced?: boolean;
  input?: string;
  model?: string;
  setModel?: (model: string) => void;
  provider?: ProviderInfo;
  setProvider?: (provider: ProviderInfo) => void;
  providerList?: ProviderInfo[];
  handleStop?: () => void;
  sendMessage?: (event: React.UIEvent, messageInput?: string) => void;
  handleInputChange?: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
  handlerExample?: (data: any) => void;
  enhancePrompt?: () => void;
  importChat?: (description: string, messages: Message[]) => Promise<void>;
  exportChat?: () => void;
  uploadedFiles?: File[];
  setUploadedFiles?: (files: File[]) => void;
  imageDataList?: string[];
  setImageDataList?: (dataList: string[]) => void;
  append?: (data: any) => void;
}

export const BaseChat = React.forwardRef<HTMLDivElement, BaseChatProps>(
  (
    {
      textareaRef,
      messageRef,
      scrollRef,
      showChat = true,
      chatStarted = false,
      isStreaming = false,
      model,
      setModel,
      provider,
      setProvider,
      providerList,
      input = '',
      enhancingPrompt,
      handleInputChange,
      handlerExample,
      promptEnhanced,
      enhancePrompt,
      sendMessage,
      handleStop,
      importChat,
      exportChat,
      uploadedFiles = [],
      setUploadedFiles,
      imageDataList = [],
      setImageDataList,
      messages,
      append,
    },
    ref,
  ) => {
    const { t } = useTranslation();
    const locales = import.meta.env.VITE_BASE_LOCALES;
    const TEXTAREA_MAX_HEIGHT = chatStarted ? 260 : 200;

    const oldBuildError = useRef<Boolean>(false);
    const scrollDistanceRef = useRef<Boolean>(false);
    const scrollEleRef: any = useRef<HTMLTextAreaElement>(null);
    const chatEleRef: any = useRef<HTMLTextAreaElement>(null);
    const textareaEleRef: any = useRef<HTMLTextAreaElement>(null);
    const messagesEleRef: any = useRef<HTMLTextAreaElement>(null);
    const interTimerRef = useRef<boolean>(false); // 标记是否用户主动中断自动滚动
    const interTimer: any = useRef<NodeJS.Timeout | null>(null);
    const [arrowStyle, setArrowStyle] = useState({ opacity: 1 });
    const [isComposing, setIsComposing] = useState(false);

    const [appViewCard, setAppViewCard] = useState(false); // app 上的预览
    const [appViewLoading, setAppViewLoading] = useState(false); // 三点 loading
    const appViewCardRef: any = useRef<any>(null); // app 预览的 ref

    const { member, canInject, hasDeepBase } = usePermissions();

    const auth = useStore(authStore);
    const theme = useStore(themeStore);
    const chat = useStore(chatStore);
    const buildComplete = useStore(workbenchStore.buildComplete);
    const showWorkbench = useStore(workbenchStore.showWorkbench);
    const isChatAppended = useStore(workbenchStore.chatAppended);
    const selectedView = useStore(workbenchStore.currentView);
    const siteUUID = useStore(workbenchStore.site_uuid);
    const readonlyAction = useStore(workbenchStore.readonlyAction);
    const previews = useStore(workbenchStore.previews);
    const manageNum = useStore(isManage);
    const isAppleted = useStore(isApplet);
    const isSmallViewport = useViewport(1024);
    const canHideChat = showWorkbench || !showChat;
    const buildError = useStore(workbenchStore.buildError); // 是否build错误
    const errorShellArr = useStore(workbenchStore.errorShellArr); // 终端的错误信息
    const buildCommandType = useStore(workbenchStore.buildCommandType);
    const initialDescription = useStore(descriptionStore)!;
    const projectVisibility = useStore(projectVisibilityStore)!;
    const lastChatNormal = useStore(isLastChatNormal);

    const atomLLM = useStore(isAtomLLM);
    const atomLLMOpened = useStore(isAtomLLMOpened);

    // 可视化编辑开始
    const boolInject = useStore(isInjectElement);
    // 输入框placeholder
    const [placeholder, setPlaceholder] = useState(t('chat.textareaHolder'));

    const [lynxTitle, setLynxTitle] = useState(t('body.container.title'));
    const [lynxDescription, setLynxDescription] = useState(t('body.container.subTitle'));

    const host = window.location.host;

    useEffect(() => {

      let title = t('body.container.title');
      let subDescription = t('body.container.subTitle');
      if (il8n.language === 'zh_CN' && host.startsWith('wangzhan')) {
        title = t('body.containerWeb.title');
        subDescription = t('body.containerWeb.subTitle');
      } else if (il8n.language === 'zh_CN' && host.startsWith('h5')) {
        title = t('body.containerH5.title');
        subDescription = t('body.containerH5.subTitle');
      } else if (il8n.language === 'zh_CN' && host.startsWith('app')) {
        title = t('body.containerApp.title');
        subDescription = t('body.containerApp.subTitle');
      }

      setLynxTitle(title);
      setLynxDescription(subDescription);
    }, [host, il8n.language]);

    useEffect(() => {
      if (chat.started) {
        if (chat.chatStatus === 'start') {
          setPlaceholder(t('chat.textareaHolderStart'));
        } else if (chat.chatStatus === 'chat') {
          setPlaceholder(t('chat.textareaHolderChat'));
        } else {
          setPlaceholder(t('chat.textareaHolder'));
        }
      } else {
        setPlaceholder(t('chat.textareaHolder'));
      }
    }, [chat, il8n.language]);

    const webAppletType = [
      {
        title: t('applet.webSubtitle'),
        lightIcon: 'icon_gen_web_normal_light',
        lightActiveIcon: 'icon_gen_web_active_light',
        darkIcon: 'icon_gen_web_normal_dark',
        darkActiveIcon: 'icon_gen_web_active_dark',
        key: 'web',
      },
      {
        title: t('applet.subTitleBeta'),
        lightIcon: 'icon_gen_applet_normal_light',
        lightActiveIcon: 'icon_gen_applet_active_light',
        darkIcon: 'icon_gen_applet_normal_dark',
        darkActiveIcon: 'icon_gen_applet_active_dark',
        key: 'applet',
      },
    ];

    const handleSendMessage = (event: React.UIEvent, messageInput?: string) => {
      if (sendMessage) {
        // @ts-ignore
        window?.tracker?.trackAction('click', { id: 'product_prompt' });
        sendMessage(event, messageInput);
      }
    };

    const maxSize = 1024 * 1024 * 1;
    // 上传参考图
    const handleFileUpload = () => {
      if (uploadedFiles.length >= 3) {
        return;
      }

      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';

      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];

        if (file) {
          if (!file.type.startsWith('image/')) {
            toast.error(t('chat.fileUploadNotImg'), toastConfigNone);
            return;
          }

          if (file.size > maxSize) {
            toast.error(t('chat.fileUploadTooLarge'), toastConfigNone);
            return;
          }

          const currentTotalSize = uploadedFiles.reduce((total, f) => total + f.size, 0);

          if (currentTotalSize + file.size > maxSize) {
            toast.error(t('chat.fileTotalSizeExceeded'), toastConfigNone);
            return;
          }

          const reader = new FileReader();

          reader.onload = (e) => {
            const base64Image = e.target?.result as string;

            // 创建图片对象获取尺寸
            const img = new Image();
            img.onload = function () {
              const width = img.width;
              const height = img.height;

              if (width > 8000 || height > 8000) {
                toast.error(t('chat.fileUploadTooWH'), toastConfigNone);
                return;
              } else {
                setUploadedFiles?.([...uploadedFiles, file]);
                setImageDataList?.([...imageDataList, base64Image]);
                // @ts-ignore
                window?.tracker?.trackAction('click', { id: 'upload_reference_img_success' });
              }
            };
            img.src = e.target?.result as string;
          };
          reader.readAsDataURL(file);
        }
      };

      input.click();
    };

    const handlePaste = async (e: React.ClipboardEvent) => {
      const items = e.clipboardData?.items;

      if (!items) {
        return;
      }

      for (const item of items) {
        if (item.type.startsWith('image/')) {
          e.preventDefault();

          const file = item.getAsFile();

          if (file) {
            if (file.size > maxSize) {
              continue;
            }

            const currentTotalSize = uploadedFiles.reduce((total, f) => total + f.size, 0);

            if (currentTotalSize + file.size > maxSize) {
              toast.error(t('chat.fileTotalSizeExceeded'), toastConfigNone);
              return;
            }

            const reader = new FileReader();

            reader.onload = (e) => {
              const base64Image = e.target?.result as string;
              setUploadedFiles?.([...uploadedFiles, file]);
              setImageDataList?.([...imageDataList, base64Image]);
              // @ts-ignore
              window?.tracker?.trackAction('click', { id: 'upload_reference_img_copy' });
            };
            reader.readAsDataURL(file);
          }

          break;
        } else {
          // @ts-ignore
          // window?.tracker?.trackAction('click', { id: 'prompt_value_copy' });
        }
      }
    };

    // 生成小程序和普通内容
    const handlerApplet = (item: any) => {
      if (auth && auth.token) {
        if (item.key === 'applet') {
          if (manageNum > 1) {
            toast.error(t('tips.backendFailedOther'));
            return;
          }
          // @ts-ignore
          window?.tracker?.trackAction('click', { id: 'product_generate_applet' });
          if (member === CODE_PLAN_FREE) {
            setMemberShipType('applet');
            setMemberShipVisible(true);
            isApplet.set(false);
            return;
          } else {
            isApplet.set(true);
            if (manageNum > 1) {
              isManage.set(0);
              isTechStack.set(0);
              isDatabase.set(0);
              isCache.set(0);
            }
          }
        } else {
          isApplet.set(false);
        }
      } else {
        if (item.key === 'applet') {
          // @ts-ignore
          window?.tracker?.trackAction('click', { id: 'product_generate_applet' });
          localStorage.setItem('append_applet', Math.random().toString());
          localStorage.setItem('append_start', Math.random().toString());
          isApplet.set(true);
        } else {
          localStorage.removeItem('append_applet');
          isApplet.set(false);
        }
      }
    };

    // 通知webview打开预览窗口
    const appWebviewPreview = () => {
      if (previews) {
        chatStore.setKey('showChat', true);
        workbenchStore.showWorkbench.set(false);
        callFlutterNoticeHandler({ type: 'preview', previewUrl: previews });
      } else {
        toast.error(t('tree.noPreview'), toastConfigNone);
      }
    };

    // 通知webview 复制预览窗口
    const appWebviewCopy = () => {
      if (previews) {
        try {
          // callbackInFlutterComponent({ userInput: '换一种风格', create: false, userImages: [], theme: 'light' });
          callFlutterNoticeHandler({ type: 'copyLink', link: previews });
        } catch (error) {
          toast.error(t('tips.copyFailed', toastConfigNone));
        }
      } else {
        toast.error(t('tree.noPreview'), toastConfigNone);
      }
    };

    // 是否使用上下文

    // 接入大模型
    const handlerAtomeLLM = () => {
      if (atomLLMOpened) return;
      isAtomLLM.set(!atomLLM);
    };

    const scrollToBottom = (ev?: any) => {
      if (!chatStarted) return;

      const el = chatEleRef.current;
      if (!el) return;

      const messagesHeight = messagesEleRef ? messagesEleRef.current.offsetHeight : 0;
      chatEleRef.current.scrollTo({
        top: messagesHeight,
        behavior: 'smooth',
      });
      setArrowStyle((prev: any) => {
        return {
          ...prev,
          opacity: 0,
        };
      });
      interTimerRef.current = false;
      scrollDistanceRef.current = false;
    };

    // 监听滚动到
    const listenWindowWhell = (ev?: any) => {
      const scrollEl = chatEleRef.current;
      const messagesEl = messagesEleRef.current;
      if (!scrollEl || !messagesEl) return;

      const scrollHeight = scrollEl.offsetHeight;
      const scrollTop = scrollEl.scrollTop;
      const messagesHeight = messagesEl.offsetHeight;
      const distanceToBottom = messagesHeight - scrollTop - scrollHeight;

      if (distanceToBottom > 10) {
        interTimerRef.current = true;
        setArrowStyle((prev) => ({ ...prev, opacity: 1 }));
      } else {
        // 滚动到底部（或向下滚），恢复自动滚动
        interTimerRef.current = false;
        setArrowStyle((prev) => ({ ...prev, opacity: 0 }));
      }
    };

    // 监听滚动到
    const listenWindowScroll = (ev?: any) => {
      const scrollEl = chatEleRef.current;
      const messagesEl = messagesEleRef.current;

      if (!scrollEl || !messagesEl) return;

      const scrollHeight = scrollEl.offsetHeight;
      const scrollTop = scrollEl.scrollTop;
      const messagesHeight = messagesEl.offsetHeight;
      const distanceToBottom = messagesHeight - scrollTop - scrollHeight;

      if (distanceToBottom > 10) {
        scrollDistanceRef.current = true;
        setArrowStyle((prev) => ({ ...prev, opacity: 1 }));
      } else {
        scrollDistanceRef.current = false;
        setArrowStyle((prev) => ({ ...prev, opacity: 0 }));
      }
    };
    const debounceWindowScroll = debounce(listenWindowScroll, 100);
    useEffect(() => {
      const chatEl = chatEleRef.current;
      if (!chatStarted || !chatEl) return;

      chatEl.addEventListener('wheel', listenWindowWhell);
      chatEl.addEventListener('scroll', debounceWindowScroll);
      window.addEventListener('resize', debounceWindowScroll);

      return () => {
        chatEl.removeEventListener('wheel', listenWindowWhell);
        chatEl.removeEventListener('scroll', debounceWindowScroll);
        window.removeEventListener('resize', debounceWindowScroll);
        clearInterval(interTimer.current);
      };
    }, [chatStarted, messages]);

    // 自动滚动逻辑
    useEffect(() => {
      if (!isStreaming) {
        clearInterval(interTimer.current);
        return;
      }

      if (!interTimerRef.current) {
        scrollToBottom();
      }
    }, [isStreaming, messages]);

    useEffect(() => {
      if (!chatStarted || !siteUUID) return;
      clearTimeout(appViewCardRef.current);

      const isNormalBuild = buildCommandType === 2 || (buildCommandType === -1 && lastChatNormal);
      const shouldShowCard = !buildComplete && !buildError && isNormalBuild;
      const isAppWindow = auth.window === 'app';

      let doScrollToBottom: any;
      if (
        (scrollDistanceRef.current && oldBuildError.current) ||
        (!oldBuildError.current && !buildError && !isAppWindow)
      ) {
        doScrollToBottom = null;
      } else {
        doScrollToBottom = () => setTimeout(scrollToBottom, 200);
      }

      if (shouldShowCard || buildError) {
        doScrollToBottom = () => setTimeout(scrollToBottom, 200);
        doScrollToBottom?.();
      }

      oldBuildError.current = buildError;

      if (!isAppWindow) return;
      // 如果正在构建，关闭卡片，加载loading状态 -- app上
      if (buildComplete) {
        setAppViewLoading(true);
        setAppViewCard(false);
        return;
      }
      // 控制加载状态
      if (buildCommandType === 1 && !buildComplete) {
        setAppViewLoading(true);
      } else if (!buildComplete && isNormalBuild) {
        setAppViewLoading(false);
      }

      if (shouldShowCard) {
        appViewCardRef.current = setTimeout(() => {
          setAppViewCard(true);
          doScrollToBottom?.();
        }, 800);
      } else {
        doScrollToBottom?.();
      }
    }, [auth, chatStarted, siteUUID, buildComplete, buildError, buildCommandType, lastChatNormal]);

    const isDisabledButton = useMemo(() => {
      return isStreaming || readonlyAction || buildComplete || boolInject;
    }, [isStreaming, readonlyAction, buildComplete, boolInject]);

    const baseChat = (
      <div
        ref={ref}
        className={classNames(styles.BaseChat, 'relative flex h-full w-full overflow-hidden')}
        data-chat-visible={showChat}
      >
        <div
          ref={(node) => {
            scrollRef && scrollRef(node);
            scrollEleRef.current = node;
          }}
          className="flex flex-col lg:flex-row overflow-y-auto w-full h-full"
        >
          <div
            className={classNames(
              styles.Chat,
              'flex flex-col flex-grow box-border mx-auto h-full transition-all duration-300',
              {
                'lg:min-w-[var(--chat-min-width)]': chatStarted,
                'w-full lg:min-w-[var(--chat-min-width-side)]': !chatStarted,
              },
            )}
          >
            {auth.window === 'app' ? null : (
              <>
                {!chatStarted && (
                  <div
                    id="intro"
                    className={classNames('mx-auto text-center px-4 lg:px-0', {
                      'mt-[20vh] ': locales,
                      'mt-[16vh] ': !locales,
                      'mt-[8vh] ': (window as any)?.isMobile,
                    })}
                  >
                    <h1 className="text-2xl lg:text-6xl font-bold text-kiwi-elements-textPrimary mb-4 animate-fade-in">
                      {lynxTitle}
                    </h1>
                    {il8n.language === 'zh_CN' && <p
                      className={classNames(
                        'text-md lg:text-xl text-kiwi-elements-textSecondary animate-fade-in animation-delay-200',
                        locales ? 'mb-[24px]' : 'mb-[10px]',
                      )}
                    >
                      {lynxDescription}
                    </p>}

                    {/* 小程序和web区分设置 */}
                    {(!auth?.token || (auth && auth?.userinfo)) && !locales && (
                      <div className="flex justify-center py-[18px]">
                        <div className="rounded-[10px] bg-[#F4F5F7] dark:bg-[#1A1A1B] p-[3px] flex items-center justify-center">
                          {webAppletType.map((item: any) => (
                            <div
                              className={classNames(
                                'flex justify-center items-center gap-[10px] h-[42px] cursor-pointer px-[24px] transition-colors rounded-[8px] overflow-hidden min-w-[160px] box-border',
                                {
                                  'bg-[#fff] dark:bg-[#2B2E32] text-[#000] dark:text-[#fff]':
                                    (isAppleted && item.key === 'applet') || (!isAppleted && item.key === 'web'),
                                  'bg-transparent text-[#787C81] dark:text-[#84878D]':
                                    (!isAppleted && item.key === 'applet') || (isAppleted && item.key === 'web'),
                                },
                              )}
                              key={item.key}
                              onClick={() => handlerApplet(item)}
                            >
                              {item.key === 'web' && (
                                <img
                                  src={`/images/applet/${theme === 'light' ? (!isAppleted ? item.lightActiveIcon : item.lightIcon) : !isAppleted ? item.darkActiveIcon : item.darkIcon}.png`}
                                  className="w-[20px] h-[20px]"
                                  alt={item.title}
                                />
                              )}
                              {item.key === 'applet' && (
                                <img
                                  src={`/images/applet/${theme === 'light' ? (isAppleted ? item.lightActiveIcon : item.lightIcon) : isAppleted ? item.darkActiveIcon : item.darkIcon}.png`}
                                  className="w-[20px] h-[20px]"
                                  alt={item.title}
                                />
                              )}
                              <div className="min-w-0 font-medium text-[15px] whitespace-nowrap">{item.title}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
            <div
              className={classNames('max-w-chat w-full transition-all duration-300 relative z-100', {
                'mx-auto h-screen overflow-hidden flex flex-col lg:min-w-[var(--chat-min-width)]': chatStarted,
                'mx-auto lg:min-w-[var(--chat-min-width-side)]': !chatStarted,
                'mx-auto': auth.window === 'app' && Boolean(siteUUID),
                'mt-[2vh]': locales && !siteUUID,
              })}
            >
              {chatStarted && (
                <div
                  className={classNames('flex-1 w-full max-h-full relative overflow-hidden', {
                    'py-0': auth.window === 'app',
                    'py-6': auth.window !== 'app',
                  })}
                >
                  <div
                    className={classNames(styles.MessageChatContainer, 'h-full', {
                      'max-w-screen py-4': auth.window === 'app',
                    })}
                    ref={chatEleRef}
                    id="chatMessageContainer"
                  >
                    <Messages
                      ref={(node) => {
                        messageRef && messageRef(node);
                        messagesEleRef.current = node;
                      }}
                      className={classNames('flex flex-col w-full px-4 max-w-chat mx-auto z-1 box-border')}
                      messages={messages}
                      isStreaming={isStreaming}
                      append={append}
                    />

                    {/* webview 预览使用 */}
                    {auth.window === 'app' && siteUUID && !isStreaming && (
                      <>
                        {appViewCard && (
                          <div
                            className={classNames('w-full px-4 mt-4 border-box mx-auto z-1 max-w-chat overflow-hidden')}
                          >
                            <div className="p-3 sm:p-6 border-box flex flex-col bg-kiwi-elements-messages-background rounded-[calc(0.75rem-1px)]">
                              <div className="mb-4 text-base text-kiwi-elements-textPrimary">
                                {t('tree.previewText')}
                              </div>
                              <div className="border border-kiwi-elements-borderColor rounded-[calc(0.75rem-1px)] bg-kiwi-elements-background-depth-1">
                                <div className="border-box p-4 flex justify-around items-center gap-3">
                                  <div className="w-12 h-12 rounded-xl bg-kiwi-elements-lynx-backgroundPrimary flex justify-center items-center shrink-0">
                                    <div className="i-ph:globe-simple text-white w-8 h-8"></div>
                                  </div>
                                  <div className="flex-1 truncate">
                                    <div className="flex items-center gap-2">
                                      <div className="flex-1 truncate font-bold text-kiwi-elements-textPrimary">
                                        {initialDescription}
                                      </div>
                                      <div
                                        className={classNames(
                                          'px-3 py-1 rounded-xl cursor-pointer text-sm flex justify-center items-center',
                                          {
                                            'text-kiwi-elements-generator-text bg-kiwi-elements-generator-bg':
                                              projectVisibility === 1,
                                            'bg-kiwi-elements-button-danger-background text-kiwi-elements-button-danger-text':
                                              projectVisibility === 2,
                                          },
                                        )}
                                      >
                                        {projectVisibility === 1 ? t('chat.public') : t('chat.private')}
                                      </div>
                                    </div>
                                    <div className="text-sm text-kiwi-elements-pay-textB truncate my-1.5">
                                      {previews}
                                    </div>
                                  </div>
                                </div>
                                <div className="h-[1px] w-full bg-kiwi-elements-borderColor"></div>
                                <div className="border-box p-4 flex justify-around items-center gap-3">
                                  <div
                                    className="px-4 py-1.5 w-full border-box text-center rounded-lg font-medium text-kiwi-elements-lynx-textDefault bg-kiwi-elements-lynx-backgroundDefault hover:bg-kiwi-elements-lynx-backgroundDefaultActive transition-all cursor-pointer"
                                    onClick={appWebviewCopy}
                                  >
                                    {t('tree.copyLink')}
                                  </div>
                                  <div
                                    className="px-4 py-1.5 w-full border-box text-center rounded-lg bg-kiwi-elements-lynx-backgroundPrimary text-kiwi-elements-button-solid-text font-medium hover:bg-kiwi-elements-lynx-backgroundPrimaryActive transition-colors transition-all cursor-pointer"
                                    onClick={appWebviewPreview}
                                  >
                                    {t('tree.visitLink')}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* 滚动到底部的按钮 */}
                  {!isSmallViewport && (
                    <div className={classNames('absolute h-8 left-[50%] ml-[-16px] bottom-1 z-10')} style={arrowStyle}>
                      <button
                        className={classNames(
                          'flex items-center justify-center size-8 rounded-full shadow shadow-kiwi-elements-messages-scroller-shadow bg-kiwi-elements-messages-scroller-background text-kiwi-elements-messages-scroller-icon',
                        )}
                        onClick={() => {
                          scrollToBottom();
                        }}
                      >
                        <span className={classNames('i-ph:arrow-down size-4.5')}></span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {(isStreaming || appViewLoading) && (
                <div className="text-center w-full text-kiwi-elements-textSecondary i-svg-spinners:3-dots-fade text-4xl"></div>
              )}

              {auth.window === 'app' || workbenchStore.chatRefererStatus ? null : (
                <>
                  <SpeakScrollCllient />
                  <div
                    className={classNames(
                      'shrink-0 pt-4 px-2 sm:px-4 box-border bg-kiwi-elements-background-depth-1 z-prompt w-full mx-auto',
                      {
                        '': chatStarted,
                        'max-w-chat': auth.window === 'app' || localStorage.getItem('auth.window') === '"app"',
                      },
                    )}
                    ref={textareaEleRef}
                  >
                    <div
                      className={classNames('rounded-[16px] border-[2px] relative', {
                        [styles.textareaGradient]: theme === 'light',
                        [styles.textareaGradientBlack]: theme === 'dark',
                      })}
                    >
                      <FilePreview
                        files={uploadedFiles}
                        imageDataList={imageDataList}
                        onRemove={(index) => {
                          setUploadedFiles?.(uploadedFiles.filter((_, i) => i !== index));
                          setImageDataList?.(imageDataList.filter((_, i) => i !== index));
                        }}
                      />

                      <div className={classNames('relative')}>
                        <div className={classNames('relative pl-4 pt-4 box-border')}>
                          <textarea
                            ref={textareaRef}
                            className={classNames(
                              'w-full pr-16 focus:outline-none outline-none resize-none text-kiwi-elements-textPrimary placeholder-kiwi-elements-textTertiary bg-transparent text-lg rounded-lg',
                              'transition-all duration-200',
                              'hover:border-kiwi-elements-focus',
                              'active:outline-none',
                              { 'cursor-not-allowed': chatStarted && buildComplete },
                            )}
                            onDragEnter={(e) => {
                              e.preventDefault();
                              e.currentTarget.style.border = '2px solid #1488fc';
                            }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.currentTarget.style.border = '2px solid #1488fc';
                            }}
                            onDragLeave={(e) => {
                              e.preventDefault();
                              e.currentTarget.style.border = '1px solid var(--kiwi-elements-borderColor)';
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              e.currentTarget.style.border = '1px solid var(--kiwi-elements-borderColor)';

                              const files = Array.from(e.dataTransfer.files);
                              files.forEach((file) => {
                                if (file.type.startsWith('image/')) {
                                  if (file.size > maxSize) {
                                    toast.error(t('chat.fileUploadTooLarge'), toastConfigNone);
                                    return;
                                  }

                                  const currentTotalSize = uploadedFiles.reduce((total, f) => total + f.size, 0);

                                  if (currentTotalSize + file.size > maxSize) {
                                    toast.error(t('chat.fileTotalSizeExceeded'), toastConfigNone);
                                    return;
                                  }

                                  const reader = new FileReader();

                                  reader.onload = (e) => {
                                    const base64Image = e.target?.result as string;
                                    setUploadedFiles?.([...uploadedFiles, file]);
                                    setImageDataList?.([...imageDataList, base64Image]);
                                    // @ts-ignore
                                    window?.tracker?.trackAction('click', { id: 'upload_reference_img_drop' });
                                  };
                                  reader.readAsDataURL(file);
                                }
                              });
                            }}
                            onCompositionStart={() => setIsComposing(true)}
                            onCompositionEnd={() => setIsComposing(false)}
                            onKeyDown={(event) => {
                              if (isComposing) return; // 正在输入中文，不做任何处理
                              if (event.key === 'Enter') {
                                if (event.shiftKey) {
                                  return;
                                }

                                event.preventDefault();

                                if (enhancingPrompt) return;

                                if (isStreaming) {
                                  handleStop?.();
                                  return;
                                }

                                if (input.length === 0) {
                                  toast.error(placeholder, toastConfigNone);
                                  return;
                                }

                                handleSendMessage?.(event);
                              }
                            }}
                            value={input}
                            onChange={(event) => {
                              handleInputChange?.(event);
                            }}
                            onPaste={handlePaste}
                            style={{
                              minHeight: !chatStarted ? TEXTAREA_MIN_HEIGHT : TEXTAREA_MIN_HEIGHT_CHAT,
                              maxHeight: TEXTAREA_MAX_HEIGHT,
                              overflowY: 'auto',
                            }}
                            placeholder={placeholder}
                            translate="no"
                            disabled={(chatStarted && buildComplete) || boolInject}
                          />
                          {!isStreaming && (
                            <SendButton
                              show={(input.length > 0 || isStreaming) && !enhancingPrompt}
                              isStreaming={isStreaming}
                              disabled={(siteUUID && boolInject) as boolean}
                              onClick={(event) => {
                                if (enhancingPrompt) return;
                                if (isStreaming) {
                                  handleStop?.();
                                  return;
                                }

                                if (input.length > 0) {
                                  handleSendMessage?.(event);
                                }
                              }}
                            />
                          )}

                          <div className="flex justify-between items-center text-sm p-2 pl-0">
                            <div className="flex gap-1 sm:gap-2 items-center">
                              {/* 文件上传 */}
                              <IconButton
                                title={t('tooptip.uploadFile')}
                                onClick={() => handleFileUpload()}
                                className="transition-all border border-kiwi-elements-lynx-modalBorder"
                                position="bottom"
                                disabled={isStreaming || boolInject}
                                id="upload_reference_img"
                              >
                                <div className=" p-[2px]">
                                  <div className="i-ph:paperclip text-xl"></div>
                                </div>
                              </IconButton>
                              {/* 提示语增强   */}
                              <IconButton
                                title={t('tooptip.enhancePrompt')}
                                disabled={input.length === 0 || enhancingPrompt || boolInject}
                                position="bottom"
                                className={classNames(
                                  'transition-all border border-kiwi-elements-lynx-modalBorder',
                                  enhancingPrompt ? 'opacity-100' : '',
                                  promptEnhanced ? 'text-kiwi-elements-item-contentAccent' : '',
                                  promptEnhanced ? 'pr-1.5' : '',
                                  promptEnhanced ? 'enabled:hover:bg-kiwi-elements-item-backgroundAccent' : '',
                                )}
                                onClick={() => enhancePrompt?.()}
                                id="enhance_prompt"
                              >
                                <div className="flex items-center p-[2px]">
                                  {enhancingPrompt ? (
                                    <>
                                      <div className="i-svg-spinners:90-ring-with-bg text-kiwi-elements-loader-progress text-xl animate-spin"></div>
                                      <div className="ml-1.5">{t('tooptip.enhanceingPrompt')}</div>
                                    </>
                                  ) : (
                                    <>
                                      <div className="i-ph:magic-wand text-xl"></div>
                                      {promptEnhanced && <div className="ml-1.5">{t('tooptip.enhancedPrompt')}</div>}
                                    </>
                                  )}
                                </div>
                              </IconButton>

                              {/* 接入大模型 */}
                              {/* <IconButton
                                title={atomLLM ? t('tooptip.closedLLM') : t('tooptip.llm')}
                                position="bottom"
                                className={classNames('transition-all border', {
                                  'text-kiwi-elements-lynx-backgroundPrimary! border-kiwi-elements-lynx-backgroundPrimaryTransActive! bg-kiwi-elements-lynx-backgroundPrimaryTrans!':
                                    atomLLM,
                                  'border-kiwi-elements-lynx-modalBorder text-kiwi-elements-item-contentActive font-semibold':
                                    !atomLLM,
                                })}
                                onClick={() => handlerAtomeLLM()}
                                disabled={isDisabledButton || atomLLMOpened}
                                id="product_atom_llm"
                              >
                                <div className="p-[2px]">
                                  <div
                                    className={classNames('text-xl', {
                                      'i-ph:atom': !atomLLM,
                                      'i-ph:atom-fill': atomLLM,
                                    })}
                                  ></div>
                                </div>
                              </IconButton> */}

                              {/* 是否能使用上下文 */}
                              {/* 是否生成数据库之类的 */}
                            </div>
                            {input.length > 3 ? (
                              <div className="text-xs text-kiwi-elements-textTertiary">
                                {t('chat.use')}{' '}
                                <kbd className="kdb px-1.5 py-0.5 rounded bg-kiwi-elements-background-depth-2">
                                  Shift
                                </kbd>{' '}
                                +{' '}
                                <kbd className="kdb px-1.5 py-0.5 rounded bg-kiwi-elements-background-depth-2">
                                  Enter
                                </kbd>
                                {t('chat.newLine')}
                              </div>
                            ) : null}
                          </div>
                          <div className="h-[4px]"></div>
                        </div>
                      </div>
                    </div>
                    {chatStarted && (
                      <>
                        <div className={classNames('h-4 bg-kiwi-elements-background-depth-1 mb-[-2px]')}></div>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>

            {auth.window !== 'app' && (!workbenchStore.siteUUID || !chatStarted) && (
              <ExampleListWindow handlerExample={handlerExample} />
            )}
          </div>
          <Workbench chatStarted={chatStarted} isStreaming={isStreaming} />
        </div>
      </div>
    );

    return <RadixTooltip.Provider delayDuration={200}>{baseChat}</RadixTooltip.Provider>;
  },
);
