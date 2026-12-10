import { useStore } from '@nanostores/react';
import { motion, type HTMLMotionProps, type Variants } from 'framer-motion';
import { computed } from 'nanostores';
import { memo, useCallback, useEffect, useState, useRef } from 'react';
import { toast } from 'react-toastify';
import {
  type OnChangeCallback as OnEditorChange,
  type OnScrollCallback as OnEditorScroll,
} from '~/components/editor/codemirror/CodeMirrorEditor';
import { IconButton } from '~/components/ui/IconButton';
import { PanelHeaderButton } from '~/components/ui/PanelHeaderButton';
import { Slider, type SliderOptions } from '~/components/ui/Slider';
import { workbenchStore, type WorkbenchViewType } from '~/lib/stores/workbench';
import {
  isApplet,
  isBackendHertBeat,
  isLastChatNormal,
  isManage,
  isShowDockerLogs,
  isWebStartDev,
} from '~/lib/persistence';
import { classNames } from '~/utils/classNames';
import { cubicEasingFn } from '~/utils/easings';
import { renderLogger } from '~/utils/logger';
import { EditorPanel } from './EditorPanel';
import { ProjectLocation } from './ProjectLocation';
import { Preview } from './Preview';
import useViewport from '~/lib/hooks';
import { throttle, debounce, uniqueId } from 'lodash';

import il8n from '~/locales/il8n';
import { useTranslation } from 'react-i18next';
import { callFlutterNoticeHandler } from '~/utils/appRun';
import {
  authStore,
  setRechargeTabValue,
  setRechargeVisible,
  setGeneratorAppVisible,
  setGeneratorType,
  setIsAppletVisible,
  setIsBindWechatVisible,
  setTaskViaible,
  updateAutoFixProblemNums,
  updateTaskInformations,
  setMemberShipType,
  setMemberShipVisible,
  setToken,
  clearAuthInfo,
} from '~/lib/stores/auth';
import { newEditorElements, currentEditorElementId, iframeLoaded, isInjectElement } from '~/lib/stores/inject';
import {
  CODE_PLAN_FREE,
  CODE_PLAN_PERMIUM,
  CODE_PLAN_PRO,
  CODE_PLAN_ENTERPRISE,
  CODE_PLAN_TASTE,
  CODE_PLAN_PRO_MONTH,
  CODE_PLAN_PRO_YEARLY,
} from '~/utils/recharge';
import { toastConfigNone } from '~/utils/toast.config';
import usePermissions from '~/lib/hooks/usePermissions';
import { themeStore } from '~/lib/stores/theme';
import { submitCodeDownloadRecord, userRefreshToken } from '~/http/user';
import { TerminalStore } from '~/lib/stores/terminal';
import { chatInProjectOperation } from '~/http/api';
import type { ITerminal } from '~/types/terminal';
import { parseIrregularJSON } from '~/utils/parseIrregularJSON';
import setCookitDomain, { checkUrlImagePath } from '~/utils/cookieDomain';

interface WorkspaceProps {
  chatStarted?: boolean;
  isStreaming?: boolean;
}

const viewTransition = { ease: cubicEasingFn };

const workbenchVariants = {
  closed: {
    width: 0,
    transition: {
      duration: 0.2,
      ease: cubicEasingFn,
    },
  },
  open: {
    width: 'var(--workbench-width)',
    transition: {
      duration: 0.2,
      ease: cubicEasingFn,
    },
  },
} satisfies Variants;

export const Workbench = memo(({ chatStarted, isStreaming }: WorkspaceProps) => {
  renderLogger.trace('Workbench');
  const { t } = useTranslation();
  const { member, channel } = usePermissions();
  const auth: any = useStore(authStore);
  const domain = setCookitDomain().domain;

  const sliderOptions: SliderOptions<WorkbenchViewType> = {
    left: {
      value: 'code',
      text: t('tree.code'),
    },
    right: {
      value: 'preview',
      text: t('tree.preview'),
    },
  };

  const copyRef: any = useRef(null);
  const onceRef: any = useRef(null);
  const checkManagerNumURL = useRef<any>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const theme = useStore(themeStore);
  const [isSyncing, setIsSyncing] = useState(false);
  const timeoutRef1 = useRef<NodeJS.Timeout | null | any>(null);
  const timeoutRef2 = useRef<NodeJS.Timeout | null | any>(null);
  const onceRef1 = useRef<boolean>(false);
  const onceRef2 = useRef<boolean>(false);

  const previews = useStore(workbenchStore.previews);
  const currentSiteUUID = useStore(workbenchStore.site_uuid);
  const showWorkbench = useStore(workbenchStore.showWorkbench);
  const selectedFile = useStore(workbenchStore.selectedFile);
  const currentDocument = useStore(workbenchStore.currentDocument);
  const unsavedFiles = useStore(workbenchStore.unsavedFiles);
  const files = useStore(workbenchStore.files);

  const selectedView = useStore(workbenchStore.currentView); // 当前选中的视图
  const buildCommandType = useStore(workbenchStore.buildCommandType); // 构建命令类型
  const buildError = useStore(workbenchStore.buildError); // 是否有构建错误
  const buildComplete = useStore(workbenchStore.buildComplete); // 是否是shell start 命令状态
  const lastChatNormal = useStore(isLastChatNormal); // 是否是普通对话聊天

  const boolInject = useStore(isInjectElement); // 是否需要注入元素
  const injectElement = useStore(currentEditorElementId); // 注入的元素
  const injectElementAttrs: any = useStore(newEditorElements); // 注入元素的属性
  const isAppleted = useStore(isApplet); // 是否需要生成小程序

  const repairActive = useStore(workbenchStore.fixProblems);
  const readonlyAction = useStore(workbenchStore.readonlyAction) || repairActive; // 是否在进行file action 操作

  const managerNum = useStore(isManage); // 后台类型
  const dockerLogsVisible = useStore(isShowDockerLogs); // 心跳成功 是否显示docker日志
  const backendHeartBeat = useStore(isBackendHertBeat); // 后端心跳
  const webStartDev = useStore(isWebStartDev); // 是否开启dev了

  const isSmallViewport = useViewport(1024);

  // 点击切换code和preview
  const setSelectedView = async (view: WorkbenchViewType, bool?: boolean) => {
    if (boolInject) {
      if (!injectElementAttrs) {
        isInjectElement.set(false);
        workbenchStore.currentView.set(view);
      } else {
        let bool = false;
        for (let key in injectElementAttrs) {
          if (injectElementAttrs[key].isEdit === true) {
            bool = true;
            break;
          }
        }

        if (!bool) {
          isInjectElement.set(false);
          workbenchStore.currentView.set(view);
        } else {
          setGeneratorType('inject');
          updateTaskInformations({
            title: t('chatTask.giveUpTitle'),
            content: t('chatTask.giveUpDescription'),
          });
          setTaskViaible(true);
        }
      }
      return;
    }

    if (view === 'preview') {
      if (!previews) {
        toast.error(t('tree.previewEmpty'), toastConfigNone);
        return;
      } else {
        // @ts-ignore
        window?.tracker?.trackAction('click', { id: 'open_chat_view' });
      }
    }
    workbenchStore.currentView.set(view);
  };

  const urlCheck = (url: string) => {
    // 清除之前的定时器，确保不会重复检测
    if (checkManagerNumURL.current) {
      clearInterval(checkManagerNumURL.current);
    }

    checkManagerNumURL.current = setInterval(async () => {
      const reachable = await checkUrlImagePath(url);
      if (reachable) {
        // 一旦检测成功就停止轮询
        clearInterval(checkManagerNumURL.current);
        checkManagerNumURL.current = null;

        // 能自动跳到preview，则清零已有的对话栈
        // 你可以这里执行后续逻辑，比如通知用户、刷新页面等等
        workbenchStore.updatePreviews(url);
        workbenchStore.currentView.set('preview');
      } else {
        console.log('URL 仍不可访问，继续轮询...');
      }
    }, 5000);
  };

  const openPreview = () => {
    let previewURL = `${window.location.protocol}//${workbenchStore.siteUUID}.auto.backend${domain}`;
    if (import.meta.env.MODE === 'development' || window.origin.includes('test.lynx.example.com')) {
      previewURL = `${window.location.protocol}//${workbenchStore.siteUUID}.test.backend.lynx${domain}`;
    }

    workbenchStore.updatePreviews(previewURL);
    if (!workbenchStore.chatAppended.get()) {
      urlCheck(previewURL);
    }
  };

  useEffect(() => {
    clearTimeout(timeoutRef1.current);
    if (managerNum > 1) return;
    if (!chatStarted || isStreaming) {
      onceRef1.current = false;
      return;
    }

    const isValidBuildType = [2, 4].includes(buildCommandType) || (buildCommandType === -1 && lastChatNormal);
    const shouldTriggerPreview = !readonlyAction && !buildError && !buildComplete && isValidBuildType && previews;

    if (!shouldTriggerPreview) return;
    if (onceRef1.current) return;

    timeoutRef1.current = setTimeout(() => {
      onceRef1.current = true;
      // 能自动跳到preview，则清零已有的对话栈
      workbenchStore.currentView.set('preview');
      // @ts-ignore
      window?.tracker?.trackAction('click', { id: 'open_preview_auto' });
      // updateAutoFixProblemNums(0);
      const isAppWindow = localStorage.getItem('auth.window') === '"app"';
      if (isAppWindow) {
        callFlutterNoticeHandler({ type: 'preview', previewUrl: previews });
      }
    }, 1000);

    return () => {
      clearTimeout(timeoutRef1.current);
    };
  }, [
    isStreaming,
    managerNum,
    chatStarted,
    buildError,
    buildComplete,
    readonlyAction,
    buildCommandType,
    lastChatNormal,
    previews,
  ]);

  useEffect(() => {
    clearTimeout(timeoutRef2.current);
    if (managerNum < 1) return;
    if (!chatStarted || isStreaming) return;
    if (!webStartDev) return;

    // 正确的逻辑：所有条件都要满足
    const shouldTriggerPreview =
      backendHeartBeat && // 必须有心跳
      !buildComplete && // 且 构建未完成
      !readonlyAction && // 且 没有文件操作
      !buildError; // 且 没有构建错误

    if (buildError) {
      clearInterval(checkManagerNumURL.current);
      onceRef2.current = false;
    }
    if (!shouldTriggerPreview) {
      onceRef2.current = false;
      clearInterval(checkManagerNumURL.current);
      return;
    }
    if (onceRef2.current) return;

    timeoutRef2.current = setTimeout(() => {
      onceRef2.current = true;
      if (previews) {
        workbenchStore.updatePreviews(previews);
        workbenchStore.currentView.set('preview');
      } else {
        openPreview();
      }
      workbenchStore.clearPendingActions();
    }, 1000);

    return () => {
      clearTimeout(timeoutRef2.current);
    };
  }, [
    isStreaming,
    chatStarted,
    managerNum,
    readonlyAction,
    buildComplete,
    buildError,
    backendHeartBeat,
    previews,
    webStartDev,
  ]);

  useEffect(() => {
    workbenchStore.setDocuments(files);
  }, [files]);

  const onEditorChange = useCallback<OnEditorChange>((update) => {
    workbenchStore.setCurrentDocumentContent(update.content);
  }, []);

  const onEditorScroll = useCallback<OnEditorScroll>((position) => {
    workbenchStore.setCurrentDocumentScrollPosition(position);
  }, []);

  const onFileSelect = useCallback((filePath: string | undefined) => {
    workbenchStore.setSelectedFile(filePath);
  }, []);

  const onFileSave = useCallback(() => {
    workbenchStore.saveCurrentDocument().catch(() => {
      toast.error('Failed to update file content');
    });
  }, []);

  const onFileReset = useCallback(() => {
    workbenchStore.resetCurrentDocument();
  }, []);

  const handleSyncFiles = useCallback(async () => {
    setIsSyncing(true);

    try {
      const directoryHandle = await window.showDirectoryPicker();
      await workbenchStore.syncFiles(directoryHandle);
      toast.success('Files synced successfully');
    } catch (error) {
      console.error('Error syncing files:', error);
      toast.error('Failed to sync files');
    } finally {
      setIsSyncing(false);
    }
  }, []);

  const copy = async (text: string) => {
    if (!text) return toast.error(t('tips.copyText'));
    if (navigator.clipboard && navigator.clipboard.writeText) {
      // 使用现代API
      navigator.clipboard
        .writeText(text)
        .then(() => toast.success(t('tips.copySuccess'), toastConfigNone))
        .catch((err) => toast.error(t('tips.copyFalied'), toastConfigNone));
    } else {
      try {
        if (copyRef.current) {
          // 回退到旧方法
          const textarea = document.createElement('textarea');
          textarea.value = text;
          // ✅ 避免闪动 + 屏幕外放置
          textarea.style.position = 'fixed';
          textarea.style.top = '-9999px';
          textarea.style.left = '-9999px';
          textarea.style.opacity = '0';

          copyRef.current.appendChild(textarea);
          textarea.focus(); // 添加这一行确保元素获得焦点
          textarea.select();
          document.execCommand('copy');

          toast.success(t('tips.copySuccess'), toastConfigNone);
          // ✅ 安全移除 textarea
          if (copyRef.current.contains(textarea)) {
            copyRef.current.removeChild(textarea);
          }
        }
      } catch (error) {
        console.log(error);
        toast.error(t('tips.copyFalied'), toastConfigNone);
      }
    }
  };

  const chatDockerLogs = async () => {
    let isFirstChunk = true;
    let retryCount = 0;
    const maxRetries = 1;

    const sendRequest = async (terminal: ITerminal | undefined) => {
      if (controllerRef.current) {
        controllerRef.current.abort(); // 如果之前没取消，这里主动取消一次
      }
      controllerRef.current = new AbortController();

      const response = await chatInProjectOperation(
        'get_docker_logs',
        { request_type: 'get_docker_logs', site_uuid: workbenchStore.siteUUID },
        {
          signal: controllerRef.current?.signal,
        },
      );
      if (!response.ok) {
        toast.error(`get_docker_logs: ${response.status} - ${response.statusText}`, toastConfigNone);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let shouldBreak = false;
      let errorBreak = false;

      while (true) {
        const { value, done } = await reader.read();
        const output = decoder.decode(value);

        if (isFirstChunk) {
          isFirstChunk = false;
          try {
            const { code } = JSON.parse(output);
            if (code === 401 && retryCount < maxRetries) {
              const refreshResponse: any = await userRefreshToken();
              if (refreshResponse.code === 200) {
                setToken(refreshResponse.data.accessToken);
                retryCount++;
                return sendRequest(terminal);
              } else {
                clearAuthInfo();
                location.href = '/';
                return { output: '', exitCode: 1, streamEnded: true };
              }
            }
          } catch (error) {}
        }

        buffer += output;
        let index = buffer.indexOf('\n\n');

        while (index !== -1) {
          if (shouldBreak) break;

          const messageChunk = buffer.slice(0, index);
          const lines = messageChunk.split('\n');

          for (const line of lines) {
            if (line.startsWith('data:')) {
              const jsonStr = line.replace('data:', '');
              const parsed = parseIrregularJSON(jsonStr);
              if (parsed) {
                if (parsed.status === 'data') {
                  if (parsed.data.includes('3000') || parsed.data.includes('localhost')) {
                    isWebStartDev.set(true);
                  }
                  terminal?.write(parsed.data + '\n');
                }
              } else {
                console.log('shell node-service', jsonStr);
                workbenchStore.setBuildComplete(false);
                if (jsonStr.includes('node-service ') || jsonStr.includes('错误')) {
                  toast.error(`${il8n.t('chatTask.titleError')} - ${jsonStr}`, toastConfigNone);
                  errorBreak = true;
                  break;
                }
              }
            }
          }

          buffer = buffer.slice(index + 2);
          index = buffer.indexOf('\n\n');
        }

        const outputContent = await getTerminalContent(terminal);
        workbenchStore.updateTerminalContent(outputContent);

        if (done) break;
      }
    };

    try {
      const terminal: ITerminal | undefined = workbenchStore.kiwiTerminal.terminal;
      if (!buildError) {
        terminal?.reset();
        workbenchStore.updateTerminalContent('');
      }

      sendRequest(terminal);
      workbenchStore.readonlyAction.set(false);
    } catch (error) {
      console.log(error);
      // toast.error(`get_docker_logs: ${error}`, toastConfigNone);
    }
  };

  const getTerminalContent = async (terminal: ITerminal | undefined) => {
    // 延迟函数
    await new Promise((resolve) => setTimeout(resolve, 1000));
    try {
      // @ts-ignore
      const buffer: any = terminal?.buffer?.active;
      let content = '';
      // 遍历所有的行，提取文本
      for (let i = 0; i < buffer.length; i++) {
        content += buffer.getLine(i).translateToString() + '\n';
      }
      return content;
    } catch (error) {
      console.error('getTerminalContent error', error);
      return '';
    }
  };

  // 执行拉取docker日志
  useEffect(() => {
    if (!workbenchStore.siteUUID) return;
    if (managerNum <= 1) return;
    if (!dockerLogsVisible || !backendHeartBeat) return;
    if (!workbenchStore.kiwiTerminal) return;
    if (onceRef.current) return;
    onceRef.current = true;
    chatDockerLogs();
  }, [managerNum, workbenchStore.siteUUID, dockerLogsVisible, backendHeartBeat, workbenchStore.kiwiTerminal]);

  useEffect(() => {
    const handleUnload = () => {
      controllerRef.current?.abort(); // 主动终止 SSE 请求
      controllerRef.current = null;
    };

    window.addEventListener('beforeunload', handleUnload);

    return () => {
      clearInterval(checkManagerNumURL.current);
      window.removeEventListener('beforeunload', handleUnload);
      controllerRef.current?.abort(); // 主动终止 SSE 请求
      controllerRef.current = null;
    };
  }, []);

  return (
    chatStarted && (
      <motion.div
        initial="closed"
        animate={showWorkbench ? 'open' : 'closed'}
        variants={workbenchVariants}
        className="z-workbench"
      >
        <div
          className={classNames(
            'fixed top-[var(--header-height)] bottom-0 w-[var(--workbench-inner-width)] mr-4 z-0 transition-[left,width] duration-200 kiwi-ease-cubic-bezier',
            {
              'w-full': isSmallViewport,
              'left-0': showWorkbench && isSmallViewport,
              'left-[var(--workbench-left)]': showWorkbench,
              'left-[100%]': !showWorkbench,
            },
          )}
        >
          <div className="absolute inset-0 px-0 lg:pr-0">
            <div className="h-full flex flex-col bg-kiwi-elements-background-depth-2 border border-t-0 border-kiwi-elements-borderColor shadow-sm overflow-hidden">
              <ProjectLocation siteUUID={currentSiteUUID} />
              <div className="flex items-center px-3 py-2 border-b border-kiwi-elements-borderColor">
                <Slider selected={selectedView} options={sliderOptions} setSelected={setSelectedView} />
                <div className="ml-auto" />
                {managerNum > 1 && (
                  <div className="text-kiwi-elements-item-contentDefault bg-transparent mr-[15px]">
                    {t('tree.statement')}
                  </div>
                )}
                {selectedView === 'code' && (
                  <div className="flex overflow-y-auto" ref={copyRef}>
                    {/* 小程序打包 */}

                    {/* 复制当前页代码 */}
                    {member === CODE_PLAN_ENTERPRISE && (
                      <PanelHeaderButton
                        title={t('buttons.copyCurrentPage')}
                        className="mr-1 text-sm enabled:text-[#000] enabled:dark:text-[#ccc]"
                        disabled={isStreaming || readonlyAction}
                        onClick={() => {
                          const isPOC = member === CODE_PLAN_ENTERPRISE && channel == 'POC';
                          if (isPOC) {
                            setMemberShipType('download');
                            setMemberShipVisible(true);
                            return;
                          }
                          if (!selectedFile) {
                            toast.error(t('tips.copyFalied'), toastConfigNone);
                            return;
                          }
                          if (!currentDocument) {
                            toast.error(t('tips.copyFalied'), toastConfigNone);
                            return;
                          }
                          // @ts-ignore
                          copy(currentDocument.value);
                        }}
                        id="copy_current_page_code"
                      >
                        <div className="i-ph:copy-simple w-4 h-4" />
                        {t('buttons.copy')}
                      </PanelHeaderButton>
                    )}

                    {/* 项目打包 */}
                    {[CODE_PLAN_ENTERPRISE].includes(member) && managerNum <= 1 && (
                      <PanelHeaderButton
                        title={t('application.build')}
                        className="mr-1 text-sm enabled:text-[#000] enabled:dark:text-[#ccc]"
                        onClick={() => {
                          setGeneratorAppVisible(true);
                        }}
                        id="project_build"
                      >
                        <div className="i-ph:codesandbox-logo w-4 h-4" />
                        {t('application.codebox')}
                      </PanelHeaderButton>
                    )}

                    {/* 下载源码 */}
                    <PanelHeaderButton
                      title={t('buttons.downloadCode')}
                      className="mr-1 text-sm enabled:text-[#000] enabled:dark:text-[#ccc]"
                      onClick={async () => {
                        const isPOC = member === CODE_PLAN_ENTERPRISE && channel == 'POC';
                        if ([CODE_PLAN_FREE, CODE_PLAN_TASTE].includes(member) || isPOC) {
                          setMemberShipType('download');
                          setMemberShipVisible(true);
                          return;
                        }

                        await submitCodeDownloadRecord({ uuid: workbenchStore.siteUUID });
                        workbenchStore.downloadZip();
                      }}
                      id="product_download"
                      disabled={isStreaming || readonlyAction}
                    >
                      <div className="i-ph:code" />
                      {t('buttons.download')}
                    </PanelHeaderButton>
                    {/* 文件同步 */}
                    {/* <PanelHeaderButton className="mr-1 text-sm" onClick={handleSyncFiles} disabled={isSyncing}>
                      {isSyncing ? <div className="i-ph:spinner" /> : <div className="i-ph:cloud-arrow-down" />}
                      {isSyncing ? t('buttons.syncing') : t('buttons.syncFiles')}
                    </PanelHeaderButton> */}
                    {/* 切换终端 */}
                    <PanelHeaderButton
                      title={t('buttons.toggleTerminal')}
                      className="mr-1 text-sm enabled:text-[#000] enabled:dark:text-[#ccc]"
                      onClick={() => {
                        workbenchStore.toggleTerminal(!workbenchStore.showTerminal.get());
                      }}
                      id="toggle_terminal"
                    >
                      <div className="i-ph:terminal" />
                      {t('buttons.terminal')}
                    </PanelHeaderButton>
                    {/* 推送到github */}
                    {/* <PanelHeaderButton
                      className="mr-1 text-sm"
                      onClick={() => {
                        const repoName = prompt(
                          'Please enter a name for your new GitHub repository:',
                          'kiwi-generated-project',
                        );

                        if (!repoName) {
                          alert('Repository name is required. Push to GitHub cancelled.');
                          return;
                        }

                        const githubUsername = Cookies.get('githubUsername');
                        const githubToken = Cookies.get('githubToken');

                        if (!githubUsername || !githubToken) {
                          const usernameInput = prompt('Please enter your GitHub username:');
                          const tokenInput = prompt('Please enter your GitHub personal access token:');

                          if (!usernameInput || !tokenInput) {
                            alert('GitHub username and token are required. Push to GitHub cancelled.');
                            return;
                          }

                          workbenchStore.pushToGitHub(repoName, usernameInput, tokenInput);
                        } else {
                          workbenchStore.pushToGitHub(repoName, githubUsername, githubToken);
                        }
                      }}
                    >
                      <div className="i-ph:github-logo" />
                      {t('buttons.pushToGitHub')}
                    </PanelHeaderButton> */}
                  </div>
                )}
                <IconButton
                  icon="i-ph:x-circle"
                  className="-mr-1 enabled:text-[#000] enabled:dark:text-[#ccc]"
                  size="xl"
                  onClick={() => {
                    workbenchStore.showWorkbench.set(false);
                  }}
                />
              </div>
              <div className="relative flex-1 overflow-hidden">
                <View
                  initial={{ x: selectedView === 'code' ? 0 : '-100%' }}
                  animate={{ x: selectedView === 'code' ? 0 : '-100%' }}
                >
                  <EditorPanel
                    editorDocument={currentDocument}
                    isStreaming={isStreaming}
                    selectedFile={selectedFile}
                    files={files}
                    unsavedFiles={unsavedFiles}
                    onFileSelect={onFileSelect}
                    onEditorScroll={onEditorScroll}
                    onEditorChange={onEditorChange}
                    onFileSave={onFileSave}
                    onFileReset={onFileReset}
                  />
                </View>
                <View
                  initial={{ x: selectedView === 'preview' ? 0 : '100%' }}
                  animate={{ x: selectedView === 'preview' ? 0 : '100%' }}
                >
                  <Preview />
                </View>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    )
  );
});
interface ViewProps extends HTMLMotionProps<'div'> {
  children: JSX.Element;
}

const View = memo(({ children, ...props }: ViewProps) => {
  return (
    <motion.div className="absolute inset-0" transition={viewTransition} {...props}>
      {children}
    </motion.div>
  );
});
