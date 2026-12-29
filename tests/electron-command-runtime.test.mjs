import test from 'node:test';
import language from '../electron/runtime-language.cjs';
language.setLanguage('en_US');
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
const { runStreamingCommand } = createRequire(import.meta.url)('../electron/command-runtime.cjs');

function fixture() {
  const child = new EventEmitter();
  child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
  const events = [];
  let options;
  return { child, events, start(command = 'npm install', heartbeatMs = 10) {
    const result = runStreamingCommand(command, '.', event => events.push(event), {
      heartbeatMs, env: { PATH: 'bundled-node' }, spawn: (_command, _args, opts) => { options = opts; return child; },
    });
    child.emit('spawn');
    return result;
  }, get options() { return options; } };
}

test('desktop npm streams stdout and stderr with browser-equivalent installation logs', () => {
  const f = fixture(); f.start();
  assert.equal(f.options.env.npm_config_loglevel, 'http');
  assert.equal(f.options.env.npm_config_prefer_online, undefined);
  assert.equal(f.options.env.npm_config_prefer_offline, undefined);
  assert.equal(f.options.env.PATH, 'bundled-node');
  assert.equal(f.options.windowsHide, true);
  f.child.stdout.emit('data', Buffer.from('added packages\n'));
  f.child.stderr.emit('data', Buffer.from('npm http fetch 200\n'));
  f.child.emit('close', 0);
  assert(f.events.some(event => event.data?.includes('npm http fetch')));
  assert(f.events.some(event => event.data?.includes('added packages')));
  assert.equal(f.events.at(-1).code, 0);
  assert.match(f.events.at(-1).output, /added packages\nnpm http fetch/);
});

test('silent commands get heartbeat output and timers stop on completion', async () => {
  const f = fixture(); f.start();
  await new Promise(resolve => setTimeout(resolve, 35));
  assert(f.events.some(event => event.data?.includes('Waiting for dependency installation')));
  f.child.emit('close', 0);
  const count = f.events.length;
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(f.events.length, count);
});

test('spawn failures produce one error, not a later successful END', () => {
  const f = fixture(); f.start('npm run dev');
  assert.equal(f.options.env.npm_config_loglevel, undefined);
  f.child.emit('error', new Error('spawn failed'));
  f.child.emit('close', 0);
  assert.equal(f.events.filter(event => event.status === 'error').length, 1);
  assert.equal(f.events.filter(event => event.status === 'END').length, 0);
});

test('preview servers do not emit installation or still-running heartbeats', async () => {
  const f = fixture(); f.start('npm run dev');
  await new Promise(resolve => setTimeout(resolve, 30));
  f.child.emit('close', 0);
  assert.equal(f.events.filter(event => event.status === 'data').length, 1);
});

test('installation heartbeat starts only after the child process has spawned', async () => {
  const child = new EventEmitter(); child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
  const events = [];
  runStreamingCommand('npm install', '.', event => events.push(event), { heartbeatMs: 10, spawn: () => child });
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(events.length, 1);
  child.emit('spawn');
  await new Promise(resolve => setTimeout(resolve, 25));
  assert(events.some(event => event.data?.includes('Waiting for dependency installation')));
  child.emit('close', 0);
});
