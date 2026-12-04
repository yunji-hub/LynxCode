import.meta.env = {"BASE_URL": "/", "DEV": true, "MODE": "development", "PROD": false, "SSR": false, "VITE_API_PROXY_URL": "http://localhost:8080", "VITE_API_WEBSOCKET_URL": "", "VITE_APP_KEY": "mock-app-key", "VITE_APP_SALT": "mock-salt", "VITE_APP_SECRET": "mock-app-secret", "VITE_BASE_LOCALES": "", "VITE_BASE_OSS_PREFFIX": "", "VITE_BASE_PREFIX": "/servers", "VITE_DEV_SERVER_URL": "http://localhost:5000/", "VITE_OSS_BFF": "/oss-service", "VITE_PAYPAL_BFF": "/pay-bff-service", "VITE_TOTAL_DATA_URL": "", "VITE_USERS_BFF": "/users-bff-service", "VITE_USER_NODE_ENV": "development", "VITE_WEBSITE_BFF": "/auto-website-bff"};import __buffer_polyfill from "/node_modules/.vite/deps/vite-plugin-node-polyfills_shims_buffer.js?v=467411ae"
globalThis.Buffer = globalThis.Buffer || __buffer_polyfill
import __global_polyfill from "/node_modules/.vite/deps/vite-plugin-node-polyfills_shims_global.js?v=467411ae"
globalThis.global = globalThis.global || __global_polyfill
import __process_polyfill from "/node_modules/.vite/deps/vite-plugin-node-polyfills_shims_process.js?v=467411ae"
globalThis.process = globalThis.process || __process_polyfill

import __vite__cjsImport3_react_jsxDevRuntime from "/node_modules/.vite/deps/react_jsx-dev-runtime.js?v=467411ae"; const jsxDEV = __vite__cjsImport3_react_jsxDevRuntime["jsxDEV"];
import __vite__cjsImport4_react from "/node_modules/.vite/deps/react.js?v=467411ae"; const useState = __vite__cjsImport4_react["useState"]; const useEffect = __vite__cjsImport4_react["useEffect"];
import { BrowserRouter, RouterProvider, useNavigate } from "/node_modules/.vite/deps/react-router-dom.js?v=467411ae";
import { ConfigProvider, theme as AntdTheme } from "/node_modules/.vite/deps/antd.js?v=467411ae";
import { useStore } from "/node_modules/.vite/deps/@nanostores_react.js?v=467411ae";
import i18n from "/src/locales/il8n.ts";
import { themeStore } from "/src/lib/stores/theme.ts";
import { router } from "/src/routes/index.tsx";
import __vite__cjsImport11_antd_locale_zh_CN from "/node_modules/.vite/deps/antd_locale_zh_CN.js?v=467411ae"; const zhCN = __vite__cjsImport11_antd_locale_zh_CN.__esModule ? __vite__cjsImport11_antd_locale_zh_CN.default : __vite__cjsImport11_antd_locale_zh_CN;
import __vite__cjsImport12_antd_locale_en_US from "/node_modules/.vite/deps/antd_locale_en_US.js?v=467411ae"; const enUS = __vite__cjsImport12_antd_locale_en_US.__esModule ? __vite__cjsImport12_antd_locale_en_US.default : __vite__cjsImport12_antd_locale_en_US;
import __vite__cjsImport13_antd_locale_ja_JP from "/node_modules/.vite/deps/antd_locale_ja_JP.js?v=467411ae"; const jaJP = __vite__cjsImport13_antd_locale_ja_JP.__esModule ? __vite__cjsImport13_antd_locale_ja_JP.default : __vite__cjsImport13_antd_locale_ja_JP;
import __vite__cjsImport14_antd_locale_ko_KR from "/node_modules/.vite/deps/antd_locale_ko_KR.js?v=467411ae"; const koKR = __vite__cjsImport14_antd_locale_ko_KR.__esModule ? __vite__cjsImport14_antd_locale_ko_KR.default : __vite__cjsImport14_antd_locale_ko_KR;
import { callbackInFlutterComponent } from "/src/utils/appRun.ts";
window.callbackInFlutterComponent = callbackInFlutterComponent;
import "/node_modules/@unocss/reset/tailwind-compat.css";
import "/__uno.css";
import "/node_modules/react-toastify/dist/ReactToastify.css";
import "/src/styles/index.scss";
import "/node_modules/@xterm/xterm/css/xterm.css";
import "/src/App.css";
if (import.meta.env.MODE === "production") {
  if (!(window.location.href.indexOf("test.lynx.example.com") > -1)) {
    import("/src/utils/track.js").then(() => {
    });
  }
}
function setTutorialKitTheme() {
  let theme = localStorage.getItem("kiwi_theme");
  if (!theme) {
    theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.querySelector("html")?.setAttribute("data-theme", theme);
}
function App() {
  const theme = useStore(themeStore);
  const [currentLocale, setCurrentLocale] = useState(
    import.meta.env.VITE_BASE_LOCALES === "locales" ? enUS : zhCN
  );
  useEffect(() => {
    setTutorialKitTheme();
  }, []);
  useEffect(() => {
    let locale;
    switch (i18n.language) {
      case "zh_CN":
        locale = zhCN;
        break;
      case "en_US":
        locale = enUS;
        break;
      case "ja_JP":
        locale = jaJP;
        break;
      case "ko_KR":
        locale = koKR;
        break;
      default:
        locale = import.meta.env.VITE_BASE_LOCALES === "locales" ? enUS : zhCN;
    }
    setCurrentLocale(locale);
  }, [i18n.language]);
  return /* @__PURE__ */ jsxDEV(
    ConfigProvider,
    {
      locale: currentLocale,
      theme: {
        token: {
          colorPrimary: "#2563eb"
        },
        algorithm: theme === "dark" ? AntdTheme.darkAlgorithm : AntdTheme.defaultAlgorithm
      },
      children: /* @__PURE__ */ jsxDEV(RouterProvider, { router }, void 0, false, {
        fileName: "G:/kiwitap/open_code/auto_website_html/src/App.tsx",
        lineNumber: 89,
        columnNumber: 7
      }, this)
    },
    void 0,
    false,
    {
      fileName: "G:/kiwitap/open_code/auto_website_html/src/App.tsx",
      lineNumber: 80,
      columnNumber: 5
    },
    this
  );
}
export default App;

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIkFwcC50c3giXSwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgdXNlU3RhdGUsIHVzZUVmZmVjdCB9IGZyb20gJ3JlYWN0JztcbmltcG9ydCB7IEJyb3dzZXJSb3V0ZXIsIFJvdXRlclByb3ZpZGVyLCB1c2VOYXZpZ2F0ZSB9IGZyb20gJ3JlYWN0LXJvdXRlci1kb20nO1xuaW1wb3J0IHsgQ29uZmlnUHJvdmlkZXIsIHRoZW1lIGFzIEFudGRUaGVtZSB9IGZyb20gJ2FudGQnO1xuaW1wb3J0IHsgdXNlU3RvcmUgfSBmcm9tICdAbmFub3N0b3Jlcy9yZWFjdCc7XG5cbmltcG9ydCBpMThuIGZyb20gJ34vbG9jYWxlcy9pbDhuJztcbmltcG9ydCB7IHRoZW1lU3RvcmUgfSBmcm9tICd+L2xpYi9zdG9yZXMvdGhlbWUnO1xuaW1wb3J0IHsgcm91dGVyIH0gZnJvbSAnfi9yb3V0ZXMnO1xuXG5pbXBvcnQgemhDTiBmcm9tICdhbnRkL2xvY2FsZS96aF9DTic7XG5pbXBvcnQgZW5VUyBmcm9tICdhbnRkL2xvY2FsZS9lbl9VUyc7XG5pbXBvcnQgamFKUCBmcm9tICdhbnRkL2xvY2FsZS9qYV9KUCc7XG5pbXBvcnQga29LUiBmcm9tICdhbnRkL2xvY2FsZS9rb19LUic7XG5cbmltcG9ydCB7IGNhbGxiYWNrSW5GbHV0dGVyQ29tcG9uZW50IH0gZnJvbSAnLi91dGlscy9hcHBSdW4nO1xuXG4vLyBAdHMtaWdub3JlXG53aW5kb3cuY2FsbGJhY2tJbkZsdXR0ZXJDb21wb25lbnQgPSBjYWxsYmFja0luRmx1dHRlckNvbXBvbmVudDtcblxuaW1wb3J0ICdAdW5vY3NzL3Jlc2V0L3RhaWx3aW5kLWNvbXBhdC5jc3MnO1xuaW1wb3J0ICd2aXJ0dWFsOnVuby5jc3MnO1xuaW1wb3J0ICdyZWFjdC10b2FzdGlmeS9kaXN0L1JlYWN0VG9hc3RpZnkuY3NzJztcbmltcG9ydCAnLi9zdHlsZXMvaW5kZXguc2Nzcyc7XG5pbXBvcnQgJ0B4dGVybS94dGVybS9jc3MveHRlcm0uY3NzJzsgXG5cbmltcG9ydCAnLi9BcHAuY3NzJztcblxuLy8g5LuF5Zyo55Sf5Lqn546v5aKD5Yqg6L295Z+L54K5IEpTXG5pZiAoaW1wb3J0Lm1ldGEuZW52Lk1PREUgPT09ICdwcm9kdWN0aW9uJykge1xuICBpZiAoISh3aW5kb3cubG9jYXRpb24uaHJlZi5pbmRleE9mKCd0ZXN0Lmx5bnguZXhhbXBsZS5jb20nKSA+IC0xKSkge1xuICAgIC8vIOWKqOaAgeWvvOWFpe+8iOW8guatpe+8jOS4jemYu+WhnuS4u+e6v+eoi++8iVxuICAgIGltcG9ydCgnfi91dGlscy90cmFjay5qcycpLnRoZW4oKCkgPT4ge1xuICAgIH0pO1xuICB9XG59XG4vLyBpbXBvcnQgJ34vdXRpbHMvdHJhY2suanMnO1xuLy8gaW1wb3J0ICd+L3V0aWxzL3dhdGVybWFyay5qcyc7XG5cbmZ1bmN0aW9uIHNldFR1dG9yaWFsS2l0VGhlbWUoKSB7XG4gIGxldCB0aGVtZSA9IGxvY2FsU3RvcmFnZS5nZXRJdGVtKCdraXdpX3RoZW1lJyk7XG4gIGlmICghdGhlbWUpIHtcbiAgICB0aGVtZSA9IHdpbmRvdy5tYXRjaE1lZGlhKCcocHJlZmVycy1jb2xvci1zY2hlbWU6IGRhcmspJykubWF0Y2hlcyA/ICdkYXJrJyA6ICdsaWdodCc7XG4gIH1cbiAgZG9jdW1lbnQucXVlcnlTZWxlY3RvcignaHRtbCcpPy5zZXRBdHRyaWJ1dGUoJ2RhdGEtdGhlbWUnLCB0aGVtZSk7XG59XG5cbmZ1bmN0aW9uIEFwcCgpIHtcbiAgY29uc3QgdGhlbWUgPSB1c2VTdG9yZSh0aGVtZVN0b3JlKTtcblxuICBjb25zdCBbY3VycmVudExvY2FsZSwgc2V0Q3VycmVudExvY2FsZV0gPSB1c2VTdGF0ZTxhbnk+KFxuICAgIGltcG9ydC5tZXRhLmVudi5WSVRFX0JBU0VfTE9DQUxFUyA9PT0gJ2xvY2FsZXMnID8gZW5VUyA6IHpoQ04sXG4gICk7XG5cbiAgdXNlRWZmZWN0KCgpID0+IHtcbiAgICBzZXRUdXRvcmlhbEtpdFRoZW1lKCk7XG4gIH0sIFtdKTtcblxuICB1c2VFZmZlY3QoKCkgPT4ge1xuICAgIGxldCBsb2NhbGU6IGFueTtcbiAgICBzd2l0Y2ggKGkxOG4ubGFuZ3VhZ2UpIHtcbiAgICAgIGNhc2UgJ3poX0NOJzpcbiAgICAgICAgbG9jYWxlID0gemhDTjtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICdlbl9VUyc6XG4gICAgICAgIGxvY2FsZSA9IGVuVVM7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAnamFfSlAnOlxuICAgICAgICBsb2NhbGUgPSBqYUpQO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ2tvX0tSJzpcbiAgICAgICAgbG9jYWxlID0ga29LUjtcbiAgICAgICAgYnJlYWs7XG4gICAgICBkZWZhdWx0OlxuICAgICAgICBsb2NhbGUgPSBpbXBvcnQubWV0YS5lbnYuVklURV9CQVNFX0xPQ0FMRVMgPT09ICdsb2NhbGVzJyA/IGVuVVMgOiB6aENOO1xuICAgIH1cbiAgICBzZXRDdXJyZW50TG9jYWxlKGxvY2FsZSk7XG4gIH0sIFtpMThuLmxhbmd1YWdlXSk7XG5cbiAgcmV0dXJuIChcbiAgICA8Q29uZmlnUHJvdmlkZXJcbiAgICAgIGxvY2FsZT17Y3VycmVudExvY2FsZX1cbiAgICAgIHRoZW1lPXt7XG4gICAgICAgIHRva2VuOiB7XG4gICAgICAgICAgY29sb3JQcmltYXJ5OiAnIzI1NjNlYicsXG4gICAgICAgIH0sXG4gICAgICAgIGFsZ29yaXRobTogdGhlbWUgPT09ICdkYXJrJyA/IEFudGRUaGVtZS5kYXJrQWxnb3JpdGhtIDogQW50ZFRoZW1lLmRlZmF1bHRBbGdvcml0aG0sXG4gICAgICB9fVxuICAgID5cbiAgICAgIDxSb3V0ZXJQcm92aWRlciByb3V0ZXI9e3JvdXRlcn0+PC9Sb3V0ZXJQcm92aWRlcj5cbiAgICA8L0NvbmZpZ1Byb3ZpZGVyPlxuICApO1xufVxuXG5leHBvcnQgZGVmYXVsdCBBcHA7XG4iXSwibWFwcGluZ3MiOiI7Ozs7Ozs7QUF3Rk07QUF4Rk4sU0FBUyxVQUFVLGlCQUFpQjtBQUNwQyxTQUFTLGVBQWUsZ0JBQWdCLG1CQUFtQjtBQUMzRCxTQUFTLGdCQUFnQixTQUFTLGlCQUFpQjtBQUNuRCxTQUFTLGdCQUFnQjtBQUV6QixPQUFPLFVBQVU7QUFDakIsU0FBUyxrQkFBa0I7QUFDM0IsU0FBUyxjQUFjO0FBRXZCLE9BQU8sVUFBVTtBQUNqQixPQUFPLFVBQVU7QUFDakIsT0FBTyxVQUFVO0FBQ2pCLE9BQU8sVUFBVTtBQUVqQixTQUFTLGtDQUFrQztBQUczQyxPQUFPLDZCQUE2QjtBQUVwQyxPQUFPO0FBQ1AsT0FBTztBQUNQLE9BQU87QUFDUCxPQUFPO0FBQ1AsT0FBTztBQUVQLE9BQU87QUFHUCxJQUFJLFlBQVksSUFBSSxTQUFTLGNBQWM7QUFDekMsTUFBSSxFQUFFLE9BQU8sU0FBUyxLQUFLLFFBQVEsdUJBQXVCLElBQUksS0FBSztBQUVqRSxXQUFPLGtCQUFrQixFQUFFLEtBQUssTUFBTTtBQUFBLElBQ3RDLENBQUM7QUFBQSxFQUNIO0FBQ0Y7QUFJQSxTQUFTLHNCQUFzQjtBQUM3QixNQUFJLFFBQVEsYUFBYSxRQUFRLFlBQVk7QUFDN0MsTUFBSSxDQUFDLE9BQU87QUFDVixZQUFRLE9BQU8sV0FBVyw4QkFBOEIsRUFBRSxVQUFVLFNBQVM7QUFBQSxFQUMvRTtBQUNBLFdBQVMsY0FBYyxNQUFNLEdBQUcsYUFBYSxjQUFjLEtBQUs7QUFDbEU7QUFFQSxTQUFTLE1BQU07QUFDYixRQUFNLFFBQVEsU0FBUyxVQUFVO0FBRWpDLFFBQU0sQ0FBQyxlQUFlLGdCQUFnQixJQUFJO0FBQUEsSUFDeEMsWUFBWSxJQUFJLHNCQUFzQixZQUFZLE9BQU87QUFBQSxFQUMzRDtBQUVBLFlBQVUsTUFBTTtBQUNkLHdCQUFvQjtBQUFBLEVBQ3RCLEdBQUcsQ0FBQyxDQUFDO0FBRUwsWUFBVSxNQUFNO0FBQ2QsUUFBSTtBQUNKLFlBQVEsS0FBSyxVQUFVO0FBQUEsTUFDckIsS0FBSztBQUNILGlCQUFTO0FBQ1Q7QUFBQSxNQUNGLEtBQUs7QUFDSCxpQkFBUztBQUNUO0FBQUEsTUFDRixLQUFLO0FBQ0gsaUJBQVM7QUFDVDtBQUFBLE1BQ0YsS0FBSztBQUNILGlCQUFTO0FBQ1Q7QUFBQSxNQUNGO0FBQ0UsaUJBQVMsWUFBWSxJQUFJLHNCQUFzQixZQUFZLE9BQU87QUFBQSxJQUN0RTtBQUNBLHFCQUFpQixNQUFNO0FBQUEsRUFDekIsR0FBRyxDQUFDLEtBQUssUUFBUSxDQUFDO0FBRWxCLFNBQ0U7QUFBQSxJQUFDO0FBQUE7QUFBQSxNQUNDLFFBQVE7QUFBQSxNQUNSLE9BQU87QUFBQSxRQUNMLE9BQU87QUFBQSxVQUNMLGNBQWM7QUFBQSxRQUNoQjtBQUFBLFFBQ0EsV0FBVyxVQUFVLFNBQVMsVUFBVSxnQkFBZ0IsVUFBVTtBQUFBLE1BQ3BFO0FBQUEsTUFFQSxpQ0FBQyxrQkFBZSxVQUFoQjtBQUFBO0FBQUE7QUFBQTtBQUFBLGFBQWdDO0FBQUE7QUFBQSxJQVRsQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFVQTtBQUVKO0FBRUEsZUFBZTsiLCJuYW1lcyI6W119