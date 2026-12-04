import md5 from 'js-md5';
import { get } from 'lodash';
import qs from 'qs';
import { userRefreshToken } from '~/http/user';
import { AppKey, AppSercret, salt, sortObjASCII, SignUtil, getNonce } from '~/utils/sign';
import { setToken, setRefreshToken, clearAuthInfo } from '~/lib/stores/auth';
import { toast } from 'react-toastify';
import { toastConfigNone } from '~/utils/toast.config';
import Cookies from 'js-cookie';
import { fetchLanguage } from '~/locales/il8n';
import setCookitDomain from '~/utils/cookieDomain';
import { callFlutterNoticeHandler } from '~/utils/appRun';

class FetchService {
  isRefreshing: boolean;
  baseUrl: string;
  refreshQueue: Array<(token: string, refreshToken: string) => void> = [];

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
    this.isRefreshing = false; // 标记是否正在刷新 token
    this.refreshQueue = []; // 存储因 token 过期而等待重试的请求
  }
  /**
   * 发起 GET 请求
   * @param {string} path - API 路径
   * @param {object} [params] - 请求参数
   * @param {object} [options] - 可选配置项
   * @returns {Promise<Response>}
   */
  get(path: string, params: any, options = {}): Promise<any> {
    return this.Fetch(`${this.baseUrl}${path}`, params, { method: 'GET', ...options });
  }

  /**
   * 发起 POST 请求
   * @param {string} path - API 节点路径
   * @param {object} [params] - 请求参数
   * @param {object} [options] - 可选配置项
   * @returns {Promise<Response>}
   */
  post(path: string, params: any, options = {}): Promise<any> {
    return this.Fetch(`${this.baseUrl}${path}`, params, { method: 'POST', ...options });
  }

  /**
   * 发起 PUT 请求
   * @param {string} path - API 路径
   * @param {object} [params] - 请求参数
   * @param {object} [options] - 可选配置项
   * @returns {Promise<Response>}
   */
  put(path: string, params: any, options = {}): Promise<any> {
    return this.Fetch(`${this.baseUrl}${path}`, params, { method: 'PUT', ...options });
  }

  /**
   * 发起 DELETE 请求
   * @param {string} path - API 路径
   * @param {object} [params] - 请求参数
   * @param {object} [options] - 可选配置项
   * @returns {Promise<Response>}
   */
  delete(path: string, params: any, options = {}): Promise<any> {
    return this.Fetch(`${this.baseUrl}${path}`, params, { method: 'DELETE', ...options });
  }
  /**
   * 发起通用的 fetch 请求
   * @param {string} url - 请求 URL
   * @param {object} [params] - 请求参数
   * @param {object} [options] - 可选配置项
   * @returns {Promise<Response>}
   */
  async Fetch(url: string, params: any, options = {}): Promise<any> {
    const token = Cookies.get('auth.token'); // || localStorage.getItem('auth.token');
    const refreshToken = Cookies.get('auth.refreshToken'); // || localStorage.getItem('auth.refreshToken');
    const lang = Cookies.get('i18next') || localStorage.getItem('i18nextLng') || 'en-US';
    const newLang = fetchLanguage(lang);

    let signData: any = qs.parse(params);
    const Timestamp = Date.now();
    const Nonce = getNonce();

    signData.AppKey = AppKey;
    signData.AppSecret = AppSercret;
    signData.Timestamp = Timestamp;
    signData.Nonce = Nonce;

    let baseURL = '';
    if (process.env.NODE_ENV === 'production') {
      baseURL = window.location.origin;
    } else {
      baseURL = import.meta.env.VITE_API_PROXY_URL;
    }
    let newUrl = baseURL + url;
    signData.Url = decodeURI(newUrl);

    // 按照ASCII码进行排序
    let stringData = null;
    var dataSign = sortObjASCII(signData);
    stringData = SignUtil.getSignString(dataSign);
    // 转换为字符串
    var signStr = '';
    for (var key in dataSign) {
      var str = '';
      if (signData[key]) {
        if (typeof signData[key] !== 'string' && signData[key] && signData[key].constructor !== String) {
          str = JSON.stringify(signData[key]);
        } else {
          str = signData[key];
        }
      } else {
        str = '';
      }

      if (signStr === '') {
        signStr = key + '=' + str;
      } else {
        signStr += '&' + key + '=' + str;
      }
    }
    const sign: string = stringData + salt;

    let tempHeaders: any = {
      'Content-Type': 'application/json',
      AppKey: AppKey,
      AppSercret: AppSercret,
      Nonce: Nonce,
      Sign: md5(md5(sign)),
      Timestamp: Timestamp,
      ...(token && token !== 'null' && { Authorization: `Bearer ${JSON.parse(decodeURI(token))}` }),
      ...(refreshToken && refreshToken !== 'null' && { 'Refresh-Token': `${JSON.parse(decodeURI(refreshToken))}` }),
      'Accept-Language': newLang,
    };

    try {
      const response: any = await fetch(url, {
        body: JSON.stringify(params),
        headers: tempHeaders,
        ...options,
      });

      if (response.status === 401) {
        // 处理 token 刷新
        return this.handleTokenRefresh({
          url,
          params,
          options: {
            ...options,
            headers: tempHeaders,
          },
        });
      } else if (response.status === 200) {
        // 创建克隆响应以检查内容
        return response;
      } else if (response.status === 500) {
        // toast.error('服务器错误，请稍后再试', toastConfigNone);
        console.error('response 500 Error:', response);
        return Promise.reject(response);
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        console.error('请求被取消');
      } else {
        console.error('Error:', error);
      }
      return Promise.reject(error);
    }
  }

  private async handleStreamResponse(
    response: Response,
    originalRequest: { url: string; params: any; options: any },
  ): Promise<Response> {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let isUnauthorized = false;
    let firstChunk: Uint8Array | null = null;

    // 读取第一个chunk进行检查
    const { done, value } = await reader.read();
    if (!done && value) {
      firstChunk = value;
      const chunk = decoder.decode(value, { stream: true });
      try {
        const chunkData = JSON.parse(chunk);
        if (chunkData.code === 401) {
          isUnauthorized = true;
        }
      } catch (error) {
        // 不是JSON数据，继续处理
      }
    }

    if (isUnauthorized) {
      // 处理token刷新
      reader.releaseLock();
      return this.handleTokenRefresh(originalRequest);
    }

    // 重建流式响应
    const newStream = new ReadableStream({
      start: (controller) => {
        if (firstChunk) {
          controller.enqueue(firstChunk);
        }

        const pump = async () => {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            return;
          }
          controller.enqueue(value);
          pump();
        };
        pump();
      },
      cancel: () => {
        reader.cancel();
      },
    });

    return new Response(newStream, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  }
  /**
   * 检查响应是否包含401错误
   */
  private async checkResponseUnauthorized(response: Response): Promise<boolean> {
    try {
      // 克隆响应以便读取流而不影响原始响应
      const clonedResponse = response.clone();
      const data = await clonedResponse.json();
      console.log('clonedResponse', data);
      return data.code === 401;
    } catch (error) {
      return false;
    }
  }

  /**
   * 处理 token 过期情况
   */
  private async handleTokenRefresh(originalRequest: { url: string; params: any; options: any }): Promise<any> {
    if (!this.isRefreshing) {
      this.isRefreshing = true;
      try {
        const { newToken, refreshToken } = await this.refreshToken(0);

        // 更新队列中所有请求的 token
        this.refreshQueue.forEach((cb) => cb(newToken, refreshToken));
        this.refreshQueue = [];

        // 重试原始请求
        const retryOptions = {
          ...originalRequest.options,
          headers: {
            ...originalRequest.options.headers,
            Authorization: `Bearer ${decodeURI(newToken)}`,
            'Refresh-Token': `Bearer ${decodeURI(refreshToken)}`,
          },
        };

        return this.Fetch(originalRequest.url, originalRequest.params, retryOptions);
      } catch (error) {
        // 刷新 token 失败，清除认证信息并跳转
        clearAuthInfo();
        Cookies.remove('auth.token', { ...setCookitDomain() });
        Cookies.remove('auth.refreshToken', { ...setCookitDomain() });
        window.location.href = '/chat';
        return Promise.reject(error);
      } finally {
        this.isRefreshing = false;
      }
    } else {
      // 如果正在刷新 token，将请求加入队列等待刷新完成
      return new Promise((resolve, reject) => {
        this.refreshQueue.push((newToken: string, refreshToken: string) => {
          const retryOptions = {
            ...originalRequest.options,
            headers: {
              ...originalRequest.options.headers,
              Authorization: `Bearer ${newToken}`,
              'Refresh-Token': `Bearer ${refreshToken}`,
            },
          };
          this.Fetch(originalRequest.url, originalRequest.params, retryOptions).then(resolve).catch(reject);
        });
      });
    }
  }

  /**
   * 刷新 token
   * @returns {Promise<{ newToken: string }>} - 包含新 token 的对象
   */
  async refreshToken(retryCount = 0): Promise<{ newToken: string; refreshToken: string }> {
    if (retryCount >= 3) {
      Cookies.remove('Authorization', { ...setCookitDomain() });
      Cookies.remove('Refresh-Token', { ...setCookitDomain() });
      Cookies.remove('auth.token', { ...setCookitDomain() });
      Cookies.remove('auth.refreshToken', { ...setCookitDomain() });
      clearAuthInfo();
      window.location.href = '/chat';
      callFlutterNoticeHandler({ type: 'refreshTokenFailed' });
      return null as any;
    }

    const refreshTokenTemp = Cookies.get('auth.refreshToken'); // || localStorage.getItem('auth.refreshToken');
    try {
      const response: any = await userRefreshToken();
      if (response.code === 200) {
        setToken(response.data.accessToken);
        Cookies.set('auth.token', JSON.stringify(response.data.accessToken), { expires: 7, ...setCookitDomain() });
        return Promise.resolve({
          newToken: response.data.accessToken,
          refreshToken: refreshTokenTemp && JSON.parse(refreshTokenTemp),
        });
      } else {
        throw new Error('刷新 token 失败，newToken 不存在！');
      }
    } catch (error) {
      if (retryCount < 2) {
        console.warn(`⚠️ refreshToken 重试第 ${retryCount + 1} 次`);
        await new Promise((resolve) => setTimeout(resolve, 300));
        return this.refreshToken(retryCount + 1); // 递归重试
      }

      console.error('刷新 token fetch 出错:', error);
      clearAuthInfo();
      Cookies.remove('Authorization', { ...setCookitDomain() });
      Cookies.remove('Refresh-Token', { ...setCookitDomain() });
      Cookies.remove('auth.token', { ...setCookitDomain() });
      Cookies.remove('auth.refreshToken', { ...setCookitDomain() });
      window.location.href = '/chat';
      throw error;
    }
  }
}

const httpFetch = new FetchService(import.meta.env.VITE_BASE_PREFIX);
export default httpFetch;
