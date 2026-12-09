# User guide

[简体中文](USER_GUIDE.zh-CN.md) | [README](../README.md)

## Start and configure

Run `npm install`, then `node exec-service/server.mjs`. In another terminal run `npm run dev` and open `http://localhost:5198`. Alternatively run `docker compose up -d --build` and open `http://localhost:8081`.

Choose English or 简体中文 beside the theme toggle at the bottom of the history sidebar. The saved choice takes priority over browser language on future visits. Open the settings icon, select a provider, enter its API key and choose a model. For Ollama, LMStudio and OpenAILike, configure the running server's base URL; OpenAI-compatible URLs normally include `/v1`. Model availability depends on the endpoint and account.


Saving an API key fetches the provider model catalog. Use “Refresh models” to reload it, or enter a custom model ID directly. A missing key or failed request may leave the default list visible; listed models are not a guarantee of account access. Enable Ollama or LMStudio in provider settings and start the local server before fetching its installed models.

## Generate and edit

Describe the pages, layout, language and interactions. Example: “Create a responsive portfolio with an introduction, project cards and contact section. Use English text and a blue theme.” Generation is limited to React + TypeScript + Vite frontends; server features are represented by frontend sample data and client-side interactions. Wait for generation and dependency installation, checking terminal output for errors. The model must return project actions; plain explanatory text cannot create a runnable project.

Inspect files and the running preview in the workbench. Request focused changes through chat, or edit source files and save. Visual editing works on supported preview elements. Open the history sidebar to return to a project; use a new conversation for a separate project. Use the available source download control to keep a separate copy of generated files.

## Generate from reference images

Select, paste or drop PNG, JPEG, WebP or GIF images: up to 3 images, 5MB per image and 15MB total. Uploads preserve the original image data without lossy compression. Wait until reading completes before sending. Sending images without text uses a default reconstruction request.

Choose a model that supports image input. Specify the screen to reproduce, target viewport and any allowed changes. Generation emphasizes layout, text, colors, typography and spacing; prompt enhancement also receives the attached images. OpenAI image requests use high detail; image tasks retain the model's default reasoning behavior, with latency and usage depending on the provider.

References are visual inputs, not automatically available asset files in the generated project. Supply usable assets separately when exact photographic assets are required. Results depend on model capability, endpoint limits and image clarity; pixel-perfect reproduction is not guaranteed.

## Storage and privacy

Model configuration uses IndexedDB with localStorage copies. Conversations and project history are local to the browser origin; changing hostname, port, browser or profile may hide existing records. Clearing site data removes local records. There is no account-based synchronization. Local storage is not an encrypted secrets vault.

Model requests send conversation content and attached images directly to the configured endpoint. Commands and project files are sent to the execution service. Docker execution files and browser history are separate stores: retaining the `exec-projects` volume does not back up browser IndexedDB. Electron supports a configurable workspace directory. Keep independent source backups.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Model error or no output | API key, quota, model ID, base URL, browser network errors and CORS. Image input requires model support. |
| Terminal cannot connect | `http://localhost:3001/health` should return `{"status":"ok"}`. Service hostname must match the frontend hostname. |
| Installation fails | Read npm output; check registry access, dependency versions and the execution host's network/proxy. |
| Blank preview | Check project start scripts, terminal errors and ports `5173–5182`. |
| Preview ports busy | Close unused previews and allow lease cleanup before retrying. |
| Language resets | Allow localStorage and return to the same browser origin. |

Browser model requests require CORS support. Local model addresses refer to the browser user's machine. HTTPS pages can block HTTP endpoints as mixed content.

## Deployment and development

`npm run build` writes `dist/`; `npm run preview` previews the build. Hosting must provide SPA fallback to `index.html` for `/chat/...`, as the supplied nginx config does. Run `npm run electron` after building, or `npm run electron:dev` alongside Vite. Windows packaging configuration is in `electron-builder.yml`; `releases/prepare_windows.py` prepares a freshly built frontend for packaging. Existing installers are not automatically rebuilt when source changes.

Vite explicitly reads `.env.${NODE_ENV}`; keep the selected file present. Configure keys through the UI, never public Vite environment variables. The execution service accepts `PORT` (default `3001`) and `PREVIEW_PORT_START` (default `5173`, ten ports). Browser callers currently use `http://<window.location.hostname>:3001`, so changing the service port requires corresponding caller/routing changes.

Compose exposes `8081`, `3001` and `5173–5182`. The execution service runs project commands and has no authentication layer: use a trusted network. Public multi-user hosting needs authentication, authorization and execution isolation. HTTPS hosting also requires adapting execution and preview HTTP URLs. Static hosting alone cannot run project commands.

Core source: `src/lib/llm.ts` (model transport), `src/lib/persistence/` (history), `src/components/workbench/` (editor/preview), `src/locales/` (translations), `exec-service/` (execution) and `electron/` (desktop).

After installing dependencies, use `npm run lint`, `npm test`, `npm run build`. The separate Node suites run with `node --test tests/*.test.mjs exec-service/*.test.mjs`. Check both interface languages, refresh persistence and narrow layouts when changing translations.
