import md5 from 'js-md5';
import Cookies from 'js-cookie';

(function () {
    class Tracker {
        constructor() {
            this.apiBaseUrl = import.meta.env.VITE_TOTAL_DATA_URL;
            // 埋点签名密钥通过环境变量注入，开源仓库仅提供 mock 默认值
            this.AppKey = import.meta.env.VITE_APP_KEY || 'mock-app-key';
            this.AppSecret = import.meta.env.VITE_APP_SECRET || 'mock-app-secret';
            this.SALT = import.meta.env.VITE_APP_SALT || 'mock-salt';

            this.visitorUuid = this.getOrCreateVisitorUuid();
            this.pageEnterTime = Date.now();
            this.hasSentExit = false;
            this.heartbeatTimer = null;
            this.user_id = localStorage.getItem('_USER_ID') || window._USER_ID || 0;

            this.init();
        }

        init() {
            this.trackPageView();
            this.startHeartbeat();
            this.setupExitHandlers();
            this.trackUserActions();    // 保留自动埋点
            this.trackPromptSubmit();   // 保留自动 prompt 埋点（如果存在）
        }

        /*************** 公开方法：可供手动调用 ***************/
        /**
         * 手动上报 action 类事件（最常用）
         * @param {string} type - 自定义 action_type（例如 'special_button_click'）
         * @param {Object} payload - 需要上报的字段（将合并 visitor_uuid、user_id 等）
         */
        trackAction(type, payload = {}) {
            const data = Object.assign({}, payload, { action_type: type });
            this.sendData('action', data);
        }

        /**
         * 通用上报接口，可上报任意 endpoint（pageview, page_stay, page_exit, action...）
         * @param {string} endpoint
         * @param {Object} payload
         * @param {boolean} useBeacon
         */
        track(endpoint, payload = {}, useBeacon = false) {
            this.sendData(endpoint, payload, useBeacon);
        }
        /***********************************************/

        startHeartbeat() {
            this.heartbeatTimer = setInterval(() => {
                if (this.hasSentExit) {
                    clearInterval(this.heartbeatTimer);
                    return;
                }
                const duration = Math.round((Date.now() - this.pageEnterTime) / 1000);
                this.sendData('page_stay', {
                    url: location.href,
                    duration
                });
            }, 180000);
        }

        setupExitHandlers() {
            const handleExit = () => {
                if (this.hasSentExit) return;

                let navType = '';
                const nav = performance.getEntriesByType('navigation')[0];
                if (nav) {
                    navType = nav.type;
                } else if (performance.navigation) {
                    switch (performance.navigation.type) {
                        case 1: navType = 'reload'; break;
                        case 2: navType = 'back_forward'; break;
                        default: navType = 'navigate'; break;
                    }
                }

                const isReload = navType === 'reload';
                const isSameOriginReferrer = document.referrer && document.referrer.startsWith(location.origin);

                if (isReload || isSameOriginReferrer) {
                    // 刷新 或 站内跳转
                    const duration = Math.round((Date.now() - this.pageEnterTime) / 1000);
                    this.sendData('page_stay', {
                        url: location.href,
                        duration
                    });
                } else {
                    // 真正关闭或跨域离开
                    this.sendPageExit();
                }
            };

            window.addEventListener('pagehide', handleExit);
            window.addEventListener('beforeunload', handleExit);

            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'hidden') {
                    const duration = Math.round((Date.now() - this.pageEnterTime) / 1000);
                    this.sendData('page_stay', {
                        url: location.href,
                        duration
                    });
                }
            });
        }

        sendPageExit() {
            if (this.hasSentExit) return;
            this.hasSentExit = true;
            if (this.heartbeatTimer) {
                clearInterval(this.heartbeatTimer);
                this.heartbeatTimer = null;
            }

            const duration = Math.round((Date.now() - this.pageEnterTime) / 1000);

            this.sendData('page_exit', {
                url: location.href,
                duration
            }, true); // ✅ 使用 sendBeacon
        }

        trackPageView() {
            this.sendData('pageview', {
                url: location.href,
                referrer: document.referrer,
                title: document.title
            });
        }

        trackUserActions() {
            // 自动捕获 点击 & 链接跳转
            document.addEventListener('click', (e) => {
                const target = e.target.closest('a, button, input, [data-track]');
                if (!target) return;

                const href = target.href || null;
                const isExternal = href && !href.startsWith(location.origin);
                const isLink = href && target.tagName.toLowerCase() === 'a';
                const targetAttr = target.getAttribute('target');

                const action = {
                    action_type: isExternal ? 'external_link' : 'click',
                    tag: target.tagName.toLowerCase(),
                    id: target.id || '',
                    title: (target.innerText || target.value || '').substring(0, 100),
                    url: href || '',
                    referrer: location.href
                };

                // 自动上报
                this.sendData('action', action);

                // 如果明确设置了 data-track="false"，则跳过埋点处理
                if (target.getAttribute('data-track') === 'false') {
                    return;
                }

                // 如果页面想自己处理跳转（preventDefault），保留原行为
                if (e.defaultPrevented) return;

                // 非新窗口的 a 链接，先上报 page_stay 再跳转（避免丢失）
                if (isLink && targetAttr !== '_blank') {
                    e.preventDefault();
                    const duration = Math.round((Date.now() - this.pageEnterTime) / 1000);
                    this.sendData('page_stay', {
                        url: location.href,
                        duration
                    });
                    // 用 setTimeout 微延迟以提升上报成功率（但不要太长）
                    setTimeout(() => {
                        window.location.href = href;
                    }, 80);
                }
            }, true); // 使用 capture phase 捕获更多事件
           
            // 表单 submit
            document.addEventListener('submit', (e) => {
                const form = e.target;
                this.sendData('action', {
                    action_type: 'submit',
                    tag: form.tagName.toLowerCase(),
                    id: form.id || '',
                    url: form.action || location.href
                });
            });
        }

        trackPromptSubmit() {
            const sendPromptBtn = document.getElementById('send-prompt');
            const promptInput = document.getElementById('prompt-input');
            if (!sendPromptBtn || !promptInput) return;

            sendPromptBtn.addEventListener('click', () => {
                const content = promptInput.value.trim();
                if (!content) return;

                this.sendData('action', {
                    action_type: 'prompt_submit',
                    tag: 'textarea',
                    id: 'prompt-input',
                    url: location.href,
                    input_text: content.substring(0, 200)
                });
            });
        }

        sendData(endpoint, data = {}, useBeacon = false) {
            // 基本字段
            data.visitor_uuid = this.visitorUuid;
            data.user_id = localStorage.getItem('_USER_ID') || window._USER_ID || 0;
            data.timestamp = Date.now();
            data.Nonce = this.getNonce();
            data.WebType = location.origin;

            // 签名准备（包含密钥）
            const dataForSign = { ...data, AppKey: this.AppKey, AppSecret: this.AppSecret };
            const sorted = Object.keys(dataForSign).sort().reduce((obj, k) => {
                obj[k] = dataForSign[k];
                return obj;
            }, {});
            const signStr = Object.entries(sorted).map(([k, v]) => `${k}=${v}`).join('&');
            const sign = md5(md5(signStr + this.SALT));
            data.sign = sign;

            // remove secrets from dataForSign just in case (不必要，但保持一致)
            delete dataForSign.AppKey;
            delete dataForSign.AppSecret;

            const url = `${this.apiBaseUrl}/${endpoint}`;

            try {
                if (useBeacon && navigator.sendBeacon) {
                    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
                    navigator.sendBeacon(url, blob);
                } else {
                    // 回退到 image get 方法，避免跨域 cors/预检
                    const body = new URLSearchParams(data).toString();
                    const img = new Image();
                    img.src = `${url}.gif?${body}`;
                }
            } catch (err) {
                // 容错：尽量不要抛出异常影响页面
                try {
                    const body = new URLSearchParams(data).toString();
                    const img = new Image();
                    img.src = `${url}.gif?${body}`;
                } catch (e) { /* ignore */ }
            }
        }

        getOrCreateVisitorUuid() {
            let uuid = this.getCookie('visitoruuid');
            if (uuid) return uuid;
            uuid = this.generateUuid();
            this.setCookie('visitoruuid', uuid, 365);
            return uuid;
        }

        generateUuid() {
            const hex = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).substring(1);
            return `${hex()}${hex()}-${hex()}-${hex()}-${hex()}-${hex()}${hex()}${hex()}`;
        }

        getNonce() {
            return Math.random().toString(36).substring(2, 15);
        }

        getCookie(name) {
            const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
            return match ? match[2] : null;
        }

        setCookie(name, value, days) {
            const expires = new Date(Date.now() + days * 86400000).toUTCString();
            document.cookie = `${name}=${value};expires=${expires};path=/`;
        }
    }

    // 单例并暴露到 window，方便手动调用
    const instance = new Tracker();
    window.tracker = instance;

    // Usage examples (在控制台或业务代码中调用):
    // window?.tracker?.trackAction('special_button_click', { id: 'btn-123', title: '付费按钮', url: location.href });
    // window.tracker.track('page_stay', { url: location.href, duration: 12 }, true); // 使用 beacon
})();
