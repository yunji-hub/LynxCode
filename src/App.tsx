import UpdateNotice from './components/UpdateNotice';
import { useState, useEffect } from 'react';
import { BrowserRouter, RouterProvider, useNavigate } from 'react-router-dom';
import { ConfigProvider, theme as AntdTheme } from 'antd';
import { useStore } from '@nanostores/react';

import i18n from '~/locales/il8n';
import { themeStore } from '~/lib/stores/theme';
import { router } from '~/routes';

import zhCN from 'antd/locale/zh_CN';
import enUS from 'antd/locale/en_US';
import jaJP from 'antd/locale/ja_JP';
import koKR from 'antd/locale/ko_KR';

import { callbackInFlutterComponent } from './utils/appRun';

// @ts-ignore
window.callbackInFlutterComponent = callbackInFlutterComponent;

import '@unocss/reset/tailwind-compat.css';
import 'virtual:uno.css';
import 'react-toastify/dist/ReactToastify.css';
import './styles/index.scss';
import '@xterm/xterm/css/xterm.css'; 

import './App.css';

// 仅在生产环境加载埋点 JS
if (import.meta.env.MODE === 'production') {
  if (!(window.location.href.indexOf('test.lynx.example.com') > -1)) {
    // 动态导入（异步，不阻塞主线程）
    import('~/utils/track.js').then(() => {
    });
  }
}
// import '~/utils/track.js';
// import '~/utils/watermark.js';

function setTutorialKitTheme() {
  let theme = localStorage.getItem('kiwi_theme');
  if (!theme) {
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.querySelector('html')?.setAttribute('data-theme', theme);
}

function App() {
  const theme = useStore(themeStore);

  const [currentLocale, setCurrentLocale] = useState<any>(
    import.meta.env.VITE_BASE_LOCALES === 'locales' ? enUS : zhCN,
  );

  useEffect(() => {
    setTutorialKitTheme();
  }, []);

  useEffect(() => {
    let locale: any;
    switch (i18n.language) {
      case 'zh_CN':
        locale = zhCN;
        break;
      case 'en_US':
        locale = enUS;
        break;
      case 'ja_JP':
        locale = jaJP;
        break;
      case 'ko_KR':
        locale = koKR;
        break;
      default:
        locale = import.meta.env.VITE_BASE_LOCALES === 'locales' ? enUS : zhCN;
    }
    setCurrentLocale(locale);
  }, [i18n.language]);

  return (
    <ConfigProvider
      locale={currentLocale}
      theme={{
        token: {
          colorPrimary: '#2563eb',
        },
        algorithm: theme === 'dark' ? AntdTheme.darkAlgorithm : AntdTheme.defaultAlgorithm,
      }}
    >
      <RouterProvider router={router}></RouterProvider>
      <UpdateNotice />
    </ConfigProvider>
  );
}

export default App;
