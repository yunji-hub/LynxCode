// Run with Node 22+: node --test tests/generation-persistence.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

const source = file => fs.readFileSync(file, 'utf8');
const compile = text => stripTypeScriptTypes(text.replace(/^import .*;\r?\n/gm, '').replace(/export /g, ''), { mode: 'transform' });
const logger = { trace() {}, debug() {}, warn() {}, error() {} };
const atom = initial => {
  let value = initial;
  return { get: () => value, set: next => { value = next; }, setKey: (key, next) => { value = { ...value, [key]: next }; } };
};
function context(extra = {}) {
  return vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, modelsForGeneration:()=>[], labelsForGeneration:()=>({}), reportGeneratedTitle() {}, observeClientOperation: async (_type, operation) => operation(), console, setTimeout, clearTimeout, AbortController, createScopedLogger: () => logger, unreachable: message => { throw Error(message); }, ...extra });
}
function load(ctx, file, expose) {
  vm.runInContext(compile(source(file)) + `\nglobalThis.api = {...globalThis.api, ${expose}};`, ctx);
}
function helpers(ctx) {
  load(ctx, 'src/utils/frontendScope.ts', 'frontendFileIssue, frontendCommandIssue');
  load(ctx, 'src/utils/artifactActions.ts', 'readActionAttribute, completedMessageFiles');
  load(ctx, 'src/utils/commandCwd.ts', 'parseCommandCwd');
  load(ctx, 'src/utils/historyCommands.ts', 'getHistoryCommands');
}
const initial = `<kiwiArtifact id='project' title='Login'>
<kiwiAction type="file" filePath="package.json">{"scripts":{"dev":"vite"}}</kiwiAction>
<kiwiAction type='file' filePath='src/main.tsx'>import App from './App';</kiwiAction>
<kiwiAction filePath = "src/App.tsx" type = 'file'>export default function App(){return null;}</kiwiAction>
<kiwiAction type='file' filePath="index.html">&lt;div id="root"&gt;&lt;/div&gt;</kiwiAction>
</kiwiArtifact>`;

test('mixed quotes and split streaming tags produce complete named file actions', () => {
  const ctx = context(); helpers(ctx);
  load(ctx, 'src/utils/normalizeArtifactEnvelope.ts', 'normalizeArtifactEnvelope');
  load(ctx, 'src/lib/runtime/message-parser.ts', 'StreamingMessageParser');
  const closed = [];
  const parser = new ctx.api.StreamingMessageParser({ callbacks: { onActionClose: event => closed.push(event.action) } });
  for (let length = 1; length < initial.length; length += 13) parser.parse('new-project', initial.slice(0, length));
  parser.parse('new-project', initial);
  assert.equal(closed.length, 4);
  assert(closed.every(action => action.type === 'file' && action.filePath));
  const restored = ctx.api.completedMessageFiles(initial);
  for (const action of closed) assert.equal(restored[action.filePath], action.content);
  assert.deepEqual(Object.keys(restored).sort(), ['index.html', 'package.json', 'src/App.tsx', 'src/main.tsx']);
  assert.equal(Object.keys(ctx.api.completedMessageFiles("<kiwiAction type='file' filePath='src/partial.ts'>incomplete")).length, 0);
});

test('unquoted and missing file types restore the same files as streaming generation', () => {
  const ctx = context(); helpers(ctx);
  load(ctx, 'src/utils/normalizeArtifactEnvelope.ts', 'normalizeArtifactEnvelope');
  load(ctx, 'src/lib/runtime/message-parser.ts', 'StreamingMessageParser');
  const message = `<kiwiArtifact id="project" title="Blog">
<kiwiAction type=file filePath=src/styles/global.css>body { margin: 0; }</kiwiAction>
<kiwiAction filePath="src/components/Header.tsx">export default function Header(){return null;}</kiwiAction>
</kiwiArtifact>`;
  const closed = [];
  const parser = new ctx.api.StreamingMessageParser({ callbacks: { onActionClose: event => closed.push(event.action) } });
  for (let length = 1; length <= message.length; length++) parser.parse('blog', message.slice(0, length));
  assert.equal(closed.length, 2);
  const restored = ctx.api.completedMessageFiles(message);
  for (const action of closed) {
    assert.equal(action.type, 'file');
    assert.equal(restored[action.filePath], action.content);
  }
  assert.ok(restored['src/styles/global.css']);
  assert.ok(restored['src/components/Header.tsx']);
});

test('streamed partial files never overwrite the persisted complete version', async () => {
  const persisted = [], memory = [];
  const ctx = context({ atom, map: atom, nodePath: path.posix, isElectron: false,
    workbenchStore: { siteUUID: 'new-project', chatAppended: atom(true), readonlyAction: atom(false) },
    saveProjectEdits: async (_id, files) => persisted.push(files) });
  helpers(ctx); load(ctx, 'src/lib/runtime/action-runner.ts', 'ActionRunner');
  const runner = new ctx.api.ActionRunner(() => ({}), { createFilesFolder: async () => {}, createOrUpdateFile: async action => memory.push(action.content) }, {}, 'message');
  const data = { messageId: 'message', artifactId: 'project', actionId: '0', action: { type: 'file', filePath: 'src/App.tsx', content: 'export def' } };
  runner.addAction(data);
  await runner.runAction(data, true);
  assert.equal(persisted.length, 0);
  const content = 'export default function App(){return null;}';
  await runner.runAction({ ...data, action: { ...data.action, content } });
  assert.equal(persisted.length, 1);
  assert.equal(persisted[0]['src/App.tsx'], content);
  assert.equal(memory.at(-1), content);
});

test('a failed file write is marked failed rather than complete', async () => {
  const errors = atom([]);
  const ctx = context({ atom, map: atom, nodePath: path.posix, isElectron: false,
    workbenchStore: { siteUUID: 'new-project', chatAppended: atom(true), readonlyAction: atom(false), errorShellArr:errors, updateErrorShellArr:value=>errors.set(value), updateBuildError(){} },
    saveProjectEdits: async () => {} });
  helpers(ctx); load(ctx, 'src/lib/runtime/action-runner.ts', 'ActionRunner');
  const runner = new ctx.api.ActionRunner(() => ({}), {
    createFilesFolder: async () => {},
    createOrUpdateFile: async () => { throw new Error('disk write failed'); },
  }, {}, 'message');
  const data = { messageId: 'message', artifactId: 'project', actionId: '0', action: { type: 'file', filePath: 'src/App.tsx', content: 'export default () => null;' } };
  runner.addAction(data);
  await runner.runAction(data);
  assert.equal(runner.actions.get()['0'].status, 'failed');
  assert.match(errors.get()[0].content, /src\/App.tsx.*\n(?:Error: )?disk write failed/);
});

test('restoring historical action cards does not lock manual command clicks',()=>{
  const readonly=atom(false);
  const ctx=context({atom,map:atom,workbenchStore:{readonlyAction:readonly}});
  helpers(ctx);load(ctx,'src/lib/runtime/action-runner.ts','ActionRunner');
  const runner=new ctx.api.ActionRunner(()=>({}),{},{},'history-message');
  runner.addAction({actionId:'0',action:{type:'shell',content:'npm install'}},{initialStatus:'complete',executed:true,autoSetRunning:false});
  assert.equal(readonly.get(),false);
  assert.equal(runner.actions.get()['0'].executed,true);
});

test('slow completion snapshots cannot replace later repairs or unrelated edited files', async () => {
  const ctx = context(); helpers(ctx);
  load(ctx, 'src/utils/projectSaveQueue.ts', 'queueProjectSave');
  let saved;
  const files = { 'src/style.css': 'saved visual edit' };
  let writes = 0;
  Object.assign(ctx, {
    workbenchStore: { siteUUID: 'new-project', chatCreated: true, firstArtifact: {}, setSiteUUID() {} },
    db: {}, description: atom('Login'), projectId: atom(null), initialMessages: [], urlId: 'new-project',
    savedFileSnapshots:{current:new Map()},
    throttledNavigateChat() {}, setShowBg() {}, getPromptProjectTitle: () => 'Login', extractAttribute: () => 'Login', artifactRegex: /<kiwiArtifact[^>]*>/g,
    ensureModelProjectTitle() {},
    saveProjectEdits: async (_id, incoming) => { if (++writes === 1) await new Promise(resolve => setTimeout(resolve, 25)); Object.assign(files, incoming); },
    setMessages: async (_db, _id, messages) => { saved = messages; },
  });
  const raw = source('src/lib/persistence/useChatHistory.ts');
  const body = raw.slice(raw.indexOf('storeMessageHistory: async ') + 'storeMessageHistory: '.length, raw.indexOf('    duplicateCurrentChat:')).trim().replace(/,$/, '');
  vm.runInContext('globalThis.save = ' + compile(body), ctx);
  const first = [{ role: 'assistant', content: initial }];
  const fixed = "<kiwiArtifact id='fix' title='Fix'><kiwiAction type='file' filePath='index.html'>fixed entry</kiwiAction></kiwiArtifact>";
  const later = [...first, { role: 'assistant', content: fixed }];
  await Promise.all([ctx.save(first, true), ctx.save(later, true)]);
  assert.equal(saved.length, 2);
  assert.equal(files['index.html'], 'fixed entry\n');
  assert.equal(files['src/main.tsx'], "import App from './App';\n");
  assert.equal(files['src/style.css'], 'saved visual edit');
  assert.deepEqual(Object.keys(files).sort(), ['index.html', 'package.json', 'src/App.tsx', 'src/main.tsx', 'src/style.css']);
  files['index.html']='user edited after repair';
  await ctx.save(later,true);
  assert.equal(files['index.html'],'user edited after repair','runtime status snapshots must not replay old AI source over later edits');
  const structured=[{role:'user',content:[{type:'text',text:'需求'}]},{role:'user',message_type:'error',content:[{type:'text',text:'修复'}],repair_problems:[{title:'one',content:'one'}]}, {role:'assistant',id:'structured-response',content:fixed}];
  await ctx.save(structured,false);
  assert.equal(saved[1].repair_problems.length,1,'structured repair messages must not break title extraction or saving');
});

test('file-only repairs do not fabricate commands, while explicit commands preserve their IDs and order', async () => {
  const ctx = context(); helpers(ctx);
  const actions = { '0': { type: 'file', filePath: 'index.html', content: 'page' } };
  let recorded;
  const executed = [];
  Object.assign(ctx, { workbenchStore: { siteUUID: 'new-project', nowEndingStreaming: false, fixProblems:atom(true), backendPendingRun: atom([]), addAction() {}, updateAction() {}, runAction: action => executed.push(action) },
    isBackendChatLength: atom(0), saveProjectCommands: async (id, commands) => { recorded = { id, commands }; }, toast: { error: message => assert.fail(message) } });
  load(ctx, 'src/utils/addAndRunAction.ts', 'actionsEditor');
  await ctx.api.actionsEditor({ actions: atom(actions) }, 0, 'new-response');
  assert.equal(recorded,undefined);
  assert.equal(executed.length,0);
  actions['7']={type:'shell',content:'npm install'};
  actions['9']={type:'start',content:'npm run dev'};
  await ctx.api.actionsEditor({actions:atom(actions)},0,'new-response');
  assert.equal(recorded.id, 'new-project');
  assert.deepEqual(Array.from(recorded.commands, item => item.command), ['npm install', 'npm run dev']);
  assert.deepEqual(executed.map(item => [item.actionId,item.action.content]), [['7','npm install']]);
  ctx.workbenchStore.fixProblems.set(false);
  executed.length=0;
  await ctx.api.actionsEditor({actions:atom(actions)},0,'new-response');
  assert.deepEqual(executed.map(item => [item.actionId,item.action.content]),[['7','npm install'],['9','npm run dev']]);
  executed.length=0;
  await ctx.api.actionsEditor({actions:atom({'9':{type:'start',content:'npm run dev'},'10':{type:'shell',content:'npm install'}})},0,'new-response');
  assert.deepEqual(executed.map(item => [item.actionId,item.action.content]),[['10','npm install'],['9','npm run dev']], 'an appended missing installation runs before the original start without changing IDs');
  const actual = ctx.api.getHistoryCommands([{ role: 'assistant', content: "<kiwiAction type = 'shell'>cd frontend && pnpm install</kiwiAction><kiwiAction type = 'start'>cd frontend && pnpm run serve</kiwiAction>" }]);
  assert.deepEqual(Array.from(actual, item => [item.command, item.cwd]), [['pnpm install', 'frontend'], ['pnpm run serve', 'frontend']]);
});

test('a failed save does not block subsequent saves', async () => {
  const ctx = context(); load(ctx, 'src/utils/projectSaveQueue.ts', 'queueProjectSave');
  await assert.rejects(ctx.api.queueProjectSave('project', async () => { throw Error('disk'); }));
  let saved = false;
  await ctx.api.queueProjectSave('project', async () => { saved = true; });
  assert(saved);
});

test('saved startup commands survive a fresh persistence read without modifying older projects', async () => {
  const records = new Map();
  const database = {
    transaction() {
      const transaction = { objectStore() {
        return {
          put(record) { records.set(record.key, JSON.parse(JSON.stringify(record))); queueMicrotask(() => transaction.oncomplete?.()); },
          get(key) { const request = {}; queueMicrotask(() => { request.result = records.get(key); request.onsuccess?.(); }); return request; },
        };
      } };
      return transaction;
    },
  };
  const ctx = context({ indexedDB: { open() { const request = {}; queueMicrotask(() => { request.result = database; request.onsuccess?.({ target: request }); }); return request; } } });
  load(ctx, 'src/lib/persistence/db.ts', 'saveProjectCommands, getProjectCommands');
  assert.equal(await ctx.api.getProjectCommands('old-project'), undefined);
  const commands = [{ command: 'pnpm install', cwd: 'frontend', type: 'shell' }, { command: 'pnpm run serve', cwd: 'frontend', type: 'start' }];
  await ctx.api.saveProjectCommands('new-project', commands);
  const restored = await ctx.api.getProjectCommands('new-project');
  assert.deepEqual(JSON.parse(JSON.stringify(restored)), commands);
  assert.equal(records.size, 1);
  assert.equal(records.has('project-commands:old-project'), false);
});
test('DSML artifact envelopes render as cards across every streaming character without leaking source', () => {
  const ctx = context(); helpers(ctx);
  load(ctx, 'src/utils/normalizeArtifactEnvelope.ts', 'normalizeArtifactEnvelope');
  load(ctx, 'src/lib/runtime/message-parser.ts', 'StreamingMessageParser');
  const input = '<｜DSML｜calls><｜DSML｜invoke name="kiwiArtifact id="files-1" title="Files" type="app"><kiwiAction type="file" filePath="src/App.tsx">export default () => null;</kiwiAction><｜DSML｜/invoke><｜DSML｜/calls>';
  const closed = [];
  const parser = new ctx.api.StreamingMessageParser({callbacks:{onActionClose: event => closed.push(event.action)}});
  let output = '';
  for (let n=1;n<=input.length;n++) output += parser.parse('dsml',input.slice(0,n));
  assert.equal(closed.length,1);
  assert.equal(closed[0].filePath,'src/App.tsx');
  assert.ok(!output.includes('DSML'));
  assert.ok(!output.includes('export default'));
  assert.ok(output.includes('__kiwiArtifact__'));
});
