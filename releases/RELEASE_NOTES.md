# AI Website Builder v0.1.0 — Draft / 发布草稿

## English

Self-hosted AI website generation with your own model credentials.

- Chinese and English interfaces with persistent language selection.
- Localized starter examples, complete prompts and confirmation before replacing existing input.
- English and Chinese README and user guides covering setup, deployment and troubleshooting.
- Repair explanations and action titles follow interface language; new project titles follow project generation language. Existing project titles remain unchanged.
- Missing relative imports trigger bounded requests for missing files, including entry components and stylesheets.
- File write failures report failure rather than success; improved project file and startup-command persistence.

### Downloads

- `ai-website-builder-v0.1.0-source.zip`: committed repository source. Node.js >=18.18 and npm required for local development. Docker builds use Node.js 20. Run `docker compose up -d --build` for the supplied deployment.
- `ai-website-builder-v0.1.0-web.zip`: prebuilt static frontend, nginx example, execution-service source and run instructions. The frontend alone cannot execute project commands. The execution service installs its parser dependency separately or through its Dockerfile.
- `SHA256SUMS.txt`: SHA-256 checksums for both archives.
- `release-manifest.json`: source commit, build image and validation provenance.

The execution service runs project commands without built-in authentication. Use the supplied deployment in a trusted environment. Public hosting needs authentication and execution isolation. HTTPS hosting requires adapting HTTP execution and preview URLs. Model availability and browser CORS access depend on the configured endpoint. A Windows x64 test installer is prepared separately as LynxCode-windows-x64-setup-0.1.0.exe.

Validation: production frontend build and 25 Node regression tests. Release preparation does not validate credentials or every external model provider.

## 中文

使用自有模型配置的自托管 AI 建站工作台。

- 中英文界面，语言选择持久保存。
- 快捷示例及完整提示词随语言切换，替换已有输入前需确认。
- 中英文 README 和使用指南，覆盖安装、部署与故障排查。
- 修复说明和操作标题跟随界面语言，新项目标题跟随项目生成语言，已有标题不变。
- 检测缺失的相对导入，并在有限次数内要求模型补齐入口组件、样式等文件。
- 文件写入失败不再显示成功，完善项目文件和启动命令持久化。

### 下载

- `ai-website-builder-v0.1.0-source.zip`：Git 提交源码。本地开发需要 Node.js >=18.18 和 npm；Docker 使用 Node.js 20。可执行 `docker compose up -d --build` 部署。
- `ai-website-builder-v0.1.0-web.zip`：预构建前端、nginx 示例、执行服务源码及运行说明。仅静态前端不能执行项目命令；执行服务需单独安装解析器依赖，或使用其 Dockerfile。
- `SHA256SUMS.txt`：两个归档包的 SHA-256 校验值。
- `release-manifest.json`：源码提交、构建镜像及验证来源。

执行服务运行项目命令且没有内置认证，现有部署适用于可信环境。公网托管需认证和执行隔离；HTTPS 部署需适配执行及预览的 HTTP 地址。模型可用性与 CORS 取决于接口。另提供 Windows x64 测试安装包 LynxCode-windows-x64-setup-0.1.0.exe。

验证：前端生产构建及 25 项 Node 回归测试。发布准备不代表已验证所有外部模型或账号配置。
