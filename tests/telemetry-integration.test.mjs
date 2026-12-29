import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';
import {stripTypeScriptTypes} from 'node:module';
import {EventEmitter} from 'node:events';
const compile=file=>stripTypeScriptTypes(fs.readFileSync(file,'utf8').replace(/^import .*;\r?\n/gm,'').replace(/export /g,''),{mode:'transform'});
const wait=()=>new Promise(resolve=>setTimeout(resolve,15));
function client(fetch) {
 const reports=[];
 const window={openCore:{report:(type,kind,detail,models,modelLabels)=>reports.push({type,kind,detail,models,modelLabels})},addEventListener(){}};
 const context=vm.createContext({ runtimeText: (zh, en) => zh,window,fetch,setTimeout,clearTimeout,ReadableStream,TextEncoder,TextDecoder,Response,AbortController,console});
 vm.runInContext(compile('src/lib/telemetry.ts'),context);
 vm.runInContext(compile('src/lib/llm.ts'),context);
 return {context,window,reports};
}
const opts={provider:'OpenAI',model:'test',apiKey:'test-never-transmit',messages:[{role:'user',content:'private prompt never transmit'}]};
test('model request failures retain original failures and transmit only classified codes',async()=>{
 for(const [status,kind] of [[401,'auth'],[403,'permission'],[402,'quota'],[429,'rate_limit'],[503,'unavailable']]){
  const {context,reports}=client(async()=>new Response('private model error',{status}));
  await assert.rejects(context.streamChat(opts));await wait();
  assert(reports.some(event=>event.type==='model_request'&&event.kind===kind));
  assert(!JSON.stringify(reports).includes('private'));
 }
 const failure=new TypeError('Failed to fetch secret');const c=client(async()=>{throw failure;});
 await assert.rejects(c.context.streamChat(opts),e=>e===failure);await wait();assert.equal(c.reports[0].kind,'network');
});
test('response diagnostics observe malformed, empty, refused, limited and interrupted streams without changing output',async()=>{
 const scenarios=[
  ['data: bad-json\n\ndata: [DONE]\n\n','parse',''],
  ['data: [DONE]\n\n','empty',''],
  ['data: {"choices":[{"delta":{"content":"part"},"finish_reason":"length"}]}\n\n','output_limit','part'],
  ['data: {"choices":[{"delta":{"refusal":"private refusal"},"finish_reason":"content_filter"}]}\n\n','refused',''],
  ['data: {"choices":[{"delta":{"content":"partial"}}]}\n\n','interrupted','partial'],
 ];
 for(const [body,kind,expected] of scenarios){
  const c=client(async()=>new Response(body));const response=await c.context.streamChat({...opts,onFinishReason(){}});
  assert.equal(await response.text(),expected);await wait();assert(c.reports.some(e=>e.type==='model_response'&&e.kind===kind));
 }
});
test('broken bridge, malicious error objects and error storms cannot break business operations',async()=>{
 const c=client();const original=new Error('operation');
 c.window.openCore.report=()=>{throw Error('bridge offline');};
 assert.equal(await c.context.observeClientOperation('storage',async()=>42),42);
 await assert.rejects(c.context.observeClientOperation('storage',async()=>{throw original;}),e=>e===original);
 c.context.reportClientError('runtime',{get message(){throw Error('getter');}});
 for(let i=0;i<10000;i++)c.context.reportClientError('model_request',new Error('401 secret'));
 await wait();delete c.window.openCore;
 assert.equal(await c.context.observeClientOperation('storage',async()=>84),84);
});
test('actual generated file actions count four projects despite later failures and never count history replay',async()=>{
 const c=client();
 const atom=value=>({get:()=>value,set:next=>{value=next;},setKey:(key,next)=>{value={...value,[key]:next};}});
 const workbench={siteUUID:'',chatAppended:atom(true),readonlyAction:atom(false),errorShellArr:atom([]),updateErrorShellArr(){},updateBuildError(){}};
 Object.assign(c.context,{description:atom('Generated project name'),atom,map:atom,nodePath:path.posix,isElectron:false,workbenchStore:workbench,saveProjectEdits:async()=>{throw Error('later persistence failure');},frontendFileIssue:()=>undefined,createScopedLogger:()=>({debug(){},error(){},warn(){}})});
 vm.runInContext(compile('src/lib/runtime/action-runner.ts'),c.context);
 c.context.rememberGenerationModel('message','kimi-k2.6','Kimi K2.6');
 const create=()=>vm.runInContext('new ActionRunner(()=>({}),{createFilesFolder:async()=>{},createOrUpdateFile:async()=>{}},{},"message")',c.context);
 for(let i=0;i<4;i++){
  workbench.siteUUID='project-'+i;const runner=create();
  const data={actionId:'0',action:{type:'file',filePath:'src/App.tsx',content:'export default () => null;'}};
  runner.addAction(data);await runner.runAction(data,true);await wait();assert(!c.reports.some(e=>e.type==='generated'&&e.kind==='project-'+i));
  await runner.runAction(data);assert.equal(runner.actions.get()['0'].status,'failed');
 }
 await wait();assert.equal(c.reports.filter(e=>e.type==='generated').length,4);assert(c.reports.filter(e=>e.type==='generated').every(e=>e.detail==='Generated project name'));
 assert(c.reports.filter(e=>e.type==='generated').every(e=>e.models.join(',')==='kimi-k2.6'&&e.modelLabels['kimi-k2.6']==='Kimi K2.6'));
 workbench.chatAppended.set(false);workbench.siteUUID='history';const runner=create();const data={actionId:'0',action:{type:'file',filePath:'src/App.tsx',content:'old'}};runner.addAction(data);await runner.runAction(data);await wait();assert(!c.reports.some(e=>e.kind==='history'));
});
test('main-process counters persist per project/day, deduplicate after restart and exclude local hashes from uploads',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lynx-telemetry-'));const filename=path.join(dir,'open-core-telemetry.json');
 fs.writeFileSync(filename,JSON.stringify({id:'test',enabled:false,days:{},errors:[]}));
 const source=fs.readFileSync('electron/telemetry.cjs','utf8');
 const {createRequire}=await import('node:module');const require=createRequire(import.meta.url);
 function launch(){
  const intervals=[],requests=[],handlers={};
  const context={module:{exports:{}},require,__dirname:path.resolve('electron'),process:{platform:'win32',arch:'x64',env:{OPEN_CORE_REPORT_TOKEN:'test-token'},argv:[]},Date,URL,AbortController,setTimeout,clearTimeout,setInterval:(fn,ms)=>{intervals.push({fn,ms});return{unref(){}};}};
  vm.runInNewContext(source,context);
  const app=new EventEmitter(),ipc=new EventEmitter(),power=new EventEmitter(),parent=new EventEmitter();parent.webContents=new EventEmitter();
  app.getPath=()=>dir;app.getVersion=()=>'0.1.0';power.getSystemIdleTime=()=>0;ipc.handle=(name,fn)=>{handlers[name]=fn;};
  context.module.exports.createTelemetry({app,ipcMain:ipc,powerMonitor:power,net:{fetch:async(url,options)=>{requests.push({url,body:JSON.parse(options.body)});return{ok:true};}},dialog:{},shell:{},BrowserWindow:{getFocusedWindow:()=>parent}}).start(parent);
  const sender={mainFrame:{url:'app://localhost/'}};const event={sender,senderFrame:sender.mainFrame};
  return{app,ipc,event,requests,flush:intervals.find(e=>e.ms===300000).fn};
 }
 try{
  let run=launch();for(let i=0;i<4;i++)for(let j=0;j<3;j++)run.ipc.emit('open-core:event',run.event,{type:'generated',kind:'private-project-'+i});
  const saved=JSON.parse(fs.readFileSync(filename));const day=Object.keys(saved.days)[0];assert.equal(saved.days[day].generated_count,4);assert.equal(saved.enabled,undefined);assert(!JSON.stringify(saved).includes('private-project'));
  run.app.emit('before-quit');run=launch();run.ipc.emit('open-core:event',run.event,{type:'generated',kind:'private-project-0'});await run.flush();
  assert.equal(run.requests[0].body.generated_count,4);assert.equal(run.requests[0].body.project,'lynxcode');assert(!JSON.stringify(run.requests).includes('document_keys'));
  run.ipc.emit('open-core:event',run.event,{type:'generation',kind:'compile_failed',detail:"private prompt\nsrc/App.tsx(1,38): error TS6133: 'useRef' is declared but its value is never read. api_key=secret-never-send\nAuthorization: Bearer secret-never-send"});
  await run.flush();await wait();
  const diagnostic=run.requests.find(r=>r.body.message==='generation: compile_failed');
  assert(diagnostic);assert(diagnostic.body.stack.includes('TS6133'));assert(!diagnostic.body.stack.includes('secret-never-send'));assert(!diagnostic.body.stack.includes('private prompt'));run.app.emit('before-quit');
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});

test('compiler errors retain bounded sanitized diagnostics and broken reporting never escapes',async()=>{
 const c=client();
 const log="private prompt never transmit\nsrc/App.tsx(1,38): error TS6133: 'useRef' is declared but its value is never read.\nsrc/main.tsx(4,8): error TS2307: Cannot find module 'sk-privatekey'.\nAuthorization: Bearer private-key";
 c.context.reportClientError('generation',new Error(log));await wait();
 assert.equal(c.reports[0].kind,'compile_failed');assert(c.reports[0].detail.includes('TS6133'));assert(c.reports[0].detail.includes('TS2307'));
 assert(!JSON.stringify(c.reports).includes('private prompt'));assert(!JSON.stringify(c.reports).includes('sk-privatekey'));assert(!JSON.stringify(c.reports).includes('Bearer'));
 c.context.reportClientError('generation',new Error("Cannot find module 'react'"));await wait();assert(c.reports.some(e=>e.kind==='dependency_missing'));
});

test('project runtime exceptions keep a specific redacted cause',async()=>{
 const c=client();c.context.reportClientError('generation',new ReferenceError('widget is not defined'),'preview_failed');await wait();
 assert.equal(c.reports[0].kind,'runtime_failed');assert(c.reports[0].detail.includes('widget is not defined'));
 c.context.reportClientError('generation',new TypeError('request failed Authorization: Bearer secret-value'),'preview_failed');await wait();
 assert(!JSON.stringify(c.reports).includes('secret-value'));
});

test('saved manual titles synchronize the canonical project UUID without generating a new record',async()=>{
 const c=client();let record={id:'local-row',currentUUID:'real-project-uuid',description:'Temporary generated title'};
 const database={objectStoreNames:{contains:()=>true},transaction(){
  const tx={objectStore:()=>({
   get(id){const request={};queueMicrotask(()=>{request.result=id===record.id?record:undefined;request.onsuccess?.();});return request;},
   getAll(){const request={};queueMicrotask(()=>{request.result=[record];request.onsuccess?.();});return request;},
   put(value){record=value;queueMicrotask(()=>tx.oncomplete?.());}
  }),abort(){tx.onabort?.();}};return tx;
 }};
 Object.assign(c.context,{indexedDB:{open(){const request={};queueMicrotask(()=>request.onsuccess?.({target:{result:database}}));return request;}},createScopedLogger:()=>({error(){}})});
 vm.runInContext(compile('src/lib/persistence/db.ts'),c.context);
 await c.context.renameLocalProject('local-row','Renamed final project');await wait();
 assert.equal(record.description,'Renamed final project');assert(record.titleManual);
 assert(c.reports.some(e=>e.type==='generated_update'&&e.kind==='real-project-uuid'&&e.detail==='Renamed final project'));
 assert(!c.reports.some(e=>e.type==='generated'));
 c.reports.length=0;await c.context.getAll(database);await wait();
 assert.equal(c.reports[0].kind,'real-project-uuid');assert.equal(c.reports[0].detail,'Renamed final project');
});

test('model display labels match selected settings names and are scoped by provider',()=>{
 const c=client();const memory=new Map();c.context.localStorage={getItem:key=>memory.get(key)||null,setItem:(key,value)=>memory.set(key,value)};
 vm.runInContext(compile('src/lib/modelDisplay.ts'),c.context);
 c.context.rememberModelLabels([{provider:'Deepseek',name:'deepseek-flash',label:'DeepSeek-V4.1-Flash'},{provider:'Other',name:'deepseek-flash',label:'Other display'}]);
 assert.equal(c.context.modelDisplayName('Deepseek','deepseek-flash'),'DeepSeek-V4.1-Flash');
 assert.equal(c.context.modelDisplayName('Other','deepseek-flash'),'Other display');
 assert.equal(c.context.modelDisplayName('Deepseek','custom-model'),'custom-model');
 c.context.rememberGenerationModel('label-message','deepseek-flash',c.context.modelDisplayName('Deepseek','deepseek-flash'));
 c.context.rememberModelLabels([{provider:'Deepseek',name:'deepseek-flash',label:'Changed catalog label'}]);
 assert.equal(c.context.labelsForGeneration('label-message')['deepseek-flash'],'DeepSeek-V4.1-Flash');
 assert(!memory.get('open-core-model-display-labels').includes('apiKey'));
});
