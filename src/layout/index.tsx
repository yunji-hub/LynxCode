import React, { useEffect, useState, lazy, Suspense, useRef } from 'react';
import { Outlet, useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Cookies from 'js-cookie';
import { cssTransition, ToastContainer } from 'react-toastify';

import BackgroundRays from '~/components/ui/BackgroundRays';
import { Header } from '~/components/header/Header';
import Footer from '~/components/footer/Footer';
import FlatRight from './help';
import { Menu } from '~/components/sidebar/Menu.client';
import * as Tooltip from '@radix-ui/react-tooltip';

import { useStore } from '@nanostores/react';
import { themeStore } from '~/lib/stores/theme';
import { clearAtomData } from '~/lib/persistence/useChatHistory';
import useWebsocket from '~/lib/hooks/useWebscoket';

import {
  authStore,
  fetchCurrentUserInfo,
  isUserInfoFetched,
  fetchCurrentUserTokens,
  fetchPermission,
  updateInviteCode,
  fetchInviteInfo,
  updateGeneratorAppTooltipText,
  setGeneratorAppTooltipVisible,
  generatorAppNoticeNums,
  updateGeneratorAppNoticeNums,
  generatorAppTooltipVisible,
  updateSourceWebUrl,
  updateSignStatus,
  setRechargeVisible,
  setRechargeTabValue,
  setRechargeTypeString,
  setTYCloudTicket,
  updateAutoFixProblemVisible,
  updateAutoFixProblemNums,
} from '~/lib/stores/auth';
// @ts-ignore
import { Helmet } from 'react-helmet';
import darkIco from '/images/favicon_dark.ico';
import lightIco from '/images/favicon_light.ico';
import talkitlightIco from '/images/talkit_favicon.ico';
import { classNames } from '~/utils/classNames';
import { workbenchStore } from '~/lib/stores/workbench';
import { isMobileBrowser } from '~/utils/mobile';
import { platformList } from '~/utils/attrs';
import { usePageReady } from '~/lib/hooks/usePageReady';
import { stopHeartbeat } from '~/lib/stores/heartbeat';
import { aiFanfanChatCode, checkIsMobile, createExecuteScript } from '~/utils/executeScript';
import { setShowBg, showBgStore } from '~/lib/stores/chat';

const toastAnimation = cssTransition({
  enter: 'animated fadeInRight',
  exit: 'animated fadeOutRight',
});

const patternChat = /^\/chat\/.+/;

const Layout: React.FC = () => {
  const locales = import.meta.env.VITE_BASE_LOCALES;

  const keepOnce = useRef<boolean>(false);
  const keepFetchOnce = useRef<boolean>(false);
  const [searchParams] = useSearchParams();
  const invite = searchParams.get('invite');
  const orderNo = searchParams.get('orderNo');
  const spNo = searchParams.get('spNo');
  const login = searchParams.get('login');
  const source = searchParams.get('f');
  const isHide = searchParams.get('hide');
  const getType = searchParams.get('type');
  const prompt = searchParams.get('prompt');
  const create = searchParams.get('create');
  const mathID = searchParams.get('mathID');
  const ticket = searchParams.get('ticket');
  const recharge = searchParams.get('recharge');
  const { t } = useTranslation();

  const { isReady, loadTime } = usePageReady();

  const theme = useStore(themeStore);
  const auth = useStore(authStore);
  const uuid = useStore(workbenchStore.site_uuid);
  const nums = useStore(generatorAppNoticeNums);
  const toolVisible = useStore(generatorAppTooltipVisible);
  const userFetched = useStore(isUserInfoFetched);
  const showBg = useStore(showBgStore);
  const location = useLocation();
  const navigate = useNavigate();

  const userId: any = auth?.userinfo?.userId ?? null;
  const permissions: any = auth?.userinfo?.permissions ?? null;
  const { wsMessage, setWsMessage, reconnect, sendMessage, closeWebSocket, wsReadyState } = useWebsocket({
    url: import.meta.env.VITE_API_WEBSOCKET_URL,
    token: userId,
    permissions,
    enabled: !!userId && !!permissions, // ✅ 控制何时初始化 WebSocket
  });

  useEffect(() => {
    if (wsMessage && Object.entries(wsMessage).length > 0) {
      // 这是项目打包的提示信息
      if (wsMessage.appGenerateRecordsId) {
        const platform = platformList.find((item: any) => item.key === wsMessage?.platform);
        let statusText = '';
        let type = 'info';
        if (wsMessage?.status === 3) {
          statusText = t('application.list.build') + t('application.list.failed');
          type = 'error';
        } else if (wsMessage?.status === 2) {
          statusText = t('application.list.build') + t('application.list.success');
          type = 'success';
        } else if (wsMessage?.status === 1) {
          statusText = t('application.list.pending');
        } else if (wsMessage?.status === 0) {
          statusText = t('application.list.wait');
        }
        const text = `${t('application.project')}「${wsMessage?.title}」${t('application.building')} ${platform?.label} ${t('application.name')} ${statusText}`;
        if (!toolVisible) {
          updateGeneratorAppNoticeNums(nums + 1);
        }
        updateGeneratorAppTooltipText({ text, type });
        setGeneratorAppTooltipVisible(true);
      }
    }
  }, [wsMessage]);

  useEffect(() => {
    // 设置主题
    if (theme) document.querySelector('html')?.setAttribute('data-theme', theme);
    // 更新邀请码
    if (invite) updateInviteCode(invite);
    // 更新来源 URL
    if (source) {
      updateSourceWebUrl(source);
    } else {
      const savedSource = localStorage.getItem('sourceWebUrl');
      if (savedSource) {
        updateSourceWebUrl(savedSource);
      }
    }
    if (ticket) {
      setTYCloudTicket(ticket);
    }
  }, [theme, invite, source, ticket]);

  useEffect(() => {
    // ---- GOOGLE/GITHUB 登录检测 ----
    if (login && ['GOOGLE', 'GITHUB'].includes(login)) {
      const maxWaitTime = 25000;
      const checkInterval = 200;
      const startTime = Date.now();
      const timer = setInterval(() => {
        const token = Cookies.get('Authorization');
        const refreshToken = Cookies.get('Refresh-Token');

        if (token && refreshToken) {
          clearInterval(timer);

          if (window.opener) {
            window.opener.postMessage(
              {
                type: 'auth_success',
                data: { login, token, refreshToken },
              },
              window.location.origin,
            );
            setTimeout(() => window.close(), window.origin.includes('.example.com') ? 3500 : 1200);
          }
        } else if (Date.now() - startTime > maxWaitTime) {
          clearInterval(timer);
          console.warn('等待 token 超时，未能发送 postMessage');
        }
      }, checkInterval);

      return () => clearInterval(timer);
    }

    // ---- APPLET 授权回调 ----
    if (getType === 'AUTH_SUCCESS_APPLET_FORMAL' && window.opener) {
      window.opener.postMessage({ type: getType }, window.location.origin);
      setTimeout(() => window.close(), 500);
    }

    // ---- PayPal 成功回调 ----
    if ((orderNo || spNo) && window.opener) {
      window.opener.postMessage({ type: 'paypal_success', data: { orderNo, spNo } }, window.location.origin);
      setTimeout(() => window.close(), window.origin.includes('.example.com') ? 3500 : 800);
    }
  }, [login, getType, orderNo, spNo]);

  useEffect(() => {
    if (login && ['GOOGLE', 'GITHUB'].includes(login)) return;
    if (!auth || !auth.token) {
      // 清空记录设置
      updateAutoFixProblemNums(0);
      localStorage.removeItem('autoFix');
    }
    const shouldFetch = !!auth.token && !userFetched && !auth.window;
    if (shouldFetch) {
      (async () => {
        if (uuid) {
          const storageUUIDFix = localStorage.getItem('autoFix');
          if (storageUUIDFix) {
            const storageUUID = storageUUIDFix.split('-');
            if (storageUUID[0] === uuid) {
              if (parseInt(storageUUID[1]) >= 3) {
                updateAutoFixProblemNums(3);
                updateAutoFixProblemVisible(false);
              }
            } else {
              updateAutoFixProblemNums(0);
              localStorage.removeItem('autoFix');
            }
          } else {
            updateAutoFixProblemNums(0);
            localStorage.removeItem('autoFix');
          }
        }

        if (keepFetchOnce.current) return;
        keepFetchOnce.current = true;
        await new Promise((resolve) => setTimeout(resolve, 200));
        fetchCurrentUserInfo();
        fetchPermission();
        fetchCurrentUserTokens();
        fetchInviteInfo();
      })();
    }
  }, [auth, uuid, login, userFetched]);

  useEffect(() => {
    if (recharge) {
      if (!auth || !auth.token) {
        // 打开登录页
        updateSignStatus(true);
        return;
      }
      setRechargeVisible(true);
      setRechargeTabValue('RECHARGE');
      if (location.search) {
        const cleanUrl = `${location.pathname}${location.hash || ''}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    }
  }, [auth, recharge]);

  useEffect(() => {
    if (!isReady) return;
    if (!prompt || !create) return;
    // 页面加载完成后通知 opener
    if (window.opener) {
      if (auth && auth.token) {
        if (keepOnce.current) return;
        // 确保安全域通信
        setTimeout(() => {
          window.opener.postMessage({ type: 'ready_to_receive_prompt' }, '*');
        }, 1000);
        keepOnce.current = true;
        if (mathID) {
          workbenchStore.setChatReferer(true);
        }
        window.postMessage(
          {
            type: 'send_prompt_message',
            data: {
              prompt: prompt,
              create: create ? true : false,
              mathID,
            },
          },
          window.origin,
        );
      } else {
        updateSignStatus(true);
      }
    }
  }, [auth, isReady, prompt, create]);

  useEffect(() => {
    let scriptElement: any;
    if (patternChat.test(location.pathname)) {
      setShowBg(false);
      createExecuteScript('', '', true);
    } else {
      stopHeartbeat();
      setShowBg(true);
      clearAtomData();
      workbenchStore.setSiteUUID('');
      scriptElement = !locales && createExecuteScript('aiFanfanCha', aiFanfanChatCode);
    }

    return () => {
      scriptElement && document.head.removeChild(scriptElement);
    };
  }, [location]);

  useEffect(() => {
    // 3. 在应用入口处执行一次监听（全局只绑定一次）
    const resize = () => {
      const isNowMobile = checkIsMobile();
      // 技巧：如果从移动端切回 PC 端，可能需要重新触发脚本加载逻辑
      // 但如果脚本只能运行一次，则保持现状
      if (isNowMobile) {
        const insAffImRoot = document.getElementsByTagName('ins');
        if (insAffImRoot.length > 0) insAffImRoot[0].remove();
      }
    };
    if (typeof window !== 'undefined') {
      // 初始执行
      resize();
      window.addEventListener('resize', resize);
    }

    return () => {
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <Tooltip.Provider delayDuration={200}>
      <div className="flex flex-col h-full w-full bg-kiwi-elements-background-depth-1">
        <Helmet>
          <meta charSet="utf-8" />
          <title>{t('documentTitle')}</title>
          <meta name="keywords" content={t('documentKeywords')} />
          <meta name="description" content={t('documentDescription')} />
          <link
            rel="icon"
            type="image/svg+xml"
            href={locales ? talkitlightIco : theme === 'dark' ? darkIco : lightIco}
          />
        </Helmet>
        <Suspense fallback={null}>
          <ToastContainer
            autoClose={2000}
            closeButton={({ closeToast }) => {
              return (
                <button className="Toastify__close-button" onClick={closeToast}>
                  <div className="i-ph:x text-lg" />
                </button>
              );
            }}
            icon={({ type }) => {
              /**
               * @todo Handle more types if we need them. This may require extra color palettes.
               */
              switch (type) {
                case 'success': {
                  return <div className="i-ph:check-bold text-kiwi-elements-icon-success text-2xl" />;
                }
                case 'error': {
                  return <div className="i-ph:warning-circle-bold text-kiwi-elements-icon-error text-2xl" />;
                }
              }

              return undefined;
            }}
            position="top-center"
            pauseOnFocusLoss
            transition={toastAnimation}
          />
        </Suspense>
        {showBg && <BackgroundRays />}
        {auth.window !== 'app' && (
          <>
            {!isHide && (
              <Suspense fallback={null}>
                <Header />
                <Menu />
              </Suspense>
            )}
            {/* 左侧底部内容 */}
            {auth.token && (
              <div
                className={classNames(
                  'fixed top-[var(--header-height)] bottom-0 z-80 flex flex-col items-center justify-end pl-3 py-5 text-kiwi-elements-textPrimary',
                )}
              ></div>
            )}
          </>
        )}
        <div className="flex-1 h-full overflow-hidden w-screen relative">
          <Outlet />
        </div>
        {!locales && auth.window !== 'app' && !uuid && (
          <Suspense fallback={null}>
            <Footer />
            {!isMobileBrowser() && <FlatRight />}
          </Suspense>
        )}
      </div>
    </Tooltip.Provider>
  );
};

export default Layout;
