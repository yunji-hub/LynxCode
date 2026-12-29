// i18n.ts
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import HttpApi from 'i18next-http-backend';
import LanguageDetector from 'i18next-browser-languagedetector';

import langs from '~/locales';
import { setRuntimeLanguage } from './runtimeText';
import { electronAPI } from '~/lib/electronBridge';

const language = (() => {
  try {
    return localStorage.getItem('i18nextLng') || 'zh_CN';
  } catch {
    return 'zh_CN';
  }
})();
export const getLanguage = (language: string | null) => {
  let lang = '';
  switch (language) {
    case 'ja':
    case 'ja-JP':
    case 'ja_JP':
    case 'ja_jp':
    case 'ja-jp':
      lang = 'ja_JP';
      break;
    case 'ko':
    case 'ko-KR':
    case 'ko_KR':
    case 'ko_kr':
    case 'ko-kr':
      lang = 'ko_KR';
      break;
    case 'zh-CN':
    case 'zh-cn':
    case 'zh_CN':
    case 'zh':
      lang = 'zh_CN';
      break;
    case 'en':
    case 'en-us':
    case 'en_us':
    case 'en-gb':
    case 'en_US':
    case 'en-US':
      lang = 'en_US';
      break;
    default:
      lang = 'en_US';
  }
  return lang;
};
const detectedLanguage = getLanguage(language);
const newLanguage = detectedLanguage === 'zh_CN' ? 'zh_CN' : 'en_US';

export const fetchLanguage = (language: string) => {
  let lang = '';
  switch (language) {
    case 'ja':
    case 'ja-JP':
    case 'ja_JP':
    case 'ja_jp':
    case 'ja-jp':
      lang = 'ja-JP';
      break;
    case 'ko':
    case 'ko-KR':
    case 'ko_KR':
    case 'ko_kr':
    case 'ko-kr':
      lang = 'ko-KR';
      break;
    case 'zh-cn':
    case 'zh_CN':
    case 'zh-CN':
      lang = 'zh-CN';
      break;
    case 'en':
    case 'en-us':
    case 'en_us':
    case 'en-gb':
    case 'en-GB':
    case 'en_US':
    case 'en-US':
      lang = 'en-US';
      break;
    default:
      lang = import.meta.env.VITE_USER_NODE_ENV === 'locales' ? 'en-US' : 'zh-CN';
  }
  return lang;
};

i18n
  .use(HttpApi)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init(
    {
      lng: newLanguage, // 设置当前语言为中文
      fallbackLng: 'en_US', // 设置备用语言为中文
      debug: false,
      detection: {
        order: ['navigator', 'localStorage', 'cookie', 'querystring'],
        caches: ['localStorage', 'cookie'],
        // lookupLocalStorage: "", // 自定义 localStorage 存储字段名
      },
      interpolation: {
        escapeValue: false, // React already does escaping
      },
      resources: langs,
    },
    (err, t) => {
      if (err) return console.log('something went wrong loading', err);
      t('key'); // -> same as i18next.t
    },
  );

export default i18n;

const updateDocumentLanguage = (language: string) => {
  setRuntimeLanguage(language);
  document.documentElement.lang = language.replace('_', '-');
  try { electronAPI?.setLanguage?.(language); } catch { /* Language sync must never interrupt the UI. */ }
};
updateDocumentLanguage(i18n.language);
i18n.on('languageChanged', updateDocumentLanguage);
