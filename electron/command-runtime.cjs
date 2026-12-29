const { runtimeText } = require('./runtime-language.cjs');
const { spawn } = require('node:child_process');

function runStreamingCommand(command, cwd, send, options = {}) {
  const install = /(?:^|&&\s*)(?:npm|pnpm|yarn|bun)\s+(?:install|ci|add|i)(?:\s|$)/.test(command);
  const started = Date.now();
  let lastOutput = started;
  let ended = false;
  let output = '';
  const emit = event => {
    if (event.status === 'data') output = (output + event.data).slice(-200000);
    send(event);
  };
  emit({ status: 'data', data: `[exec] ${runtimeText('正在执行', 'Running')}: ${command}\n` });
  let heartbeat;
  const startHeartbeat = () => {
    if (!install || ended) return;
    heartbeat = setInterval(() => {
      if (Date.now() - lastOutput >= (options.heartbeatMs || 10000)) {
        send({ status: 'data', data: `[npm install] ${runtimeText('正在等待依赖安装', 'Waiting for dependency installation')} (${Math.round((Date.now() - started) / 1000)}s)...\n` });
      }
    }, options.heartbeatMs || 10000);
    heartbeat.unref();
  };
  const finish = event => {
    if (ended) return;
    ended = true;
    clearInterval(heartbeat);
    send({ ...event, output });
  };
  let child;
  try {
    child = (options.spawn || spawn)(command, [], {
      cwd, shell: true, windowsHide: true,
      env: { ...(options.env || process.env), CI: '1', ...(install ? {
        npm_config_loglevel: 'http', npm_config_audit: 'false', npm_config_fund: 'false',
      } : {}) },
    });
  } catch (error) {
    finish({ status: 'error', data: String(error.message || error) });
    return null;
  }
  const forward = data => {
    lastOutput = Date.now();
    emit({ status: 'data', data: data.toString() });
  };
  child.stdout.on('data', forward);
  child.stderr.on('data', forward);
  child.once('spawn', startHeartbeat);
  child.once('error', error => finish({ status: 'error', data: String(error.message || error) }));
  child.once('close', code => finish({ status: 'END', code: typeof code === 'number' ? code : 1 }));
  return child;
}

module.exports = { runStreamingCommand };
