const { contextBridge, ipcRenderer } = require('electron');


contextBridge.exposeInMainWorld('openCore', {
 report: (type, kind, detail, models, modelLabels) => ipcRenderer.send('open-core:event', {type, kind, detail, models, modelLabels}),
 getUpdate: () => ipcRenderer.invoke('open-core:update:get'),
 onUpdate: callback => { const listener = (_event, value) => callback(value); ipcRenderer.on('open-core:update', listener); return () => ipcRenderer.removeListener('open-core:update', listener); },
 updateAction: action => ipcRenderer.invoke('open-core:update:action', action),
});

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  setLanguage: language => ipcRenderer.send('app:language', language),
  fetchModelCatalog: (request) => ipcRenderer.invoke('models:catalog', request),

  // 工作目录
  getWorkingDir: () => ipcRenderer.invoke('fs:get-working-dir'),
  getProjectDir: (siteUUID) => ipcRenderer.invoke('fs:get-project-dir', siteUUID),
  openProjectDir: (siteUUID) => ipcRenderer.invoke('fs:open-project-dir', siteUUID),
  setWorkingDir: (dir) => ipcRenderer.invoke('fs:set-working-dir', dir),
  selectDirectory: () => ipcRenderer.invoke('dialog:select-directory'),

  // 写文件（主进程按 {工作目录}/{siteUUID}/{relPath} 落盘）
  editFiles: (siteUUID, edits) => ipcRenderer.invoke('fs:edit-files', { siteUUID, edits }),
  writeFile: (siteUUID, relPath, content) => ipcRenderer.invoke('fs:write-file', { siteUUID, relPath, content }),

  // 执行命令（主进程在项目目录 spawn，流式回调 {status, data, runId}）
  runCommand: (siteUUID, command, options) =>
    ipcRenderer.invoke('shell:run-command', {
      siteUUID,
      command,
      cwd: options?.cwd,
      runId: options?.runId,
    }),
  stopCommand: () => ipcRenderer.invoke('shell:stop-command'),

  // 窗口控制（无边框自绘标题栏使用）
  setTheme: (theme) => ipcRenderer.invoke('window:set-theme', theme),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:toggle-maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  isWindowMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onWindowMaximizedChange: (callback) => {
    const handler = (_event, maximized) => callback(maximized);
    ipcRenderer.on('window:maximized-changed', handler);
    return () => ipcRenderer.removeListener('window:maximized-changed', handler);
  },
  onCommandOutput: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('shell:output', handler);
    return () => ipcRenderer.removeListener('shell:output', handler);
  },
});
