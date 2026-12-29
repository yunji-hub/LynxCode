import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
const read = file => fs.readFileSync(file, 'utf8');
function load(ctx, file) {
  vm.runInContext(stripTypeScriptTypes(read(file).replace(/^import .*;\r?\n/gm, '').replace(/export /g, ''), { mode: 'transform' }), ctx);
}

test('only root config files enter the config group; nested configs stay with their source folder', () => {
  const ctx = vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),}); load(ctx, 'src/utils/projectConfigFiles.ts');
  assert(ctx.isProjectConfigFile('/home/project/package.json'));
  assert(ctx.isProjectConfigFile('/home/project/tsconfig.json'));
  assert(ctx.isProjectConfigFile('vite.config.ts'));
  assert(!ctx.isProjectConfigFile('/home/project/backend/tsconfig.json'));
  assert(!ctx.isProjectConfigFile('/home/project/src/widgets/vite.config.ts'));
  assert(!ctx.isProjectConfigFile('/home/project/backend'));
});

test('frontend policy permits React source and rejects backend files, dependencies and commands', () => {
  const ctx = vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),}); load(ctx, 'src/utils/frontendScope.ts');
  assert.equal(ctx.frontendFileIssue('src/App.tsx', 'export default () => null;'), undefined);
  assert.equal(ctx.frontendFileIssue('src/api/client.ts', 'fetch("/example")'), undefined);
  assert.equal(ctx.frontendFileIssue('package.json', JSON.stringify({ dependencies: { react: '*', 'react-dom': '*' }, devDependencies: { vite: '*' } })), undefined);
  for (const name of ['backend/app/main.py', 'requirements.txt', 'run.sh', 'server.js']) assert(ctx.frontendFileIssue(name, ''));
  assert(ctx.frontendFileIssue('package.json', JSON.stringify({ dependencies: { react: '*', 'react-dom': '*', vite: '*', express: '*' } })));
  assert(ctx.frontendCommandIssue('pip install -r requirements.txt'));
  assert.equal(ctx.frontendCommandIssue('npm install'), undefined);
  assert.equal(ctx.frontendCommandIssue('npm run dev'), undefined);
});

test('old React history without recorded commands falls back to its actual Vite script', () => {
  const ctx = vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),});
  load(ctx, 'src/utils/artifactActions.ts'); load(ctx, 'src/utils/commandCwd.ts'); load(ctx, 'src/utils/historyCommands.ts');
  const files = { 'package.json': JSON.stringify({ dependencies: { react: '*' }, scripts: { dev: 'vite --host' } }) };
  const fallback = ctx.resolveHistoryCommands([], [], files);
  assert.equal(fallback.length, 2);
  assert.equal(fallback[1].command, 'npm run dev');
  assert.equal(ctx.resolveHistoryCommands(undefined, [], {}).length, 0);
  const saved = [{ command: 'npm run dev', cwd: 'frontend', type: 'start' }];
  assert.equal(ctx.resolveHistoryCommands(saved, [], files), saved);
});

test('desktop history writes restored files before commands and cancels when project changes', async () => {
  const calls = [];
  const ctx = vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(), setTimeout, clearTimeout, isElectron: true, electronAPI: { writeFile: async (...args) => calls.push(['file', ...args]) } });
  const source = read('src/lib/stores/workbench.ts');
  const method = source.slice(source.indexOf('  async restartHistory('), source.indexOf('  fastPopulateFiles(')).replace(/#previewsStore/g, 'previews');
  vm.runInContext(stripTypeScriptTypes(`globalThis.Harness = class { ${method} };`, { mode: 'transform' }), ctx);
  const store = new ctx.Harness();
  store.previews = {};
  store.siteUUID = 'project-a';
  store.files = { get: () => ({ '/home/project/src/App.tsx': { type: 'file', content: 'latest' } }) };
  store.kiwiTerminal = { ready: async () => {}, stopProject: async () => calls.push(['stop']), executeCommand: async (...args) => { calls.push(['command', ...args]); return { exitCode: 0 }; } };
  await store.restartHistory([{ command: 'npm run dev', cwd: '', type: 'start' }]);
  assert.deepEqual(calls.map(call => call[0]), ['stop', 'file', 'command']);
  assert.equal(calls[1][2], 'src/App.tsx');
  assert.equal(calls[2][3], 'history-restart');
  calls.length = 0;
  store.kiwiTerminal.ready = async () => { store.siteUUID = 'project-b'; };
  await store.restartHistory([{ command: 'npm install', cwd: '', type: 'shell' }]);
  assert.equal(calls.length, 0);
});

test('desktop history startup is not mistaken for replaying an old generation action', () => {
  const atom = value => ({ get: () => value, set() {} });
  const ctx = vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),
    isElectron: true, localStorage: { getItem: () => null }, isLastChatNormal: atom(false), isLastChatNormalId: atom(''), isManage: atom(0), isBackendChatLength: atom(0),
    workbenchStore: { siteUUID: 'project', chatAppended: atom(false), lastChatId: atom('older-message'), runEditAction: atom(false), handlerRunProcessDataBase: atom(false), handlerRunCommand: atom(false), readonlyAction: atom(false) },
  });
  const source = read('src/utils/shell.ts');
  const guard = source.slice(source.indexOf('    let intercept_bool'), source.indexOf('    workbenchStore.setBuildComplete(true);'));
  vm.runInContext(stripTypeScriptTypes(`globalThis.check = function(command, runLastMessagetId, actionType) { ${guard} return 'execute'; };`, { mode: 'transform' }), ctx);
  assert.equal(ctx.check('npm run dev', 'history-restart', 'start'), 'execute');
  assert.equal(ctx.check('npm run dev', 'stale-action', 'start').streamEnded, true);
});


test('history startup reuses a responsive preview without writing files or running commands', async () => {
  const source = read('src/lib/stores/workbench.ts');
  const method = source.slice(source.indexOf('  async restartHistory('), source.indexOf('  fastPopulateFiles(')).replace(/#previewsStore/g, 'previews');
  const calls = [];
  const ctx = vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(), setTimeout, clearTimeout, AbortSignal, fetch: async () => ({ok:true}), isElectron:true, electronAPI:{} });
  vm.runInContext(stripTypeScriptTypes(`globalThis.Harness = class { ${method} };`, {mode:'transform'}), ctx);
  const store = new ctx.Harness();
  store.siteUUID = 'same-project';
  store.files = {get:()=>({})};
  store.previews = {previews:{get:()=> 'http://localhost:5173/'}};
  store.kiwiTerminal = {ready:async()=>calls.push('ready'),executeCommand:async()=>calls.push('command')};
  await store.restartHistory([{command:'npm run dev',cwd:'',type:'start'}]);
  assert.deepEqual(calls,[]);
});

test('history startup stops at a failed installation and reports its real error', async () => {
  const source = read('src/lib/stores/workbench.ts');
  const method = source.slice(source.indexOf('  async restartHistory('), source.indexOf('  fastPopulateFiles(')).replace(/#previewsStore/g, 'previews');
  const calls = [];
  const ctx = vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),setTimeout,clearTimeout,isElectron:false});
  vm.runInContext(stripTypeScriptTypes(`globalThis.Harness = class { ${method} };`,{mode:'transform'}),ctx);
  const store = new ctx.Harness();
  store.siteUUID = 'project';
  store.files = {get:()=>({})};
  store.previews = {};
  store.kiwiTerminal = {ready:async()=>{},terminal:{write(){}},executeCommand:async command=>{calls.push(command);return {exitCode:1,output:'npm ERR! ERESOLVE dependency conflict'};}};
  await assert.rejects(store.restartHistory([{command:'npm install',cwd:'',type:'shell'},{command:'npm run dev',cwd:'',type:'start'}]),/ERESOLVE/);
  assert.deepEqual(calls,['npm install']);
});
