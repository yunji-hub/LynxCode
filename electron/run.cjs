/**
 * Electron 启动包装：移除 ELECTRON_RUN_AS_NODE 环境变量后启动 Electron。
 * 该变量会让 Electron 以 Node 模式运行，导致 require('electron') 返回路径而非 API。
 */
const { spawn } = require('node:child_process');

delete process.env.ELECTRON_RUN_AS_NODE;

// require('electron') 在 Node 下返回 electron.exe 的绝对路径
const electronPath = require('electron');

const child = spawn(electronPath, ['.'], { stdio: 'inherit', env: process.env, windowsHide: false });

child.on('close', (code, signal) => {
  if (code === null) {
    console.error(electronPath, 'exited with signal', signal);
    process.exit(1);
  }
  process.exit(code ?? 0);
});
