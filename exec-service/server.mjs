import { applySourcePatches } from './source-patches.mjs';
import { PreviewLeases } from './preview-leases.mjs';
import net from 'node:net';
/**
 * 本地轻量 npm 执行服务
 * ------------------------------------------------------------------
 * 自托管版终端执行后端：接收前端传来的项目文件 + 命令，在本地临时目录
 * 写入文件并执行命令，以 SSE 流式返回输出。
 *
 * 运行：node exec-service/server.mjs
 * 端口：默认 3001，可通过环境变量 PORT 覆盖
 *
 * 协议：
 *   POST /exec  body: { files: {path: content}, command: string }
 *   响应：SSE，data: {"status":"data","data":"<输出文本>"}
 *               data: {"status":"END"}
 *               data: {"status":"error","data":"<错误信息>"}
 */
import http from 'node:http';
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
const servers = new Map();
const starts = new Map();
const leases = new PreviewLeases();
const FIRST_PREVIEW_PORT = Number(process.env.PREVIEW_PORT_START || 5173);
const previewPorts = Array.from({ length: 10 }, (_, index) => FIRST_PREVIEW_PORT + index);
const jobs = new Map();
const fileLocks = new Map();
async function withProjectLock(key, operation) {
  const previous = fileLocks.get(key) || Promise.resolve();
  let release;
  const current = new Promise(resolve => { release = resolve; });
  fileLocks.set(key, current);
  await previous;
  try { return await operation(); }
  finally { release(); if (fileLocks.get(key) === current) fileLocks.delete(key); }
}
const reservedPorts = new Set();
function stopProcess(child) {
  try { if (process.platform !== 'win32') process.kill(-child.pid, 'SIGKILL'); else child.kill('SIGKILL'); } catch {}
}
async function allocatePort(preferredPort, reclaim = true) {
  const candidates = preferredPort ? [preferredPort, ...previewPorts.filter(port => port !== preferredPort)] : previewPorts;
  for (const port of candidates) {
    if (reservedPorts.has(port) || [...servers.values()].some(s => s.port === port)) continue;
    const free = await new Promise(resolve => { const probe = net.createServer(); probe.once('error', () => resolve(false)); probe.listen(port, '0.0.0.0', () => probe.close(() => resolve(true))); });
    if (free && !reservedPorts.has(port)) { reservedPorts.add(port); return port; }
  }
  if (reclaim && servers.size) {
    const oldest = [...servers.entries()]
      .filter(([key, preview]) => !preview.stopping && leases.reclaimable(key, preview.startedAt))
      .sort(([aKey, a], [bKey, b]) => leases.deadline(aKey, a.startedAt) - leases.deadline(bKey, b.startedAt))[0]?.[1];
    if (!oldest) throw new Error('所有预览都在使用中，请关闭一个预览页面后稍后重试。');
    await stopPreview(oldest, 'unused');
    return allocatePort(preferredPort, false);
  }
  throw new Error('Preview ports busy; unable to release an old preview');
}

async function stopPreview(preview, reason = 'restart') {
  preview.stopping = true;
  preview.stopReason = reason;
  try {
  if (preview.child.exitCode === null && preview.child.signalCode === null) {
    await new Promise((resolve, reject) => {
      const onClose = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(() => {
        preview.child.removeListener('close', onClose);
        reject(new Error('旧预览进程尚未退出，请稍后重试。'));
      }, 5000);
      preview.child.once('close', onClose);
      stopProcess(preview.child);
    });
  }
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const free = await new Promise(resolve => {
      const probe = net.createServer();
      probe.once('error', () => resolve(false));
      probe.listen(preview.port, '0.0.0.0', () => probe.close(() => resolve(true)));
    });
    if (free) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('旧预览端口尚未释放，请稍后重试。');
  } finally {
    preview.stopping = false;
  }
}

let sweeping = false;
setInterval(async () => {
  if (sweeping) return;
  sweeping = true;
  try {
    await withProjectLock('__preview_ports__', async () => {
      for (const [key, preview] of servers) {
        if (!preview.stopping && leases.reclaimable(key, preview.startedAt)) {
          await stopPreview(preview, 'unused').catch(error => console.warn('[preview cleanup]', error.message));
        }
      }
      leases.prune(servers);
    });
  } finally { sweeping = false; }
}, 1000).unref();

const PORT = Number(process.env.PORT || 3001);
const WORK_DIR = '/home/project';

function setCors(req, res) {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 20 * 1024 * 1024) req.destroy(); });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function sse(res, status, data, extra = {}) {
  if (res.writableEnded || res.destroyed) return;
  res.write(`data: ${JSON.stringify({ status, data, ...extra })}\n\n`);
}

async function writeFiles(files, projectDir) {
  for (const [filePath, content] of Object.entries(files || {})) {
    // 去掉 WORK_DIR 前缀，防止路径穿越
    const rel = String(filePath).replace(WORK_DIR, '').replace(/^\/+/, '');
    const target = path.resolve(projectDir, rel);

    if (!target.startsWith(projectDir + path.sep)) continue; // 安全：拒绝越界路径

    await fs.mkdir(path.dirname(target), { recursive: true });
    const temporary = `${target}.lynx-write-${process.pid}-${Date.now()}`;
    try { await fs.writeFile(temporary, String(content ?? ''), 'utf8'); await fs.rename(temporary, target); }
    finally { await fs.rm(temporary, { force: true }).catch(() => {}); }
  }
}

const server = http.createServer(async (req, res) => {
  setCors(req, res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && (req.url === '/health' || req.url === '/')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  if (req.method === 'POST' && req.url === '/stop') {
    const { projectId } = await readBody(req);
    const key = path.join(os.tmpdir(), 'kiwi-exec', createHash('sha256').update(String(projectId)).digest('hex'));
    const running = servers.get(key); if (running) running.stopReason = 'manual';
    for (const child of jobs.get(key) || []) stopProcess(child);
    res.end(JSON.stringify({ code: 200 })); return;
  }
  if (req.method === 'POST' && req.url === '/preview-lease') {
    const { projectId, projectDir, clientId, sequence, release } = await readBody(req);
    const base = path.join(os.tmpdir(), 'kiwi-exec');
    const key = projectId ? path.join(base, createHash('sha256').update(String(projectId)).digest('hex')) : projectDir;
    if (typeof key !== 'string' || path.dirname(key) !== base || !/^[a-f0-9]{64}$/.test(path.basename(key)) ||
        typeof clientId !== 'string' || !clientId || clientId.length > 128 || !Number.isSafeInteger(sequence) || sequence < 0) {
      res.writeHead(400); res.end('{}'); return;
    }
    leases.update(key, clientId, sequence, release === true);
    res.end('{}'); return;
  }
  if (req.method === 'POST' && ['/files', '/edit'].includes(req.url)) {
    try {
      const { projectId, files, edits } = await readBody(req);
      if (!projectId || (!files && !edits)) throw new Error('projectId and files required');
      const dir = path.join(os.tmpdir(), 'kiwi-exec', createHash('sha256').update(String(projectId)).digest('hex'));
      const updates = await withProjectLock(dir, async () => {
      const updates = { ...files };
      if (edits) for (const edit of edits) {
        const target = path.resolve(dir, edit.file_path);
        if (!target.startsWith(dir + path.sep)) throw Error('Invalid file path');
        const current = await fs.readFile(target, 'utf8');
        if (current !== edit.file_content) throw Error('Project changed; reload preview before saving');
        updates[edit.file_path] = applySourcePatches(current, edit.patches);
      }
      const originals = {};
      for (const name of Object.keys(updates)) {
        const target = path.resolve(dir, name.replace(/^\/home\/project\//, ''));
        if (!target.startsWith(dir + path.sep)) throw Error('Invalid file path');
        originals[name] = await fs.readFile(target, 'utf8').catch(() => '');
      }
      try { await writeFiles(updates, dir); } catch (error) { await writeFiles(originals, dir); throw error; }
      return updates;
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code: 200, files: updates }));
    } catch (error) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
    return;
  }

  if (req.method !== 'POST' || req.url !== '/exec') {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const body = await readBody(req);
  const { files, command, command_str, projectId, cwd = "", start = false } = body;
  const cmd = command_str || command;

  if (!cmd) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'command required' }));
    return;
  }

  const projectDir = path.join(os.tmpdir(), 'kiwi-exec', createHash('sha256').update(String(projectId || 'default')).digest('hex'));
  await fs.mkdir(projectDir, { recursive: true });

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  res.flushHeaders();
  sse(res, 'data', '[exec] Preparing project files...\n');
  let allocatedPort;
  let startup;
  try {
    if (start) {
      const pending = starts.get(projectDir);
      if (pending) {
        sse(res, 'data', '[exec] Waiting for the current project startup...\n');
        const domain = await pending.promise;
        sse(res, 'DONE', null, { domain });
        sse(res, 'END', null, { code: 0 });
        res.end(); return;
      }
      let resolve, reject;
      const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
      promise.catch(() => {});
      startup = { promise, resolve, reject };
      starts.set(projectDir, startup);
    }
    if (files) await withProjectLock(projectDir, () => writeFiles(files, projectDir));

    const runDir = path.resolve(projectDir, String(cwd).replace(/^\/home\/project\/?/, ''));
    if (runDir !== projectDir && !runDir.startsWith(projectDir + path.sep)) throw new Error('Invalid cwd');
    await fs.mkdir(runDir, { recursive: true });
    let port;
    let runCommand = cmd;
    if (start) {
      port = await withProjectLock('__preview_ports__', async () => {
        const previous = servers.get(projectDir);
        if (previous) await stopPreview(previous, 'restart');
        return allocatePort(previous?.port);
      });
      allocatedPort = port;
      const pkg = JSON.parse(await fs.readFile(path.join(runDir, 'package.json'), 'utf8').catch(() => '{}'));
      const script = cmd.match(/^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?([^\s]+)/)?.[1];
      const isVite = script && /\bvite\b/.test(pkg.scripts?.[script] || '');
      runCommand = cmd.replace(/\s*&\s*$/, '');
      if (isVite) {
        const configName = (await fs.readdir(runDir)).find(name => /^vite\.config\.[cm]?[jt]s$/.test(name));
        const editorConfig = path.join(runDir, '.lynx-editor.config.mjs');
        const configImport = configName ? `import original from './${configName}';` : 'const original = {};';
        const editorPluginUrl = new URL('./editor-plugin.mjs', import.meta.url).href;
        await fs.writeFile(editorConfig, `${configImport}\nimport editor from ${JSON.stringify(editorPluginUrl)};\nexport default async (env) => { const config = await (typeof original === 'function' ? original(env) : original); return { ...config, server: { ...config.server, open: false }, preview: { ...config.preview, open: false }, plugins: [editor(${JSON.stringify(projectDir)}), ...(config.plugins || [])] }; };`);
        runCommand = runCommand.replace(/\s+--config(?:=|\s+)\S+/g, '');
        runCommand = runCommand.replace(/\s+--open(?:=[^\s]+|\s+(?!-)[^\s]+)?/g, '');

        runCommand = runCommand.replace(/\s+--host(?:[= ]+[^\s-]+)?/g, '').replace(/\s+--port[= ]+\d+/g, '').replace(/\s+--strictPort/g, '');
        const separator = /^npm\s/.test(runCommand) && !/\s--(?:\s|$)/.test(runCommand) ? ' --' : '';
        runCommand += `${separator} --config .lynx-editor.config.mjs --host 0.0.0.0 --port ${port} --strictPort`;
      }
    }
    let commandOutput = `[exec] Running: ${runCommand}\n`;
    const output = text => {
      commandOutput = (commandOutput + text).slice(-200000);
      sse(res, 'data', text);
    };
    sse(res, 'data', commandOutput);
    const install = /^(?:npm|pnpm|yarn|bun)\s+(?:install|ci|add)(?:\s|$)/.test(cmd);
    const startedAt = Date.now();
    let lastOutputAt = startedAt;
    const heartbeat = install ? setInterval(() => {
      if (Date.now() - lastOutputAt >= 10000) sse(res, 'data', `[npm install] Waiting for dependency installation (${Math.round((Date.now() - startedAt) / 1000)}s)...\n`);
    }, 10000) : undefined;
    const child = spawn(runCommand, [], {
      detached: process.platform !== 'win32',
      windowsHide: true,
      cwd: runDir,
      shell: true,
      env: { ...process.env, CI: '1', ...(start ? { LYNX_PREVIEW_PORT: String(port) } : {}), ...(install ? { npm_config_loglevel: 'http', npm_config_audit: 'false', npm_config_fund: 'false' } : {}) },
    });

    if (!jobs.has(projectDir)) jobs.set(projectDir, new Set());
    jobs.get(projectDir).add(child);
    const preview = start ? { child, port, startedAt: Date.now(), stopping: false, stopReason: null } : null;
    if (preview) servers.set(projectDir, preview);
    const finishStartup = (error, domain) => {
      if (!startup || starts.get(projectDir) !== startup) return;
      starts.delete(projectDir);
      if (error) startup.reject(error); else startup.resolve(domain);
    };
    let ready = false;
    let startupOutput = '';
    child.stdout.on('data', (chunk) => {
      lastOutputAt = Date.now();
      output(chunk.toString());
      if (!ready) startupOutput = (startupOutput + chunk.toString()).slice(-32768);
      if (start && !ready && /https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0):/.test(startupOutput)) {
        ready = true;
        clearInterval(heartbeat);
        const cleanOutput = startupOutput.replace(/\x1b\[[0-9;]*m/g, '');
        const actualPort = cleanOutput.match(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0):(\d+)/)?.[1] || port;
        const domain = `http://localhost:${actualPort}`;
        sse(res, 'DONE', null, { domain });
        finishStartup(null, domain);

      }
    });
    child.stderr.on('data', (chunk) => { lastOutputAt = Date.now(); output(chunk.toString()); });

    child.on('error', (err) => {
      finishStartup(err);
      clearInterval(heartbeat);
      sse(res, 'error', String(err?.message || err));
      sse(res, 'END', null, { code: 1, output: commandOutput + '\n' + String(err?.message || err) });
      res.end();
    });

    child.on('close', (code) => {
      finishStartup(new Error('Project exited before preview was ready'));
      clearInterval(heartbeat);
      jobs.get(projectDir)?.delete(child);
      if (!jobs.get(projectDir)?.size) jobs.delete(projectDir);
      if (servers.get(projectDir)?.child === child) { servers.delete(projectDir); reservedPorts.delete(port); }
      if (preview?.stopReason) sse(res, 'data', `[exec] Preview stopped (${preview.stopReason}).\n`);
      sse(res, 'END', null, { code: preview?.stopReason ? 0 : code ?? 1, stopped: !!preview?.stopReason, output: commandOutput });
      res.end();
    });

    res.on('close', () => {
      clearInterval(heartbeat);
      if (res.writableEnded || ready) return;
      try {
        stopProcess(child);
      } catch {
        /* ignore */
      }
    });
  } catch (err) {
    if (startup && starts.get(projectDir) === startup) { starts.delete(projectDir); startup.reject(err); }
    if (allocatedPort) reservedPorts.delete(allocatedPort);
    sse(res, 'error', String(err?.message || err));
    sse(res, 'END', null, { code: 1 });
    res.end();
  }
});

server.listen(PORT, () => {
  console.log(`[exec-service] listening on http://localhost:${PORT}`);
});
