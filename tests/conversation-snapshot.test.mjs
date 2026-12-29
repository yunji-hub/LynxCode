import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import localEditor from '../exec-service/editor-plugin.mjs';

function helpers() {
  const context=vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),});
  vm.runInContext(stripTypeScriptTypes(fs.readFileSync('src/utils/conversationSnapshot.ts','utf8').replace(/^import .*;\r?\n/gm,'').replace(/export /g,''),{mode:'transform'}),context);
  return context;
}

test('a saved conversation retains the same three repair groups, commands, statuses and errors',()=>{
  const {snapshotConversation,historicalActionStatus}=helpers();
  const groups=[{title:'TS6133',content:'React unused'},{title:'Install failed',content:'npm error ERESOLVE'},{title:'Preview not started',content:'install prerequisite failed'}];
  const messages=[{id:'user',chat_id:'repair',role:'user',message_type:'error',message_content:'all diagnostics',repair_problems:groups,repair_result:{messageId:'repair',status:'failed',details:'ERESOLVE'},content:[{type:'text',text:'保留现有页面'}]},
    {id:'assistant',chat_id:'',role:'assistant',content:'<kiwiArtifact id="fix" title="修复"><kiwiAction type="shell">npm install</kiwiAction><kiwiAction type="start">npm run dev</kiwiAction></kiwiArtifact>'}];
  const actions={'2':{type:'shell',content:'npm install',status:'failed',executed:true,error:'npm error ERESOLVE',abort(){},abortSignal:new AbortController().signal},
    '4':{type:'start',content:'npm run dev',status:'pending',executed:false}};
  const live=snapshotConversation(messages,{assistant:{runner:{actions:{get:()=>actions}}}},{diagnostics:groups,terminal:'npm error ERESOLVE'});
  const restored=JSON.parse(JSON.stringify(live));
  assert.deepEqual(restored[0].repair_problems,groups);
  assert.equal(restored[0].repair_problems.length,3);
  assert.deepEqual(restored[0].content,messages[0].content);
  assert.equal(restored[1].content,messages[1].content);
  assert.equal(restored[1].action_states['2'].error,'npm error ERESOLVE');
  assert.equal(restored[1].action_states['2'].abort,undefined);
  assert.equal(historicalActionStatus(restored[1].action_states['2']).status,'failed');
  assert.equal(historicalActionStatus(restored[1].action_states['4']).status,'aborted');
  assert.deepEqual(restored[1].project_runtime.diagnostics,groups);
  assert.equal(messages[1].action_states,undefined,'saving must not mutate the live input');
});

test('later snapshots replace runtime data without erasing earlier repair metadata',()=>{
  const {snapshotConversation}=helpers();
  const messages=[{role:'user',content:'需求',repair_problems:[{title:'original',content:'original'}],project_runtime:{diagnostics:['old']}},{id:'a',role:'assistant',content:'完整回复'}];
  const result=JSON.parse(JSON.stringify(snapshotConversation(messages,{}, {diagnostics:[],terminal:'build passed'})));
  assert.equal(result[0].repair_problems.length,1);
  assert.equal(result[0].project_runtime,undefined);
  assert.deepEqual(result[1].project_runtime,{diagnostics:[],terminal:'build passed'});
});

test('embedded preview disables browser opening even after CLI/config options are resolved',()=>{
  const plugin=localEditor('/test',{leases:false});
  const config={server:{open:'/tasks',port:3000},preview:{open:true,port:4000}};
  plugin.configResolved(config);
  assert.equal(config.server.open,false);
  assert.equal(config.preview.open,false);
  assert.equal(config.server.port,3000);
  assert.equal(config.preview.port,4000);
});

test('history restoration schedules separate startup after the workbench is ready',()=>{
  const source=fs.readFileSync('src/lib/persistence/useChatHistory.ts','utf8');
  const local=source.slice(source.indexOf('      if (isLocalMode) {'),source.indexOf('      (async () => {',source.indexOf('      if (isLocalMode) {')+60));
  assert.ok(source.includes('workbenchStore.restoreConversationPresentation(localMessages)'));
  assert.ok(local.includes('historyStartup.current ='));
});

test('repair record renders the original problem groups without collapsing them into one log',()=>{
  const source=fs.readFileSync('src/components/chat/MessagesItem.tsx','utf8');
  const start=source.indexOf('  // 这是 历史对话记录中得到的报错信息？');
  const end=source.indexOf('  // 这是从控制台读取终端内容时的报错信息',start);
  const groups=[{title:'TypeScript',content:'TS6133'},{title:'Install',content:'ERESOLVE'},{title:'Start',content:'blocked'}];
  let rendered;
  const ctx=vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),message_type:'error',errorMessageStr:'one combined log',repairProblems:groups,useEffect:fn=>fn(),setFixMessages:value=>{rendered=value;}});
  vm.runInContext(stripTypeScriptTypes(source.slice(start,end),{mode:'transform'}),ctx);
  assert.deepEqual(rendered,groups);
  assert.equal(rendered.length,3);
});

test('desktop window waits for the final history transaction before closing',async()=>{
  const source=fs.readFileSync('electron/main.cjs','utf8');
  const start=source.indexOf('  // Wait for the renderer'),end=source.indexOf('  // 最大化状态同步',start);
  let handler,resolveSave,closes=0,prevented=0;
  const saving=new Promise(resolve=>{resolveSave=resolve;});
  const window={webContents:{isDestroyed:()=>false,isCrashed:()=>false,executeJavaScript:()=>saving},on:(_event,callback)=>{handler=callback;},isDestroyed:()=>false,close:()=>{closes++;}};
  const ctx=vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),mainWindow:window,setTimeout,clearTimeout,dialog:{showErrorBox:()=>assert.fail('save should succeed')}});
  vm.runInContext(source.slice(start,end),ctx);
  handler({preventDefault:()=>{prevented++;}});
  assert.equal(prevented,1);
  assert.equal(closes,0);
  resolveSave();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(closes,1);
});

test('manual editor saves persist to history and disk before clearing the dirty flag',async()=>{
  const source=fs.readFileSync('src/lib/stores/workbench.ts','utf8');
  const start=source.indexOf('  async saveFile('),end=source.indexOf('\n  async saveCurrentDocument(',start);
  const writes=[];
  const ctx=vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),isElectron:true,electronAPI:{writeFile:async(...args)=>writes.push(['disk',...args])},saveProjectEdits:async(...args)=>writes.push(['history',...args])});
  const wrapper='class Harness {#editorStore={documents:{get:()=>({"/home/project/src/App.tsx":{value:"user edit"}})}};#filesStore={saveFile:async()=>{}};siteUUID="project";unsavedFiles={get:()=>new Set(["/home/project/src/App.tsx"]),set:value=>{this.saved=value;}};'+source.slice(start,end)+'};globalThis.harness=new Harness();';
  vm.runInContext(stripTypeScriptTypes(wrapper,{mode:'transform'}),ctx);
  await ctx.harness.saveFile('/home/project/src/App.tsx');
  assert.deepEqual(JSON.parse(JSON.stringify(writes)),[['history','project',{'src/App.tsx':'user edit'}],['disk','project','src/App.tsx','user edit']]);
  assert.equal(ctx.harness.saved.size,0);
});

test('sending a new message after history restore keeps old messages on the read-only parser',()=>{
  const source=fs.readFileSync('src/lib/hooks/useMessageParser.ts','utf8');
  const start=source.indexOf('  const parseMessages ='),end=source.indexOf('\n  return { parsedMessages',start);
  let live=false;
  const calls=[];
  const parser=kind=>({reset(){},parse(key){calls.push([kind,key]);return '';}});
  const ctx=vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),workbenchStore:{chatAppended:{get:()=>live}},liveMessageParser:parser('live'),historyMessageParser:parser('history'),
    parserStateRef:{current:{mode:null,first:true}},historicalMessageKeys:{current:new Set()},parsedMessageKeys:{current:new Map()},setParsedMessages(){},useCallback:fn=>fn});
  vm.runInContext(stripTypeScriptTypes(source.slice(start,end),{mode:'transform'}),ctx);
  const old={id:'old',role:'assistant',content:'saved commands'};
  ctx.messages=[old];vm.runInContext('parseMessages(messages,false)',ctx);
  live=true;ctx.messages=[old,{id:'new',role:'assistant',content:'new files'}];vm.runInContext('parseMessages(messages,true)',ctx);
  assert.deepEqual(calls,[['history','old'],['history','old'],['live','new']]);
});

test('history autosave updates presentation without replaying old AI files',()=>{
  const source=fs.readFileSync('src/components/chat/Chat.client.tsx','utf8').replace(/\r\n/g,'\n');
  const start=source.indexOf('    useEffect(() => {\n      if (!messages.length) return;');
  const end=source.indexOf('    const clearPreviewPopupTimer',start);
  assert.ok(start>=0 && end>start);
  const {snapshotConversation}=helpers();
  const calls=[];
  const store=value=>({get:()=>value,listen:()=>()=>{}});
  const ctx=vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),useEffect:fn=>fn(),messages:[{id:'old',role:'assistant',content:'old AI source'}],initialMessages:[{}],isLoading:false,
    workbenchStore:{siteUUID:'project',artifacts:store({}),errorShellArr:store([]),kiwiTerminalContent:store(''),saveAllFiles:async()=>{}},
    snapshotConversation,flushProjectSaves:async()=>{},storeMessageHistory:async(messages,saveFiles)=>{calls.push({messages,saveFiles});},
    toast:{error(){}},setTimeout:()=>0,clearTimeout(){},window:{addEventListener(){},removeEventListener(){}}});
  const body=stripTypeScriptTypes(source.slice(start,end),{mode:'transform'});
  vm.runInContext(body,ctx);
  assert.equal(calls[0].saveFiles,false);
  ctx.messages=[...ctx.messages,{id:'new',role:'assistant',content:'new AI source'}];
  vm.runInContext(body,ctx);
  assert.equal(calls[1].saveFiles,true);
});

test('history startup error toast expires, is dismissible and omits the full stack trace',async()=>{
  const {updates}=await historyNoticeHarness();
  assert.equal(updates.length,1);
  assert.equal(updates[0].autoClose,5000);
  assert.equal(updates[0].closeButton,true);
  assert.equal(updates[0].closeOnClick,true);
  assert.ok(!updates[0].render.includes('SECRET_LONG_STACK'));
});

test('a later repair/preview clears old startup notifications and suppresses late failures',async()=>{
  for(const event of ['preview','repair']){
    const {updates,dismissed,unsubscribed}=await historyNoticeHarness(event);
    assert.equal(updates.length,0);
    assert.ok(dismissed.length>0);
    assert.equal(unsubscribed.length,2);
  }
});

async function historyNoticeHarness(recovery){
 const source=fs.readFileSync('src/lib/persistence/useChatHistory.ts','utf8').replace(/\r\n/g,'\n');
 const start=source.indexOf('  useEffect(() => {\n    const startup');
 const end=source.indexOf('  }, [ready, initialMessages]);',start)+'  }, [ready, initialMessages]);'.length;
 const updates=[],dismissed=[],unsubscribed=[];let cleanup,preview,repair,reject;
 const workbenchStore={siteUUID:'project',previews:{listen:fn=>{preview=fn;return()=>unsubscribed.push('preview');}},repairResult:{listen:fn=>{repair=fn;return()=>unsubscribed.push('repair');}},restartHistory:()=>new Promise((_,fail)=>{reject=fail;})};
 const ctx=vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),useEffect:fn=>{cleanup=fn();},historyStartup:{current:{project:'project',files:{}}},ready:true,initialMessages:[],historyStartupStarted:{current:false},workbenchStore,getProjectCommands:async()=>[],resolveHistoryCommands:()=>[{type:'start',command:'npm run dev'}],toast:{loading:()=>1,update:(_,value)=>updates.push(value),dismiss:id=>dismissed.push(id)}});
 vm.runInContext(stripTypeScriptTypes(source.slice(start,end),{mode:'transform'}),ctx);
 await new Promise(resolve=>setImmediate(resolve));
 if(recovery==='preview')preview('http://localhost:5173/');
 if(recovery==='repair')repair({status:'passed'});
 reject(new Error('SECRET_LONG_STACK'));
 await new Promise(resolve=>setImmediate(resolve));
 cleanup();
 return{updates,dismissed,unsubscribed};
}
