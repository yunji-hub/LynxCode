import { setWindowType } from '~/lib/stores/auth';
import Cookies from 'js-cookie';
import { setToken, setRefreshToken } from '~/lib/stores/auth';
import { updateTheme } from '~/lib/stores/theme';
import setCookitDomain from '~/utils/cookieDomain';
import i18n, { getLanguage } from '~/locales/il8n';
import { workbenchStore } from '~/lib/stores/workbench';
import { chatStore } from '~/lib/stores/chat';

export const callbackInFlutterComponent = (...args: any) => {
  try {
    const data = args[0];
    const accessToken = data.accessToken;
    const refreshToken = data.refreshToken;
    const userInput = data.userInput;
    const userImages = data.userImages || [];
    const prompt = data.prompt;
    const theme = data.theme;
    const language = data.language;
    const create = data.create;
    
    console.log('接收到了 data', data);
    setWindowType('app');

    setTimeout(() => {
      chatStore.setKey('showChat', true);
      workbenchStore.showWorkbench.set(false);
    }, 200);
    
    if (accessToken && refreshToken) {
      console.log('接收到了 accessToken', accessToken);
      console.log('接收到了 refreshToken', refreshToken);

      setToken(accessToken);
      setRefreshToken(refreshToken);
      Cookies.set('auth.token', JSON.stringify(accessToken), { expires: 7, ...setCookitDomain() });
      Cookies.set('auth.refreshToken', JSON.stringify(refreshToken), { expires: 7, ...setCookitDomain() });
    }

    if (theme) {
      updateTheme(theme);
    }

    if (language) {
      console.log('接受了language', language);
      const newLanguage = getLanguage(language);
      i18n.changeLanguage(newLanguage);
    }

    if (create) {
      // workbenchStore.showWorkbench.set(true);
      // if (window.location.pathname !== '/') {
      //   window.location.href = '/chat';
      // }
    }

    if (userInput || userImages) {
      console.log('接收到了 userInput', userInput);
      const sendTimeout = setTimeout(() => {
        window.postMessage(
          {
            type: 'send_prompt_message',
            data: {
              prompt: userInput,
              create: create,
              userImages: userImages.map((item: any) => (`data:image/png;base64,${item}`)),
              window: 'app',
            },
          },
          window.origin,
        );
        clearTimeout(sendTimeout);
      }, 500);
    } 
    if (prompt) {
      const sendTimeout = setTimeout(() => {
        window.postMessage(
          {
            type: 'send_promp_enhancer',
            data: {
              prompt: prompt,
              window: 'app',
            },
          },
          window.origin,
        );
        clearTimeout(sendTimeout);
      }, 500);
    }

    // if (userImages) {
    //   console.log('接收到了 userImages', userImages instanceof Array, userImages);
    //   const sendTimeout = setTimeout(() => {
    //     window.postMessage(
    //       {
    //         type: 'send_prompt_base64',
    //         data: {
    //           prompt: userImages,
    //           window: 'app',
    //         },
    //       },
    //       window.origin,
    //     );
    //     clearTimeout(sendTimeout);
    //   }, 500);

    // }
  } catch (error) {
    console.log('解析app数据失败');
  }
};

export const callFlutterNoticeHandler = (data: any) => {
  // @ts-ignore
  if (window.flutter_inappwebview && window.flutter_inappwebview.callHandler) {
    // @ts-ignore
    window.flutter_inappwebview.callHandler('h5CallBack', data).then(function (result) {
      console.log('Result from Flutter:', result);
    });
  }
};
