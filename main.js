import __buffer_polyfill from "/node_modules/.vite/deps/vite-plugin-node-polyfills_shims_buffer.js?v=467411ae"
globalThis.Buffer = globalThis.Buffer || __buffer_polyfill
import __global_polyfill from "/node_modules/.vite/deps/vite-plugin-node-polyfills_shims_global.js?v=467411ae"
globalThis.global = globalThis.global || __global_polyfill
import __process_polyfill from "/node_modules/.vite/deps/vite-plugin-node-polyfills_shims_process.js?v=467411ae"
globalThis.process = globalThis.process || __process_polyfill

import __vite__cjsImport3_react_jsxDevRuntime from "/node_modules/.vite/deps/react_jsx-dev-runtime.js?v=467411ae"; const jsxDEV = __vite__cjsImport3_react_jsxDevRuntime["jsxDEV"];
import __vite__cjsImport4_reactDom_client from "/node_modules/.vite/deps/react-dom_client.js?v=467411ae"; const createRoot = __vite__cjsImport4_reactDom_client["createRoot"];
import App from "/src/App.tsx";
import "/src/locales/il8n.ts";
import { hydrateLlmConfig } from "/src/lib/stores/llmConfig.ts";
import { hydrateWorkspaceDir } from "/src/lib/stores/workspaceDir.ts";
Promise.all([
  hydrateLlmConfig().catch(() => {
  }),
  hydrateWorkspaceDir().catch(() => {
  })
]).finally(() => {
  const root = createRoot(document.getElementById("root"));
  root.render(/* @__PURE__ */ jsxDEV(App, {}, void 0, false, {
    fileName: "G:/kiwitap/open_code/auto_website_html/src/main.tsx",
    lineNumber: 22,
    columnNumber: 15
  }, this));
});

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIm1haW4udHN4Il0sInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IGNyZWF0ZVJvb3QgfSBmcm9tICdyZWFjdC1kb20vY2xpZW50JztcbmltcG9ydCBBcHAgZnJvbSAnLi9BcHAnO1xuXG5pbXBvcnQgJ34vbG9jYWxlcy9pbDhuJztcbmltcG9ydCB7IGh5ZHJhdGVMbG1Db25maWcgfSBmcm9tICd+L2xpYi9zdG9yZXMvbGxtQ29uZmlnJztcbmltcG9ydCB7IGh5ZHJhdGVXb3Jrc3BhY2VEaXIgfSBmcm9tICd+L2xpYi9zdG9yZXMvd29ya3NwYWNlRGlyJztcblxuLypcbiAqIOacrOWcsOmFjee9ru+8iOaooeWeiyBBUEkgS2V5IC8g5o6l5Y+j5Zyw5Z2AIC8g5b2T5YmN5qih5Z6LIC8g5bel5L2c55uu5b2V77yJ5LulIEluZGV4ZWREQiDkuLrkuLvlrZjlgqjvvIxcbiAqIOmmluWxj+a4suafk+WJjeWFiOmihOeDreWIsOWGheWtmOe8k+WtmO+8jOmBv+WFjeWIt+aWsOWQjuivu+WIsOepuumFjee9ruOAglxuICovXG5Qcm9taXNlLmFsbChbXG4gIGh5ZHJhdGVMbG1Db25maWcoKS5jYXRjaCgoKSA9PiB7XG4gICAgLyog5aSx6LSl5pe26Ieq5Yqo6ZmN57qn5Li6IGxvY2FsU3RvcmFnZSDliJ3lp4vljJbnu5PmnpwgKi9cbiAgfSksXG4gIGh5ZHJhdGVXb3Jrc3BhY2VEaXIoKS5jYXRjaCgoKSA9PiB7XG4gICAgLyog5aSx6LSl5pe26Ieq5Yqo6ZmN57qn5Li6IGxvY2FsU3RvcmFnZSDliJ3lp4vljJbnu5PmnpwgKi9cbiAgfSksXG5dKS5maW5hbGx5KCgpID0+IHtcbiAgY29uc3Qgcm9vdCA9IGNyZWF0ZVJvb3QoZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3Jvb3QnKSEpO1xuXG4gIHJvb3QucmVuZGVyKDxBcHAgLz4pO1xufSk7XG4iXSwibWFwcGluZ3MiOiI7Ozs7Ozs7QUFxQmM7QUFyQmQsU0FBUyxrQkFBa0I7QUFDM0IsT0FBTyxTQUFTO0FBRWhCLE9BQU87QUFDUCxTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLDJCQUEyQjtBQU1wQyxRQUFRLElBQUk7QUFBQSxFQUNWLGlCQUFpQixFQUFFLE1BQU0sTUFBTTtBQUFBLEVBRS9CLENBQUM7QUFBQSxFQUNELG9CQUFvQixFQUFFLE1BQU0sTUFBTTtBQUFBLEVBRWxDLENBQUM7QUFDSCxDQUFDLEVBQUUsUUFBUSxNQUFNO0FBQ2YsUUFBTSxPQUFPLFdBQVcsU0FBUyxlQUFlLE1BQU0sQ0FBRTtBQUV4RCxPQUFLLE9BQU8sdUJBQUMsU0FBRDtBQUFBO0FBQUE7QUFBQTtBQUFBLFNBQUssQ0FBRTtBQUNyQixDQUFDOyIsIm5hbWVzIjpbXX0=