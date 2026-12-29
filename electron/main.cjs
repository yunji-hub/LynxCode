/**
 * Electron 主进程（CommonJS）
 * - 通过自定义 app:// 协议加载 dist（解决 file:// 下 ES module 的 CORS 问题）
 * - IPC：工作目录选择 / 写文件 / 执行 npm 命令（流式输出）
 */
const { app, BrowserWindow, ipcMain, dialog, protocol, net, Menu, nativeTheme, shell, powerMonitor } = require('electron');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs').promises;
const path = require('node:path');
const os = require('node:os');
const { runtimeText, setLanguage } = require('./runtime-language.cjs');
ipcMain.on('app:language', (event, language) => {
  if (mainWindow && event.sender === mainWindow.webContents && event.senderFrame === mainWindow.webContents.mainFrame) setLanguage(language);
});
const { runStreamingCommand } = require('./command-runtime.cjs');
const { fetchModelCatalog } = require('./model-catalog.cjs');

// The test installer carries its own Node/npm; generated projects need no system install.
if (app.isPackaged) {
  const runtimeDir = path.join(process.resourcesPath, 'runtime');
  process.env.PATH = `${runtimeDir}${path.delimiter}${process.env.PATH || ''}`;
  // Preserve the test install's existing settings and history after the display-name change.
  app.setPath('userData', path.join(app.getPath('appData'), 'Lynx AI Website Builder'));
}

const production = app.isPackaged || process.env.NODE_ENV === 'production';

let telemetry;
function telemetryFailure(stage) {
 try {
  const logFs=require('node:fs'),folder=app.getPath('userData');
  logFs.mkdirSync(folder,{recursive:true});
  const file=require('node:path').join(folder,'open-core-diagnostics.log');
  if(logFs.existsSync(file)&&logFs.statSync(file).size>65536)logFs.writeFileSync(file,'');
  logFs.appendFileSync(file,JSON.stringify({time:new Date().toISOString(),stage,result:'failed'})+'\n',{mode:0o600});
 } catch {}
}
const diagnostic = (type, error, fallback = 'unknown') => {
  try {
    const text = String(error?.message || error?.code || '').slice(0,4096);
    const kind = /\b401\b/.test(text) ? 'auth' : /\b429\b/.test(text) ? 'rate_limit' : /\b402\b/.test(text) ? 'quota' : /\b5\d\d\b/.test(text) ? 'unavailable' : /ENOSPC|quotaexceeded|disk.*full/i.test(text) ? 'disk_full' : /EACCES|EPERM|403/i.test(text) ? 'permission' : /timeout|ETIMEDOUT/i.test(text) ? 'timeout' : /network|fetch|ECONN|ENOTFOUND/i.test(text) ? 'network' : fallback;
    telemetry?.error(type, kind);
  } catch {}
};
let mainWindow = null;
let workingDir = '';
let currentChild = null;

async function stopCurrentCommand() {
  const child = currentChild;
  currentChild = null;
  if (!child || child.exitCode !== null || !child.pid) return;
  if (process.platform === 'win32') {
    // npm runs behind cmd.exe; stopping only cmd leaves the preview server alive.
    await new Promise(resolve => {
      const killer = spawn('taskkill.exe', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
      killer.once('error', resolve);
      killer.once('close', resolve);
    });
  } else {
    try { child.kill('SIGKILL'); } catch { /* already stopped */ }
  }
}

const defaultWorkingDir = () => path.join(os.homedir(), 'kiwitap-projects');

// 必须在 app ready 之前注册
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

async function loadConfig() {
  try {
    const cfgPath = path.join(app.getPath('userData'), 'config.json');
    const raw = await fs.readFile(cfgPath, 'utf8');
    workingDir = JSON.parse(raw).workingDir || '';
  } catch {
    workingDir = '';
  }
}

async function saveConfig() {
  try {
    const cfgPath = path.join(app.getPath('userData'), 'config.json');
    await fs.mkdir(path.dirname(cfgPath), { recursive: true });
    await fs.writeFile(cfgPath, JSON.stringify({ workingDir }), 'utf8');
  } catch (err) {
    diagnostic('storage',err,'write_failed');
    console.error('save config failed', err);
  }
}

function projectDirOf(siteUUID) {
  const root = workingDir || defaultWorkingDir();
  return path.join(root, String(siteUUID || 'untitled'));
}

/**
 * 将相对子目录解析到项目目录内部，防止跳出项目目录。
 * cwd 为空 / '.' / './' 时直接返回项目根目录。
 */
function resolveRunDir(projectDir, cwd) {
  const base = path.resolve(projectDir);
  let rel = String(cwd || '').trim();

  if (!rel || rel === '.' || rel === './') return base;

  // 去掉开头的 ./ 与斜杠，统一分隔符
  rel = rel.replace(/^[.][/\\]+/, '').replace(/^[/\\]+/, '').replace(/[\\/]+$/, '');

  if (!rel) return base;

  const target = path.resolve(base, rel);

  // 必须位于项目目录内部
  if (target !== base && !target.startsWith(base + path.sep)) return base;

  return target;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    icon: process.platform === 'darwin' ? path.join(__dirname, 'build', 'icon.png') : app.isPackaged ? path.join(process.resourcesPath, 'app-icon.ico') : path.join(__dirname, 'build', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  try {telemetry?.start(mainWindow);} catch {telemetryFailure('initialize_window');}

  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5198';

  /*
   * 这里不能用 app.isPackaged 判断：某些运行环境下 isPackaged 为 true，
   * 会导致开发模式错误地加载 app:// 的旧构建产物，源码修改不生效。
   */
  if (!production) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadURL('app://localhost/');
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Wait for the renderer's final IndexedDB transaction before destroying its
  // context. pagehide alone cannot guarantee an async history save completes.
  const window = mainWindow;
  let allowClose = false;
  let savingBeforeClose = false;
  window.on('close', event => {
    if (allowClose || window.webContents.isDestroyed() || window.webContents.isCrashed()) return;
    event.preventDefault();
    if (savingBeforeClose) return;
    savingBeforeClose = true;
    let timer;
    Promise.race([
      window.webContents.executeJavaScript('window.__lynxFlushHistory ? window.__lynxFlushHistory() : undefined'),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(runtimeText('保存仍未完成，请稍后重试。', 'Saving has not finished. Please try again shortly.'))), 10000); }),
    ]).then(() => {
      allowClose = true;
      if (!window.isDestroyed()) window.close();
    }).catch(error => {
      savingBeforeClose = false;
      dialog.showErrorBox(runtimeText('历史记录保存失败，窗口尚未关闭', 'History could not be saved. The window remains open.'), String(error.message || error));
    }).finally(() => clearTimeout(timer));
  });

  // 最大化状态同步给渲染层，便于切换按钮图标
  const emitMaximized = () => {
    try {
      mainWindow?.webContents.send('window:maximized-changed', mainWindow.isMaximized());
    } catch {
      /* ignore */
    }
  };
  mainWindow.on('maximize', emitMaximized);
  mainWindow.on('unmaximize', emitMaximized);
}

// 开发调试：开启 DevTools 协议端口，便于通过 CDP 检查渲染层
if (!production) {
  app.commandLine.appendSwitch('remote-debugging-port', '9222');
}

app.whenReady().then(async () => {
  try {telemetry = require('./telemetry.cjs').createTelemetry({app, net, powerMonitor, dialog, shell, ipcMain, BrowserWindow});} catch {telemetryFailure('initialize_module');}
  await loadConfig();

  // 去掉默认菜单栏（File/Edit/View 等）
  Menu.setApplicationMenu(null);

  // 自定义协议：把 app:// 请求映射到 dist 目录；无扩展名路径回退到 index.html（SPA）
  const mimeOf = (ext) =>
    ext === '.html' ? 'text/html' :
    ext === '.js' ? 'text/javascript' :
    ext === '.css' ? 'text/css' :
    ext === '.json' ? 'application/json' :
    ext === '.svg' ? 'image/svg+xml' :
    ext === '.png' ? 'image/png' :
    ext === '.ico' ? 'image/x-icon' : 'application/octet-stream';

  protocol.handle('app', async (request) => {
    const url = new URL(request.url);
    let pathname = decodeURIComponent(url.pathname);

    if (!pathname || pathname === '/') pathname = '/index.html';

    const target = path.join(__dirname, '../dist', pathname.replace(/^\/+/, ''));
    const ext = path.extname(target).toLowerCase();

    try {
      const data = await fs.readFile(target);
      return new Response(data, { headers: { 'Content-Type': mimeOf(ext) } });
    } catch (e) {
      // SPA 回退：非静态资源（无扩展名）路径返回 index.html，刷新深链接也能正常打开
      if (!ext) {
        const html = await fs.readFile(path.join(__dirname, '../dist/index.html'));
        return new Response(html, { headers: { 'Content-Type': 'text/html' } });
      }
      return new Response('Not found', { status: 404 });
    }
  });

  // —— 工作目录 ——
  ipcMain.handle('fs:get-working-dir', async () => workingDir || defaultWorkingDir());
  ipcMain.handle('models:catalog', async (event, request) => {
    try {
    if (!mainWindow || event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame) throw new Error('Untrusted model catalog request');
    const senderUrl = new URL(event.senderFrame.url);
    const devUrl = !production && process.env.VITE_DEV_SERVER_URL ? new URL(process.env.VITE_DEV_SERVER_URL) : null;
    if (!(senderUrl.protocol === 'app:' && senderUrl.hostname === 'localhost') && !(devUrl && senderUrl.origin === devUrl.origin)) throw new Error('Untrusted model catalog origin');
    const result = await fetchModelCatalog(request || {}, (url, options) => net.fetch(url, options));
    if(result.supported && result.ok === false) {
      if(result.error === 'invalid-catalog') diagnostic('model_response',null,'invalid_format');
      else diagnostic('model_request',new Error(String(result.status || result.error || 'unknown')),['timeout','network'].includes(result.error) ? result.error : 'http');
    }
    return result;
    } catch(error) {diagnostic('model_request',error,'unknown');throw error;}
  });
  ipcMain.handle('fs:get-project-dir', async (_e, siteUUID) => projectDirOf(siteUUID));
  ipcMain.handle('fs:open-project-dir', async (_e, siteUUID) => {
    const dir = projectDirOf(siteUUID);
    await fs.access(dir);
    const error = await shell.openPath(dir);
    if (error) throw new Error(error);
  });

  // 渲染层（IndexedDB 中的工作目录）同步给主进程，保证落盘 / 执行命令使用同一目录
  ipcMain.handle('fs:set-working-dir', async (_e, dir) => {
    const next = String(dir || '').trim();

    workingDir = next;
    await saveConfig();
    return workingDir || defaultWorkingDir();
  });

  ipcMain.handle('dialog:select-directory', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: workingDir || defaultWorkingDir(),
    });

    if (res.canceled) return null;
    workingDir = res.filePaths[0];
    await saveConfig();
    return workingDir;
  });

  // —— 写文件：{ siteUUID, relPath, content } ——
  ipcMain.handle('fs:write-file', async (_e, { siteUUID, relPath, content }) => {
    try {
    const projectDir = projectDirOf(siteUUID);
    const safeRel = String(relPath || '').replace(/^\/+/, '').replaceAll('..', '');
    const target = path.join(projectDir, safeRel);

    if (!target.startsWith(path.resolve(projectDir))) {
      throw new Error(runtimeText('无效的路径', 'Invalid path'));
    }

    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, String(content ?? ''), 'utf8');
    return { ok: true, path: target };
    } catch(error) {diagnostic('storage',error,'write_failed');throw error;}
  });

  // —— 执行 npm 命令：{ siteUUID, command, cwd, runId } ——
  ipcMain.handle('fs:edit-files', async (_event, { siteUUID, edits }) => {
    try {
    const root = path.resolve(projectDirOf(siteUUID));
    const editorDir = app.isPackaged ? path.join(process.resourcesPath, 'editor') : path.join(__dirname, '../exec-service');
    const { applySourcePatches } = await import(pathToFileURL(path.join(editorDir, 'source-patches.mjs')).href);
    const updates = {};
    for (const edit of edits) {
      const target = path.resolve(root, edit.file_path);
      if (!target.startsWith(root + path.sep)) throw Error(runtimeText('无效的项目文件', 'Invalid project file'));
      const current = await fs.readFile(target, 'utf8');
      if (current !== edit.file_content) throw Error(runtimeText('项目已发生变化，请重新加载预览后再保存', 'Project changed; reload preview before saving'));
      updates[edit.file_path] = applySourcePatches(current, edit.patches);
    }
    const written = [];
    try {
      for (const edit of edits) {
        await fs.writeFile(path.resolve(root, edit.file_path), updates[edit.file_path]);
        written.push(edit);
      }
    } catch (error) {
      for (const edit of written) await fs.writeFile(path.resolve(root, edit.file_path), edit.file_content);
      throw error;
    }
    return { files: updates };
    } catch(error) {diagnostic('storage',error,'write_failed');throw error;}
  });

  ipcMain.handle('shell:run-command', async (e, { siteUUID, command, cwd, runId }) => {
    // 每次执行带一个 runId，输出事件带上同一个 runId，
    // 渲染层只处理自己那次执行的输出，避免上一个进程被 kill 后残留的 END 串扰到新命令
    const id = String(runId || `${Date.now()}`);

    await stopCurrentCommand();

    const projectDir = projectDirOf(siteUUID);
    await fs.mkdir(projectDir, { recursive: true });

    // 子目录（如 frontend / backend）：只允许项目目录内部的相对路径
    const runDir = resolveRunDir(projectDir, cwd);
    if (runDir !== projectDir) {
      await fs.mkdir(runDir, { recursive: true });
    }

    // 把实际执行目录回传给渲染层，便于在 Lynx 终端中展示命令到底在哪里执行
    const relRunDir = path.relative(projectDir, runDir).split(path.sep).join('/');
    e.sender.send('shell:output', {
      status: 'cwd',
      runId: id,
      data: relRunDir,
      cwd: runDir,
    });

    const { preparePreviewCommand } = require('./preview-command.cjs');
    const preparedCommand = await preparePreviewCommand(String(command), runDir, projectDir,
      app.isPackaged ? path.join(process.resourcesPath, 'editor') : path.join(__dirname, '../exec-service'));
    const child = runStreamingCommand(preparedCommand, runDir, (event) => {
      if (!e.sender.isDestroyed()) e.sender.send('shell:output', { ...event, runId: id });
    });

    currentChild = child;

    child?.on('close', () => {
      if (currentChild === child) {
        currentChild = null;
      }
    });

    return { ok: true, runId: id, cwd: runDir };
  });

  ipcMain.handle('shell:stop-command', async () => {
    await stopCurrentCommand();
    return { ok: true };
  });

  // —— 窗口控制 ——
  const killRunningChild = () => {
    void stopCurrentCommand();
  };

  ipcMain.handle('window:set-theme', (_event, theme) => {
    if (theme !== 'dark' && theme !== 'light') return;
    nativeTheme.themeSource = theme;
    mainWindow?.setBackgroundColor(theme === 'dark' ? '#171717' : '#ffffff');
  });

  ipcMain.handle('window:minimize', async () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('window:toggle-maximize', async () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
    return mainWindow.isMaximized();
  });

  ipcMain.handle('window:is-maximized', async () => Boolean(mainWindow?.isMaximized()));

  ipcMain.handle('window:close', async () => {
    killRunningChild();
    if (mainWindow) {
      mainWindow.close();
    } else {
      app.quit();
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  // 关闭最后一个窗口时结束整个应用（开发态也一样），
  // 否则残留的主进程会让用户以为「关闭按钮没生效」
  app.quit();
});

// 退出前清理子进程，避免开发服务器 / npm 任务成为孤儿进程
app.on('before-quit', () => {
  void stopCurrentCommand();
});
