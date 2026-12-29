# AI Website Builder

Online demo: [https://chat.lynxcode.cn](https://chat.lynxcode.cn)

[中文文档](./README.zh-CN.md)

Windows x64, macOS Intel and Apple Silicon installers are available from [GitHub Releases](https://github.com/yunji-hub/LynxCode/releases).

An AI-powered website/app generation platform frontend, featuring a visual editor, online terminal, project management, and an AI chat workbench.

> Self-hosted edition with 14 model provider adapters. No account or membership backend is required. Running browser terminal commands and project previews requires the included execution service. Legacy cloud APIs contain compatibility placeholders; hosted publishing and native app packaging are not supplied as working services.

## Documentation and language

- [User guide, deployment and troubleshooting](documentation/USER_GUIDE.md)
- [中文使用、部署与故障排查指南](documentation/USER_GUIDE.zh-CN.md)

Click the globe button beside the theme toggle at the bottom of the history sidebar to switch languages. **ZH** means Chinese and **EN** means English. Chinese is the default; your choice persists across refreshes.

## Features

- AI chat workbench (bring your own model)
- Visual editor (CodeMirror editing, preview)
- Online terminal (xterm)
- Project management and history (local IndexedDB)
- App / mini-program generation
- Model provider settings (14 providers, API keys stored locally)

## Tech Stack

- [React 18](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) + [Vite](https://vitejs.dev/)
- [Ant Design](https://ant.design/) + [UnoCSS](https://unocss.dev/)
- [nanostores](https://github.com/nanostores/nanostores) state management
- [CodeMirror](https://codemirror.net/) + [xterm.js](https://xtermjs.org/)

## Configure your model

Open **Settings → Providers** in the app, then:

1. Pick a provider (OpenAI, Anthropic, Google, OpenRouter, Deepseek, Mistral, xAI, Groq, Together, Cohere, HuggingFace, Ollama, LMStudio, OpenAILike).
2. Enter its API key (stored locally in your browser).
3. Select a model.

Saving an API key fetches the provider model catalog. Use “Refresh models” to reload it, or enter a custom model ID directly. A missing key or failed request may leave the default list visible; listed models are not a guarantee of account access. Enable Ollama or LMStudio in provider settings and start the local server before fetching its installed models.

See [reference-image generation](documentation/USER_GUIDE.md#generate-from-reference-images) for upload limits and fidelity guidance.

API keys and model settings are persisted in IndexedDB with localStorage copies. Model requests send conversation content and attached images directly to the configured endpoint; project commands and files are sent to the execution service. Browser storage is not an encrypted secrets vault. Model availability, image support and browser CORS access depend on the endpoint.

## Quick Start (Local Development)

Requirements: Node.js >= 18.18.

```bash
npm install

# 1. Start the local npm execution service (for the terminal)
node exec-service/server.mjs

# 2. In another terminal, start the dev server
npm run dev
```

The dev server runs at `http://localhost:5198`. The in-app terminal's `npm` commands run through the local execution service at `http://localhost:3001`.

## Build

```bash
npm run build
```

The build output is in `dist/`.

## Docker One-Click Deploy

```bash
docker compose up -d --build
```

| Service | URL | Description |
| --- | --- | --- |
| Frontend | http://localhost:8081 | nginx-hosted static build |
| Exec service | http://localhost:3001 | Local npm execution (terminal) |

Generated project previews use ports `5173–5182`. Compose persists execution files in the `exec-projects` volume; browser history is separate. The execution service runs project commands and has no authentication layer. Use this configuration on a trusted network; public hosting requires authentication and execution isolation. HTTPS hosting also requires adapting the HTTP execution and preview URLs.

## Desktop and development

After building, run `npm run electron`; for development run `npm run electron:dev` alongside Vite. Windows installer preparation is documented in `releases/prepare_windows.py` and `electron-builder.yml`. Docker builds use Node.js 20.

Checks after installing dependencies: `npm run lint`, `npm test`, `npm run build`. Standalone Node tests: `node --test tests/generation-persistence.test.mjs exec-service/preview-leases.test.mjs`.

Contributions should include reproduction steps or validation results, remove secrets from logs, and update both Chinese and English documentation and UI translations.

## License

**License: Apache-2.0 + Trademark Notice.** Software is licensed under [Apache License 2.0](./LICENSE). Project names and logos are subject to the separate [Trademark Notice](./TRADEMARKS.md), which adds no restrictions to the software license. See [NOTICE](./NOTICE) for attribution. Third-party components retain their respective licenses.
