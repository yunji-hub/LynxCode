import zhCN from './zh_CN';
import zhCNTalkit from './zh_CN/index_talkit';
import enUS from './en_US';
import jaJP from './jp';
import koKR from './kr';

// 判断当前是否为 locales 环境
const envLocales = import.meta.env.VITE_USER_NODE_ENV === 'locales';

// 根据环境选择对应的 zh_CN 数据
const selectedZhCN = envLocales ? zhCNTalkit : zhCN;

export default {
  en_US: {
    translation: {
      ...enUS,
    },
  },
  zh_CN: {
    translation: {
      ...selectedZhCN
    },
  },
  ja_JP: {
    translation: {
      ...jaJP,
    },
  },
  ko_KR: {
    translation: {
      ...koKR,
    },
  }
};