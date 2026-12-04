import type {
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
  CreateAxiosDefaults,
  InternalAxiosRequestConfig,
} from 'axios';
import axios from 'axios';
import md5 from 'js-md5';
import { get, random } from 'lodash';
import qs from 'qs';
import { userRefreshToken } from '~/http/user';
import { AppKey, AppSercret, salt, sortObjASCII, SignUtil, getNonce } from '~/utils/sign';
import { setToken, setRefreshToken, clearAuthInfo, setProjectLimitVisible, setProjectLimitMessage } from '~/lib/stores/auth';
import { toast } from 'react-toastify';
import { toastConfigNone } from '~/utils/toast.config';
import Cookies from 'js-cookie';
import { fetchLanguage } from '~/locales/il8n';
import setCookitDomain from '~/utils/cookieDomain';
import { callFlutterNoticeHandler } from '~/utils/appRun';

import JSONbigInt from 'json-bigint';

class Request {
  private instance: AxiosInstance;
  // 存放取消请求控制器Map
  private abortControllerMap: Map<string, AbortController>;
  private isRefreshing: boolean;
  private refreshQueue: Array<(token: string, refreshToken: string) => void> = [];

  constructor(config: CreateAxiosDefaults) {
    this.instance = axios.create(config);
    this.abortControllerMap = new Map();
    this.isRefreshing = false; // 标记是否正在刷新 token
    this.refreshQueue = []; // 存储因 token 过期而等待重试的请求

    this.setupInterceptors();
  }

  private setupInterceptors() {
    // 请求拦截器
    this.instance.interceptors.request.use((config: InternalAxiosRequestConfig & any) => {
      const token = Cookies.get('auth.token'); // || localStorage.getItem('auth.token');
      const refreshToken = Cookies.get('auth.refreshToken'); // || localStorage.getItem('auth.refreshToken');
      const lang = Cookies.get('i18next') || localStorage.getItem('i18nextLng') || 'en-US';
      const newLang = fetchLanguage(lang);
      token && token !== 'null' && (config.headers['Authorization'] = 'Bearer ' + JSON.parse(decodeURI(token)));
      refreshToken &&
        refreshToken !== 'null' &&
        (config.headers['Refresh-Token'] = `Bearer ${JSON.parse(decodeURI(refreshToken))}`);

      let signData: any = qs.parse(config.data || config.params);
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
      let newUrl = baseURL + config.url;
      signData.Url = decodeURI(newUrl);

      // 按照ASCII码进行排序'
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

      const sign = stringData + salt;
      config.headers.appkey = AppKey;
      config.headers.appSecret = AppSercret;
      config.headers.Nonce = Nonce;
      config.headers['Accept-Language'] = newLang;
      config.headers['cache-control'] = 'no-cache';
      config.headers['Pragma'] = 'no-cache';
      // @ts-ignore
      config.headers.Sign = md5(md5(sign)); // 加密盐
      config.headers.Timestamp = Timestamp; // 请求时间

      const controller = new AbortController();
      const url = config.url || '';
      config.signal = controller.signal;
      this.abortControllerMap.set(url, controller);

      config.headers['Content-Type'] = `application/json`;

      if (config.url?.includes('/api/v1/projects/getPic')) {
        config.metadata = {
          startTime: Date.now(),
          timeout: 8000,
        };
        // config.url = `${config.url}?t=${Date.now()}`;
      }
      return config;
    }, Promise.reject);

    // 响应拦截器
    this.instance.interceptors.response.use(
      async (response: AxiosResponse | any) => {
        const url = response.config.url || '';
        this.abortControllerMap.delete(url);

        let status = get(response, 'status', 0);
        let code = get(response, 'data.code', 0);
        let message = get(response, 'data.message', '');

        // TODO 第二种方式， 给刷新请求的接口添加一个 skipInterceptor 标记，然后在响应拦截器中判断，如果标记为 true，则直接返回响应数据，否则继续执行后续逻辑。
        // const isRefreshTokenRequest = response?.config?.skipInterceptor;
        // if (isRefreshTokenRequest) {
        //   return response; // 刷新 token 请求直接返回，不进行额外处理
        // }

        // TODO 第一种方法，直接解决内容401的情况
        if (response.config.url?.includes('refresh-token')) {
          if (response.data.code === 401) {
            this.refreshQueue = []; // 清空队列
            this.cancelAllRequest();
            this.isRefreshing = false;
            return Promise.reject(response.data);
          }
        }

        if (status >= 200 && status < 300) {
          if (code === 401) {
            const originalRequest = response.config as InternalAxiosRequestConfig & { _retry?: boolean };
            originalRequest._retry = true;
            if (!this.isRefreshing) {
              this.isRefreshing = true;
              try {
                const { newToken, refreshToken } = await this.refreshToken(0);
                console.log(newToken);
                this.refreshQueue.forEach((callback) => callback(newToken, refreshToken));
                this.refreshQueue = []; // 清空队列

                originalRequest.headers['Authorization'] = `Bearer ${decodeURI(newToken)}`;
                originalRequest.headers['Refresh-Token'] = `Bearer ${decodeURI(refreshToken)}`;
                this.isRefreshing = false;
                return this.instance(originalRequest);
              } catch (err) {
                console.log('refresh error Normal 333', err);
                Cookies.remove('Authorization', { ...setCookitDomain() });
                Cookies.remove('Refresh-Token', { ...setCookitDomain() });
                Cookies.remove('auth.token', { ...setCookitDomain() });
                Cookies.remove('auth.refreshToken', { ...setCookitDomain() });
                clearAuthInfo();
                await new Promise((resolve) => setTimeout(resolve, 100));
                window.location.href = '/chat';
                return Promise.reject(response.data);
              }
            } else {
              // 正在刷新 token，将当前请求加入队列
              return new Promise((resolve) => {
                this.refreshQueue.push((newToken: string, refreshToken: string) => {
                  if (originalRequest.headers) {
                    originalRequest.headers['Authorization'] = `Bearer ${newToken}`;
                    originalRequest.headers['Refresh-Token'] = `Bearer ${refreshToken}`;
                  }
                  resolve(this.instance(originalRequest));
                });
              });
            }
          }

          if (code === 719) {
            setProjectLimitVisible(true);
            if (message) {
              setProjectLimitMessage(message);
            }
            return Promise.reject(response.data);
          }

          return Promise.resolve(response.data);
        } else {
          return Promise.reject(response.data);
        }
      },
      (err) => {
        const config = err.config;
        if (config?.metadata?.timeout) {
          const duration = Date.now() - config.metadata.startTime;
          if (duration >= config.metadata.timeout) {
            // 模拟返回 200
            return Promise.resolve({
              status: 200,
              data: {
                fake: true,
                message: '请求超时，返回成功数据',
              },
              config,
            });
          }
        }

        if (err.response) {
          if (err.response?.status === 401) {
            toast.error(err.message, toastConfigNone);
            // 登录态失效，清空userInfo，跳转登录页
            return false;
          }
          // toast.error(err.message, toastConfigNone);
          return Promise.reject(err);
        }
        // toast.error(err.message, toastConfigNone);
        return Promise.reject(err); // 返回一个包含错误信息的 Promise
      },
    );
  }

  /**
   * 刷新 token
   * @returns {Promise<string>} - 新的 token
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
      if (response && response.code === 200) {
        setToken(response.data.accessToken);
        Cookies.set('auth.token', JSON.stringify(response.data.accessToken), { expires: 7, ...setCookitDomain() });
        return Promise.resolve({
          newToken: response.data.accessToken,
          refreshToken: refreshTokenTemp && JSON.parse(refreshTokenTemp),
        });
      } else {
        return Promise.reject(response);
      }
    } catch (error) {
      if (retryCount < 2) {
        console.warn(`⚠️ refreshToken 重试第 ${retryCount + 1} 次`);
        await new Promise(resolve => setTimeout(resolve, 300));
        return this.refreshToken(retryCount + 1); // 递归重试
      }

      console.error('刷新 token 出错 Normal this.refreshToken:', error);
      Cookies.remove('Authorization', { ...setCookitDomain() });
      Cookies.remove('Refresh-Token', { ...setCookitDomain() });
      Cookies.remove('auth.token', { ...setCookitDomain() });
      Cookies.remove('auth.refreshToken', { ...setCookitDomain() });
      clearAuthInfo();
      window.location.href = '/chat';
      callFlutterNoticeHandler({ type: 'refreshTokenFailed' });
      return Promise.reject(error);
    }
  }

  // 取消全部请求
  cancelAllRequest() {
    for (const [, controller] of this.abortControllerMap) {
      controller.abort();
    }
    this.abortControllerMap.clear();
  }

  // 取消指定的请求
  cancelRequest(url: string | string[]) {
    const urlList = Array.isArray(url) ? url : [url];
    for (const _url of urlList) {
      this.abortControllerMap.get(_url)?.abort();
      this.abortControllerMap.delete(_url);
    }
  }

  request<T>(config: AxiosRequestConfig): Promise<T> {
    return this.instance.request(config);
  }

  get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return this.instance.get(url, config);
  }

  post<T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    return this.instance.post(url, data, config);
  }

  put<T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    return this.instance.put(url, data, config);
  }

  delete<T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    if (data) {
      if (!config) config = {};
      // 根据实际需求选择 params 或 data
      config.data = { ...config.params, ...data }; // 使用 params
      // 或者 config.data = data; // 使用 data
    }
    return this.instance.delete(url, config);
  }
}

export default new Request({
  timeout: 300 * 1000,
  baseURL: import.meta.env.VITE_BASE_PREFIX,
  transformResponse: [
    (data) => {
      const json = JSONbigInt({ storeAsString: true });
      return json.parse(data);
    },
  ],
});
