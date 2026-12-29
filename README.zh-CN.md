# LynxCode / AI 建站平台

在线体验：[https://chat.lynxcode.cn](https://chat.lynxcode.cn)

Windows x64、macOS Intel 和 Apple Silicon 安装包：[GitHub Releases](https://github.com/yunji-hub/LynxCode/releases)。

[English](./README.md)

一个基于 AI 的网站/应用生成平台前端，内置可视化编辑器、在线终端、项目管理与 AI 对话工作台。

> 自托管开源版，提供 14 个模型服务商适配器，无需账号或会员后端。浏览器终端命令和项目预览需要附带的执行服务。旧云端接口包含兼容占位实现，云端发布和原生应用打包不属于本仓库提供的可用服务。

## 文档与界面语言

- [使用、部署与故障排查指南](documentation/USER_GUIDE.zh-CN.md)
- [English user guide, deployment and troubleshooting](documentation/USER_GUIDE.md)

点击历史侧栏底部主题切换旁的地球按钮即可切换语言，**ZH** 表示中文，**EN** 表示英文。默认中文，刷新后保留用户选择。

## 功能特性

- AI 对话工作台（自带模型）
- 可视化编辑器（CodeMirror 代码编辑、预览）
- 在线终端（xterm）
- 项目管理与历史记录（本地 IndexedDB）
- 应用/小程序生成
- 模型服务商设置（14 家，API Key 存本地）

## 技术栈

- [React 18](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) + [Vite](https://vitejs.dev/)
- [Ant Design](https://ant.design/) + [UnoCSS](https://unocss.dev/)
- [nanostores](https://github.com/nanostores/nanostores) 状态管理
- [CodeMirror](https://codemirror.net/) + [xterm.js](https://xtermjs.org/)

## 配置模型

在应用内打开 **设置 → Providers**，然后：

1. 选择服务商（OpenAI、Anthropic、Google、OpenRouter、Deepseek、Mistral、xAI、Groq、Together、Cohere、HuggingFace、Ollama、LMStudio、OpenAILike）。
2. 填入该服务商的 API Key（仅存浏览器本地）。
3. 选择模型。

保存 API Key 后会自动读取服务商模型目录；可点击“刷新模型列表”重新获取，也可直接填写“自定义模型 ID”。请求失败或未配置密钥时可能显示默认列表，列表不代表账号一定有调用权限。Ollama、LMStudio 需要先在服务商设置中启用并启动本地服务。

参考图上传限制与还原说明见[使用指南](documentation/USER_GUIDE.zh-CN.md)。

API Key 和模型配置保存在 IndexedDB，并保留 localStorage 副本。模型请求直接向配置的接口发送对话及附图；项目命令和文件会发给执行服务。浏览器存储不是加密密钥保险库。模型可用性、图片支持及浏览器 CORS 访问取决于实际接口。

## 快速开始（本地开发）

环境要求：Node.js >= 18.18。

```bash
npm install

# 1. 启动本地 npm 执行服务（供终端使用）
node exec-service/server.mjs

# 2. 另开一个终端，启动前端开发服务
npm run dev
```

开发服务默认运行在 `http://localhost:5198`。应用内终端的 `npm` 命令通过本地执行服务（`http://localhost:3001`）运行。

## 构建

```bash
npm run build
```

构建产物在 `dist/` 目录。

## Docker 一键部署

```bash
docker compose up -d --build
```

| 服务 | 地址 | 说明 |
| --- | --- | --- |
| 前端 | http://localhost:8081 | nginx 托管静态构建产物 |
| 执行服务 | http://localhost:3001 | 本地 npm 执行（终端） |

生成项目预览使用 `5173–5182` 端口。Compose 将执行文件保存在 `exec-projects` 卷，浏览器历史独立存储。执行服务会运行项目命令且没有认证层，请在可信网络使用；公开托管需要认证及执行隔离。HTTPS 部署还需适配执行和预览的 HTTP 地址。

## 桌面与开发

构建后执行 `npm run electron`；开发时在 Vite 运行期间执行 `npm run electron:dev`。Windows 安装包准备脚本见 `releases/prepare_windows.py`，打包配置见 `electron-builder.yml`。Docker 构建使用 Node.js 20。

安装依赖后的检查命令：`npm run lint`、`npm test`、`npm run build`。独立 Node 测试：`node --test tests/generation-persistence.test.mjs exec-service/preview-leases.test.mjs`。

贡献时请提供复现步骤或验证结果，移除日志密钥，并同步更新中英文文档及界面翻译。

## License

**License：Apache-2.0 + 商标声明。** 软件代码采用 [Apache License 2.0](./LICENSE)。项目名称和 Logo 的使用见独立的[商标声明](./TRADEMARKS.md)，不增加代码许可限制。版权归属见 [NOTICE](./NOTICE)，第三方组件继续遵循各自许可。
