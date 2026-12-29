import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { stripTypeScriptTypes } from 'node:module';

function load(file, globals = {}) {
  const context = vm.createContext({ runtimeText: (zh, en) => zh,reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(), ...globals});
  const source = fs.readFileSync(file, 'utf8').replace(/^import .*;\r?\n/gm, '')
    .replace(/export /g, '').replace(/import.meta.hot/g, 'undefined');
  vm.runInContext(stripTypeScriptTypes(source, { mode: 'transform' }), context);
  return context;
}
function terminal() {
  const atom = (value) => ({ get: () => value, set: (next) => { value = next; } });
  const ctx = load('src/lib/stores/terminal.ts', {
    atom, newKiwiShellProcess: () => ({}), regexCaptureError: /error/i,
    isIgnoredError: () => false,
    workbenchStore: {setFixProblems: () => {throw new Error('diagnostics must not release repair lock');}},
  });
  return vm.runInContext('new TerminalStore()', ctx);
}
const helpers = () => load('src/utils/repairValidation.ts');

test('new diagnostic rounds discard old errors and reject late output from a previous preview', () => {
  const store = terminal();
  const first = store.beginDiagnosticRound();
  store.setKiwiTerminalContent('error TS2305: old missing export', first);
  assert.equal(store.errorShellArr.get().length, 1);
  const second = store.beginDiagnosticRound();
  store.setKiwiTerminalContent('error from old dev server', first);
  assert.equal(store.errorShellArr.get().length, 0);
  store.setKiwiTerminalContent('build succeeded', second);
  assert.equal(store.buildError.get(), false);
  store.setKiwiTerminalContent('error TS2305: new error', second);
  assert.equal(store.buildError.get(), true);
  store.setKiwiTerminalContent('');
  assert.equal(store.errorShellArr.get().length, 0);
  assert.equal(store.buildError.get(), false);
});

test('repair diagnostics retain useful source context and deduplicate repeated terminal lines', () => {
  const { collectRepairDiagnostics } = helpers();
  const text = 'src/Sidebar.tsx\nerror TS2305: icons has no exported member CodeIcon\nimport { CodeIcon } from "./icons";';
  const result = collectRepairDiagnostics([{title:'error',content:text},{title:'error',content:text}],/error/i,()=>false);
  assert.ok(result.includes('src/Sidebar.tsx'));
  assert.ok(result.includes('import { CodeIcon }'));
  assert.equal(result.match(/TS2305/g).length, 1);
  assert.equal(collectRepairDiagnostics([], /error/i, () => false), '');
});

test('validation waits for writes and saves, then selects the project checks instead of trusting model commands', async () => {
  const { validateRepair, repairValidationCommand } = helpers();
  const order = [];
  const files = {'package.json':JSON.stringify({scripts:{typecheck:'tsc --noEmit',build:'vite build'}})};
  await validateRepair({waitForWrites:async()=>order.push('writes'),save:async()=>order.push('save'),files:()=>files,
    isCurrent:()=>true,execute:async(command)=>{order.push(command);return {exitCode:0,output:'ok'};}});
  assert.deepEqual(order,['writes','save','npm run typecheck && npm run build']);
  assert.equal(repairValidationCommand({'package.json':'{"scripts":{"build":"vite build"}}'}),'npm run build');
  assert.throws(()=>repairValidationCommand({'package.json':'{"scripts":{"dev":"vite"}}'}),/no build script/);
});

test('failed file writes, missing execution, nonzero exit and changed source cannot report success', async () => {
  const { validateRepair } = helpers();
  const files = {'package.json':'{"scripts":{"build":"vite build"}}'};
  const base = {waitForWrites:async()=>{},save:async()=>{},files:()=>files,isCurrent:()=>true,execute:async()=>({exitCode:0,output:''})};
  await assert.rejects(validateRepair({...base,save:async()=>{throw new Error('disk write failed');}}),/disk write failed/);
  await assert.rejects(validateRepair({...base,execute:async()=>undefined}),/did not complete/);
  await assert.rejects(validateRepair({...base,execute:async()=>({exitCode:1,output:'error TS2305'})}),/TS2305/);
  let changed = false;
  await assert.rejects(validateRepair({...base,files:()=>({...files,'App.tsx':changed?'new':'old'}),execute:async()=>{changed=true;return {exitCode:0,output:''};}}),/Source changed/);
  await assert.rejects(validateRepair({...base,isCurrent:()=>false}),/project changed/);
});

test('a real missing-export build fails, then validates freshly written repair rather than old source', async () => {
  const { validateRepair } = helpers();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(),'lynx-repair-'));
  const files = {'package.json':'{"scripts":{"build":"node check.mjs"}}','icons.mjs':'export const CloseIcon = 1;'};
  const options = {isCurrent:()=>true, files:()=>({...files}),waitForWrites:async()=>{},
    save:async()=>{for(const [name,content] of Object.entries(files))fs.writeFileSync(path.join(directory,name),content);},
    execute:async()=>{try {await promisify(execFile)(process.execPath,['check.mjs'],{cwd:directory});return {exitCode:0,output:''};}
      catch(error){return {exitCode:error.code,output:error.stderr};}}};
  try {
    fs.writeFileSync(path.join(directory,'check.mjs'),'import { CodeIcon } from "./icons.mjs"; console.log(CodeIcon);');
    await assert.rejects(validateRepair(options),/CodeIcon/);
    await validateRepair({...options,waitForWrites:async()=>{files['icons.mjs']='export const CodeIcon = 1;';}});
  } finally {
    assert.equal(path.dirname(directory), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith('lynx-repair-'));
    fs.rmSync(directory,{recursive:true,force:true});
  }
});

test('repair locking is acquired before awaiting and a second click cannot submit concurrently', async () => {
  const source=fs.readFileSync('src/components/chat/MessagesItem.tsx','utf8');
  const start=source.indexOf('  const attemptFix =');
  const end=source.indexOf('\n  useEffect(',start);
  let locked=false, submissions=0, finish;
  const pending=new Promise(resolve=>{finish=resolve;});
  const ctx=vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),buildComplete:false,generationBusy:false,managerNum:0,previousError:{current:''},hasAttemptedFix:{current:false},
    attemptFixRef:{current:null},attemptFixValue:'',chatStore:{setKey(){}},toast:{error(){},info(){}},t:x=>x,toastConfigNone:{},
    setFixMessages(){},setFixErrorLines(){},setAttemptFixValue(){},collectRepairDiagnostics:()=> 'error TS2305',repairProblemGroups:()=>[{title:'error',content:'error TS2305'}],isIgnoredError:()=>false,regexCaptureError:/error/i,errorKey:x=>x,
    workbenchStore:{siteUUID:'project',fixProblems:{get:()=>locked},currentView:{get:()=> 'code'},setFixProblems:value=>{locked=value;},
      waitForActions:async()=>{},saveAllFiles:async()=>{},getFileModifcations:()=>undefined,errorShellArr:{get:()=>[]}},
    append:async()=>{submissions++;await pending;},
  });
  vm.runInContext(stripTypeScriptTypes(source.slice(start,end),{mode:'transform'}),ctx);
  const first=vm.runInContext('attemptFix(false)',ctx);
  assert.equal(locked,true);
  await vm.runInContext('attemptFix(false)',ctx);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(submissions,1);
  assert.equal(locked,true);
  finish();await first;
  assert.equal(locked,false);
});

test('model repair context includes current source and current errors, without repeating historical error instructions', () => {
  const source=fs.readFileSync('src/lib/hooks/useChat.ts','utf8');
  const start=source.indexOf('  const buildLlmMessages =');
  const end=source.indexOf('\n  const append =',start);
  const ctx=vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),
    historyMessages:[{role:'user',content:'original requirements'},{role:'user',message_type:'error',message_content:'OLD_ERROR',content:'preserve the header'}],
    extractUserText:x=>x,extractUserImages:()=>[],textContextSize:()=>0,
    workbenchStore:{files:{get:()=>({'/home/project/icons.ts':{type:'file',content:'LATEST_EXPORT',isBinary:false}})}},
  });
  vm.runInContext(stripTypeScriptTypes(source.slice(start,end),{mode:'transform'}),ctx);
  const messages=vm.runInContext('buildLlmMessages("CURRENT_ERROR",[])',ctx);
  const serialized=JSON.stringify(messages);
  assert.ok(serialized.includes('original requirements'));
  assert.ok(serialized.includes('LATEST_EXPORT'));
  assert.ok(serialized.includes('CURRENT_ERROR'));
  assert.ok(!serialized.includes('OLD_ERROR'));
  assert.ok(serialized.includes('preserve the header'));
});

function workbenchHarness({ wait = async()=>{}, write = async()=>{}, exitCode = 0 } = {}) {
  const source=fs.readFileSync('src/lib/stores/workbench.ts','utf8');
  const start=source.indexOf('  async verifyRepair(');
  const end=source.indexOf('\n  getFileModifcations()',start);
  const calls=[], states=[];
  const files={
    '/home/project/package.json':{type:'file',content:'{"scripts":{"build":"vite build","dev":"vite"}}'},
    '/home/project/icons.ts':{type:'file',content:'export const CodeIcon = 1;'},
  };
  const ctx=vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),validateRepair:helpers().validateRepair,isElectron:true,electronAPI:{writeFile:write},setTimeout});
  vm.runInContext(stripTypeScriptTypes('class Harness { #previewsStore = {};\n'+source.slice(start,end)+'\n};globalThis.harness = new Harness();',{mode:'transform'}),ctx);
  const harness=ctx.harness;
  Object.assign(harness,{
    siteUUID:'project',fixProblems:{get:()=>true},repairResult:{set:value=>states.push(value)},files:{get:()=>files},
    waitForActions:wait,saveAllFiles:async()=>{},artifacts:{get:()=>({response:{runner:{actions:{get:()=>({})}}}})},
    kiwiTerminal:{ready:async()=>{},executeCommand:async(command,_previews,_id,type)=>{calls.push([command,type]);return {exitCode,output:exitCode?'error TS2305':''};}},
    updateErrorShellArr:value=>calls.push(['errors',value.length]),updateBuildError:value=>calls.push(['buildError',value]),
  });
  return {harness,calls,states,files};
}

test('workbench validation waits for file actions and disk writes before building, then restores the preview', async () => {
  let release;
  const barrier=new Promise(resolve=>{release=resolve;});
  const writes=[];
  const {harness,calls,states}=workbenchHarness({wait:()=>barrier,write:async(project,file,content)=>writes.push([project,file,content])});
  const promise=harness.verifyRepair('repair-request','project','response',{'icons.ts':'export const CodeIcon = 1;'});
  assert.equal(calls.length,0);
  assert.equal(states[0].status,'verifying');
  release(); await promise;
  assert.equal(writes.length,2);
  assert.deepEqual(calls.filter(call => !['errors','buildError'].includes(call[0])),[['npm run build','repair-validation'],['npm run dev','start']]);
  assert.equal(states.at(-1).status,'passed');
});

test('workbench never starts validation after disk-write failure or restarts preview after failed build', async () => {
  const failedWrite=workbenchHarness({write:async()=>{throw new Error('disk failure');}});
  await assert.rejects(failedWrite.harness.verifyRepair('request','project','response',{}),/disk failure/);
  assert.equal(failedWrite.calls.filter(call => !['errors','buildError'].includes(call[0])).length,0);
  assert.equal(failedWrite.states.at(-1).status,'failed');
  const failedBuild=workbenchHarness({exitCode:1});
  await assert.rejects(failedBuild.harness.verifyRepair('request','project','response',{}),/TS2305/);
  assert.equal(failedBuild.calls.filter(call => !['errors','buildError'].includes(call[0])).length,1);
  assert.equal(failedBuild.states.at(-1).status,'failed');
});


test('parser syntax diagnostics preserve exact source location and code rather than Babel stack frames', () => {
  const { collectRepairDiagnostics } = helpers();
  const captureContext = load('src/utils/captureError.ts');
  const capture = vm.runInContext('({regexCaptureError, isIgnoredError})', captureContext);
  const text = '[plugin:lynx-local-editor] Unexpected token, expected "," (179:116)\nC:/Users/test/project/src/pages/Document.tsx:179:116\n177| <div>\n178| <label>Type</label>\n179| <select onChange={e => setForm({ type: e.target.value as DocumentType )}>\n   | ^\n180| </select>\n' + Array(100).fill('    at TypeScriptParserMixin.raise (node_modules/@babel/parser/lib/index.js:6624:19)').join('\n');
  const result = collectRepairDiagnostics([{title:'parser',content:text}], capture.regexCaptureError, capture.isIgnoredError);
  assert.match(result, /Unexpected token/);
  assert.match(result, /Document.tsx:179:116/);
  assert.match(result, /setForm/);
  assert.ok(!result.includes('TypeScriptParserMixin'));
  assert.equal(capture.isIgnoredError('    at TypeScriptParserMixin.raise (parser.js:1)'), true);
});

test('failed verification keeps earliest causal error even with a long parser stack', async () => {
  const { validateRepair } = helpers();
  const output = 'src/pages/Document.tsx:179:116 Unexpected token\n' + '    at parser internal frame\n'.repeat(2000);
  await assert.rejects(validateRepair({waitForWrites:async()=>{}, save:async()=>{},
    files:()=>({'package.json':'{"scripts":{"build":"vite build"}}'}), isCurrent:()=>true,
    execute:async()=>({exitCode:1,output})}), /Document.tsx:179:116 Unexpected token/);
});


test('failed repair publishes fresh verification diagnostics and remembers attempted files', async () => {
  const {harness,states,calls} = workbenchHarness({exitCode:1});
  await assert.rejects(harness.verifyRepair('request','project','response',{'icons.ts':'export const CodeIcon = 1;'}), /TS2305/);
  const result = states.at(-1);
  assert.equal(result.status, 'failed');
  assert.match(result.details, /TS2305/);
  assert.deepEqual(Array.from(result.changedFiles), ['icons.ts']);
  assert.ok(calls.some(call => call[0] === 'errors' && call[1] === 1));
  assert.ok(calls.some(call => call[0] === 'buildError' && call[1] === true));
});

test('preview restart failure cannot pass repair or discard its cause', async () => {
  const {harness,states} = workbenchHarness();
  harness.kiwiTerminal.executeCommand = async (_cmd,_previews,_id,type) => type === 'start'
    ? {exitCode:1,output:'EADDRINUSE: preview could not bind port'} : {exitCode:0,output:'build ok'};
  await assert.rejects(harness.verifyRepair('request','project','response',{}), /EADDRINUSE/);
  assert.equal(states.at(-1).status, 'failed');
  assert.match(states.at(-1).details, /EADDRINUSE/);
  assert.ok(!states.some(state => state.status === 'passed'));
});


test('compiler diagnostics take priority over repeated verification wrapper lines', () => {
  const {repairFailureDetails,repairProblemGroups} = helpers();
  const output = 'Repair verification failed\n[exec] Running: npm run build\n> tsc && vite build\n' + '\n'.repeat(40) + 'src/App.tsx(12,4): error TS2322: Type string is not assignable to number.\n[execution error] Verification exited with code 1';
  assert.match(repairFailureDetails(output,1), /App.tsx.*TS2322/);
  assert.ok(!repairFailureDetails(output,1).includes('No specific compiler'));
  const groups = repairProblemGroups([{content:output},{content:output}],/error|failed/i,()=>false);
  assert.equal(groups.length,1);
  assert.match(groups[0].title,/TS2322/);
  assert.match(repairFailureDetails('> tsc && vite build\n',1),/No specific compiler diagnostic/);
});

test('unchanged failed repairs retain failure and explain lack of progress, while dependency-only success is allowed', async () => {
  const failed = workbenchHarness({exitCode:1});
  await assert.rejects(failed.harness.verifyRepair('request','project','response',{},{}),/TS2305/);
  assert.match(failed.states.at(-1).details,/No source changes/);
  const passed = workbenchHarness();
  await passed.harness.verifyRepair('request','project','response',{},{});
  assert.equal(passed.states.at(-1).status,'passed');
});


test('malformed repair envelope goes to format retry rather than unbounded output continuation', () => {
  const source = fs.readFileSync('src/lib/hooks/useChat.ts','utf8');
  const start = source.indexOf('              const envelopeOnly =');
  const end = source.indexOf('              contentAccumulator = normalizeArtifactEnvelope',start);
  const context = vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),generationNeedsContinuation: () => false,contentAccumulator:'[kiwiArtifact id="fix" title="Fix types"> raw code',finishReason:'length',unfinished:false});
  vm.runInContext(source.slice(start,end),context);
  context.contentAccumulator = '<kiwiArtifact id="ok"><kiwiAction type="shell">npm run build</kiwiAction></kiwiArtifact>\n[kiwiArtifact id="broken">';
  vm.runInContext('{'+source.slice(start,end)+'}',context);
  assert.ok(source.includes('For repairs, output only the changed files'));
});


test('independent diagnostic blocks are retained while duplicate wrappers are grouped', () => {
  const {repairProblemGroups,repairFailureDetails} = helpers();
  const groups = repairProblemGroups([{content:'error TS2322: wrong prop'},{content:'error TS2305: missing export'}], /error/i,()=>false);
  assert.equal(groups.length,2);
  const output = 'error TS2322: first\n'+'context\n'.repeat(100)+'error TS2305: second';
  assert.match(repairFailureDetails(output,1),/TS2305/);
});

test('new preview errors during restart cannot be erased or marked repaired', async () => {
  const {harness,states} = workbenchHarness();
  let previewError = false;
  harness.buildError = {get:()=>previewError};
  harness.kiwiTerminal.executeCommand = async (_command,_previews,_id,type) => {
    if (type === 'start') previewError = true;
    return {exitCode:0,output:'ready'};
  };
  await assert.rejects(harness.verifyRepair('request','project','response',{}),/新错误/);
  assert.equal(states.at(-1).status,'failed');
});

test('missing build diagnostics trigger one verbose check and preserve both logs', async () => {
  const {validateRepair} = helpers();
  const commands = [];
  const files = {'package.json':'{"scripts":{"build":"tsc && vite build"}}'};
  await assert.rejects(validateRepair({waitForWrites:async()=>{},save:async()=>{},files:()=>files,isCurrent:()=>true,
    execute:async command=>{commands.push(command);return {exitCode:1,output:commands.length===1?'[exec] Running: npm run build':'silent build'};}}), error => {
      assert.match(error.message,/LYNX_DIAGNOSTICS_MISSING/);
      assert.match(error.message,/Running: npm run build/);
      assert.match(error.message,/silent build/);
      return true;
    });
  assert.deepEqual(commands,['npm run build','npm --loglevel verbose --foreground-scripts run build']);
});

test('verbose verification exposes compiler cause and may pass a transient failure without changing source', async () => {
  const {validateRepair} = helpers();
  for (const code of [0,1]) {
    let calls = 0;
    const operation = validateRepair({waitForWrites:async()=>{},save:async()=>{},files:()=>({'package.json':'{"scripts":{"build":"vite build"}}'}),isCurrent:()=>true,
      execute:async()=>++calls===1?{exitCode:1,output:''}:{exitCode:code,output:code?'src/App.tsx: error TS2322: wrong type':'built successfully'}});
    if(code) await assert.rejects(operation,/TS2322/); else await operation;
    assert.equal(calls,2);
  }
});

test('verification log collection keeps causes beyond wrapper context window', () => {
  const {collectRepairDiagnostics} = helpers();
  const log = 'Repair verification failed\n'+'context\n'.repeat(40)+'sh: vite: not found';
  assert.match(collectRepairDiagnostics([{content:log}],/failed/i,()=>false),/vite: not found/);
});

test('Tailwind configuration checks catch missing utility pipeline and major-version mismatch', () => {
  const {projectStyleIssues} = helpers();
  const files = {'package.json':'{"devDependencies":{"tailwindcss":"^3.4.0"}}','src/App.tsx':'export default () => <div className="flex p-4"/>;','src/index.css':'body {background: black}'};
  assert.equal(projectStyleIssues(files).length,2);
  files['src/index.css'] = '@tailwind base; @tailwind components; @tailwind utilities;';
  files['postcss.config.js'] = 'export default {plugins: {tailwindcss: {}, autoprefixer: {}}}';
  assert.equal(projectStyleIssues(files).length,0);
  files['package.json'] = '{"devDependencies":{"tailwindcss":"^4.0.0"}}';
  assert.equal(projectStyleIssues(files).length,2);
  files['src/index.css'] = '@import "tailwindcss";';
  files['postcss.config.js'] = 'export default {plugins: {"@tailwindcss/postcss": {}}}';
  assert.equal(projectStyleIssues(files).length,0);
  assert.equal(projectStyleIssues({'src/App.tsx':files['src/App.tsx']}).length,0);
});

test('nonportable speculative dependency deletion is rejected but normal installs are allowed', () => {
  const {frontendCommandIssue} = load('src/utils/frontendScope.ts');
  assert.match(frontendCommandIssue('rm -rf node_modules package-lock.json && npm install'), /not portable/);
  assert.match(frontendCommandIssue('npm run build && rm -rf node_modules && npm install'), /not portable/);
  assert.equal(frontendCommandIssue('npm install'),undefined);
});

test('a failed prerequisite action blocks later preview and preserves a specific failure', async () => {
  const atom = value => ({get:()=>value,set:next=>{value=next;}});
  const map = value => ({get:()=>value,setKey:(key,next)=>{value[key]=next;}});
  const errors=[];
  const context = load('src/lib/runtime/action-runner.ts', {atom,map,setTimeout,clearTimeout,createScopedLogger:()=>({error:()=>{}}),console:{error:()=>{}},frontendCommandIssue:()=>undefined,
    workbenchStore:{errorShellArr:{get:()=>errors},updateErrorShellArr:next=>errors.splice(0,errors.length,...next),updateBuildError(){}}});
  const runner = vm.runInContext('new ActionRunner(()=>{}, {}, {}, "response")',context);
  runner.actions.setKey('install',{type:'shell',status:'failed',content:'npm install',error:'install failed'});
  runner.actions.setKey('preview',{type:'start',status:'pending',content:'npm run dev',abortSignal:{aborted:false}});
  await runner.runAction({actionId:'preview',action:{type:'start',content:'npm run dev'}});
  assert.equal(runner.actions.get().preview.status,'failed');
  assert.match(runner.actions.get().preview.error,/前置命令执行失败/);
  assert.match(errors[0].content,/npm run dev/);
});

test('stylesheet validation follows entry imports instead of accepting an unused CSS file', () => {
  const {projectStyleIssues} = helpers();
  const files = {
    'package.json':'{"devDependencies":{"tailwindcss":"^3.4.0"}}',
    'index.html':'<script type="module" src="/src/main.tsx"></script>',
    'src/main.tsx':'import App from "./App"; import "./App.css";',
    'src/App.tsx':'export default () => <div className="flex grid p-4"/>;',
    'src/App.css':'body {background: black}',
    'src/index.css':'@tailwind base; @tailwind components; @tailwind utilities;',
    'postcss.config.js':'export default {plugins: {tailwindcss: {}}}',
  };
  assert.match(projectStyleIssues(files).join('\n'),/not imported/);
  files['src/App.css']='@import "./index.css";';
  assert.equal(projectStyleIssues(files).length,0);
  files['src/main.tsx']='import "@/index.css";';
  assert.equal(projectStyleIssues(files).length,0,'an unresolved alias is left to the compiler');
});

test('npm lifecycle wrappers alone are not source diagnostics, concrete causes still are', () => {
  const {hasBuildDiagnostic} = helpers();
  assert.equal(hasBuildDiagnostic('npm error code 1\nnpm error command failed\nnpm error command sh -c tsc && vite build\nnpm error A complete log can be found in cache'),false);
  assert.equal(hasBuildDiagnostic('npm error code ENOENT\nnpm error Could not read package.json'),true);
  assert.equal(hasBuildDiagnostic('src/App.tsx(5,3): error TS2322: wrong type'),true);
  const {collectRepairDiagnostics} = helpers();
  assert.match(collectRepairDiagnostics([{title:'Execution error',content:'进程意外结束，返回码 1'}],/error/i,()=>false),/返回码 1/);
});

test('portable command validation rejects broken chains and leaves valid npm commands intact', () => {
  const {frontendCommandIssue} = load('src/utils/frontendScope.ts');
  for (const command of ['&& npm install','npm install &&','NODE_ENV=production npm run build','chmod +x script','cd project || npm install','cd project; npm install','npm install && npm run dev']) {
    assert.ok(frontendCommandIssue(command),command);
  }
  for (const command of ['npm install','npm ci','npm run build','npm run start','cd frontend && npm install']) assert.equal(frontendCommandIssue(command),undefined,command);
  const {parseCommandCwd} = load('src/utils/commandCwd.ts');
  assert.equal(parseCommandCwd('cd "front end" && npm install').cwd,'front end');
  assert.equal(parseCommandCwd('cd missing || npm install').command,'cd missing || npm install');
});

test('late preview failures invalidate a passed repair and retain multiple causes', () => {
  const source=fs.readFileSync('src/lib/stores/workbench.ts','utf8');
  const start=source.indexOf('  recordPreviewError('), end=source.indexOf('\n  async verifyRepair(',start);
  let result={messageId:'repair',status:'passed'},errors=[];
  const context=vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),});
  vm.runInContext(stripTypeScriptTypes('class Harness {\n'+source.slice(start,end)+'\n};globalThis.harness=new Harness();',{mode:'transform'}),context);
  Object.assign(context.harness,{errorShellArr:{get:()=>errors},updateErrorShellArr:next=>{errors=next;},updateBuildError(){},repairResult:{get:()=>result,set:next=>{result=next;}}});
  context.harness.recordPreviewError({message:'Stylesheet load error',stack:'Stylesheet load error: index.css'});
  context.harness.recordPreviewError({message:'Render failed'});
  context.harness.recordPreviewError({message:'Render failed'});
  assert.equal(result.status,'failed');
  assert.match(result.details,/index.css/);
  assert.equal(errors.length,2);
});

test('replacement responses cancel pending commands without running or diagnosing them', async () => {
  const atom = value => ({get:()=>value,set:next=>{value=next;}});
  const map = value => ({get:()=>value,setKey:(key,next)=>{value[key]=next;}});
  let streaming=true, validations=0, starts=0;
  const context=load('src/lib/runtime/action-runner.ts',{atom,map,setTimeout,clearTimeout,AbortController,
    createScopedLogger:()=>({error(){}}),frontendCommandIssue:()=>{validations++;},console:{error(){}},
    workbenchStore:{get nowEndingStreaming(){return streaming;},readonlyAction:atom(false)}});
  const runner=vm.runInContext('new ActionRunner(()=>{}, {}, {}, "response")',context);
  const data={actionId:'preview',action:{type:'start',content:'npm run dev'}};
  runner.addAction(data);
  const pending=runner.runAction(data);
  await new Promise(resolve=>setTimeout(resolve,10));
  runner.cancelPendingCommands();
  streaming=false;
  await pending;
  assert.equal(runner.actions.get().preview.status,'aborted');
  assert.equal(validations,0);
});

test('recovery install and explicit clicks execute despite old failures and future failed starts', async () => {
  const atom=value=>({get:()=>value,set:next=>{value=next;}});
  const map=value=>({get:()=>value,setKey:(key,next)=>{value[key]=next;}});
  const calls=[],errors=[];
  let fail=true;
  const workbenchStore={readonlyAction:atom(false),handlerRunCommand:atom(true),chatAppended:atom(true),buildError:atom(true),
    errorShellArr:{get:()=>errors},updateErrorShellArr:next=>errors.splice(0,errors.length,...next),updateBuildError(){},saveAllFiles:async()=>{}};
  const shell={ready:async()=>{},terminal:{},executeCommand:async command=>{calls.push(command);return {exitCode:fail?1:0,output:fail?'npm error EAI_AGAIN: registry unavailable':'ok'};}};
  const ctx=load('src/lib/runtime/action-runner.ts',{atom,map,setTimeout,clearTimeout,AbortController,workbenchStore,isElectron:true,isManage:{get:()=>0},
    editRunAction:{set(){}},parseCommandCwd:()=>({cwd:''}),WORK_DIR:'/home/project',frontendCommandIssue:()=>undefined,createScopedLogger:()=>({error(){},debug(){}}),console:{error(){}}});
  ctx.shell=shell;
  const runner=vm.runInContext('new ActionRunner(()=>shell, {files:{get:()=>({"/home/project/package.json":{}})}}, {}, "response")',ctx);
  const add=async(id,type,content)=>{const data={actionId:id,action:{type,content}};runner.addAction(data);await runner.runAction(data);};
  await add('0','shell','npm install');
  await add('1','start','npm run dev');
  assert.deepEqual(calls,['npm install']);
  assert.match(runner.actions.get()['1'].error,/EAI_AGAIN/);
  fail=false;
  assert.equal(await runner.runStartEditAction('0'),true,'manual install retry must ignore the failed later start');
  assert.equal(await runner.runStartEditAction('1'),true);
  assert.deepEqual(calls,['npm install','npm install','npm run dev']);
  await add('2','shell','npm install');
  await add('3','start','npm run dev');
  assert.equal(runner.actions.get()['3'].status,'complete');
  assert.deepEqual(calls,['npm install','npm install','npm run dev','npm install','npm run dev']);
});

test('manual command routing selects the clicked action, supports string IDs, and rejects missing commands', async () => {
  const source=fs.readFileSync('src/utils/addAndRunAction.ts','utf8');
  const start=source.indexOf('export const customerRunCommand ='),end=source.indexOf('// 过滤几乎相同的命令',start);
  const calls=[];
  const ctx=vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),workbenchStore:{artifacts:{get:()=>({response:{runner:{actions:{get:()=>({first:{type:'shell',content:'npm install'},second:{type:'shell',content:'npm install'}})},runStartEditAction:async id=>{calls.push(id);return true;}}}})}}});
  vm.runInContext(stripTypeScriptTypes(source.slice(start,end).replace('export ',''),{mode:'transform'}),ctx);
  assert.equal(await vm.runInContext('customerRunCommand("npm install","response","second")',ctx),true);
  assert.deepEqual(calls,['second']);
  await assert.rejects(vm.runInContext('customerRunCommand("missing","response")',ctx),/指令已失效/);
  assert.equal(calls.length,1);
});
