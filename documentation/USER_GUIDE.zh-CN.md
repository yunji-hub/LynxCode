# 使用指南

[English](USER_GUIDE.md) | [README](../README.zh-CN.md)

## 启动与配置

执行 `npm install`，然后运行 `node exec-service/server.mjs`。另开终端运行 `npm run dev`，访问 `http://localhost:5198`。也可执行 `docker compose up -d --build`，访问 `http://localhost:8081`。

点击历史侧栏底部主题切换旁的地球按钮，在 ZH（中文）和 EN（英文）之间直接切换，默认中文，后续访问保留已选语言。点击设置图标，选择服务商、填写 API Key 并选择模型。Ollama、LMStudio、OpenAILike 需填写已运行服务的基础地址，OpenAI 兼容地址通常包含 `/v1`。模型可用性取决于接口及账号权限。

## 生成与编辑

描述页面、布局、文案语言及交互。例如：“创建响应式个人作品集，包含自我介绍、项目卡片和联系区域，使用中文和蓝色主题。”生成范围仅限 React + TypeScript + Vite 前端；服务端功能通过前端示例数据和客户端交互呈现。等待生成和依赖安装，检查终端错误。模型必须返回项目操作，单纯的文字说明不能创建可运行项目。

在工作台查看文件和预览，通过对话提出具体修改，或编辑源码后保存。可视化编辑作用于支持的预览元素。历史侧栏可返回已有项目，独立项目建议新建对话。通过界面提供的源码下载功能另存生成文件。

## 存储与隐私

模型配置存入 IndexedDB，并保留 localStorage 副本。对话和历史属于当前浏览器来源，改变域名、端口、浏览器或用户配置后可能看不到原有记录。清除站点数据会删除本地记录，没有账号云同步。本地存储不是加密密钥保险库。

模型请求会把对话及附图直接发送到配置的接口；项目文件和命令发送给执行服务。Docker 执行文件与浏览器历史是独立存储，保留 `exec-projects` 卷不会备份浏览器 IndexedDB。Electron 支持配置工作目录。请独立备份源码。

## 常见问题

| 现象 | 排查方法 |
| --- | --- |
| 模型报错或无输出 | 检查密钥、额度、模型 ID、接口地址、浏览器网络错误及 CORS；图片输入需模型支持。 |
| 终端无法连接 | `http://localhost:3001/health` 应返回 `{"status":"ok"}`，服务主机名需与前端一致。 |
| 安装失败 | 查看 npm 输出，检查软件源可达性、依赖版本及执行主机的网络代理。 |
| 预览空白 | 检查项目启动脚本、终端错误及 `5173–5182` 端口。 |
| 预览端口占满 | 关闭不用的预览，等待租约清理后重试。 |
| 语言选择丢失 | 允许 localStorage，并使用同一浏览器来源访问。 |

浏览器直连模型需要接口允许 CORS。本地模型地址指浏览器用户自己的机器。HTTPS 页面可能阻止 HTTP 接口的混合内容请求。

## 部署与开发

`npm run build` 生成 `dist/`，`npm run preview` 预览构建结果。托管服务需像现有 nginx 配置一样，将 `/chat/...` 等 SPA 路由回退到 `index.html`。构建后运行 `npm run electron`，或在 Vite 运行时启动 `npm run electron:dev`。仓库未提供安装包打包脚本。

Vite 显式读取 `.env.${NODE_ENV}`，对应文件必须存在。密钥应在界面配置，不要放入公开的 Vite 环境变量。执行服务接受 `PORT`（默认 `3001`）及 `PREVIEW_PORT_START`（默认 `5173`，连续十个端口）。浏览器目前固定调用 `http://<window.location.hostname>:3001`，改变服务端口还需同步调整调用方或转发配置。

Compose 暴露 `8081`、`3001` 和 `5173–5182`。执行服务运行项目命令且没有认证层，应在可信网络使用。公开多用户部署需增加认证、授权和执行隔离。HTTPS 部署还需适配执行及预览的 HTTP 地址。纯静态托管无法执行项目命令。

核心源码：`src/lib/llm.ts`（模型调用）、`src/lib/persistence/`（历史）、`src/components/workbench/`（编辑与预览）、`src/locales/`（翻译）、`exec-service/`（执行）、`electron/`（桌面）。

安装依赖后可执行 `npm run lint`、`npm test`、`npm run build`。独立 Node 测试使用 `node --test tests/generation-persistence.test.mjs exec-service/preview-leases.test.mjs`。修改翻译时检查双语界面、刷新后语言保留及窄屏布局。
