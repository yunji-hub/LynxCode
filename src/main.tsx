import { createRoot } from 'react-dom/client';
import App from './App';
import './lib/telemetry';

import '~/locales/il8n';
import { hydrateLlmConfig } from '~/lib/stores/llmConfig';
import { hydrateWorkspaceDir } from '~/lib/stores/workspaceDir';

/*
 * 本地配置（模型 API Key / 接口地址 / 当前模型 / 工作目录）以 IndexedDB 为主存储，
 * 首屏渲染前先预热到内存缓存，避免刷新后读到空配置。
 */
Promise.all([
  hydrateLlmConfig().catch(() => {
    /* 失败时自动降级为 localStorage 初始化结果 */
  }),
  hydrateWorkspaceDir().catch(() => {
    /* 失败时自动降级为 localStorage 初始化结果 */
  }),
]).finally(() => {
  const root = createRoot(document.getElementById('root')!);

  root.render(<App />);
});
