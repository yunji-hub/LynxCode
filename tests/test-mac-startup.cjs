const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const {EventEmitter} = require('node:events');
async function test(root, project, repository, tokenPresent) {
 const dir = fs.mkdtempSync(path.join(os.tmpdir(),'mac-startup-'));
 try {
  const timers=[],intervals=[],requests=[],handlers={};let offline=true;
  const app=new EventEmitter(),ipcMain=new EventEmitter(),powerMonitor=new EventEmitter();
  app.getPath=()=>dir;app.getVersion=()=>'0.1.0';powerMonitor.getSystemIdleTime=()=>0;
  ipcMain.handle=(name,fn)=>handlers[name]=fn;
  const sandbox={module:{exports:{}},__dirname:path.join(root,'electron'),require:name=>name==='node:fs'?{
   ...fs,readFileSync:(file,...args)=>{if(String(file).endsWith('report-config.local.json'))throw new Error('clean checkout');return fs.readFileSync(file,...args);}
  }:require(name),process:{platform:'darwin',arch:'x64',argv:[],env:tokenPresent?{OPEN_CORE_REPORT_TOKEN:'test-report-token-never-real'}:{},getSystemVersion:()=>'15.2'},URL,Date,AbortController,console,
   setTimeout:(fn,ms)=>{const t={fn,ms,unref(){}};timers.push(t);return t;},clearTimeout:t=>{if(t)t.cleared=true;},setInterval:(fn,ms)=>{intervals.push({fn,ms});return {unref(){}};}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'electron/telemetry.cjs'),'utf8'),sandbox);
  const windows=[];
  const telemetry=sandbox.module.exports.createTelemetry({app,ipcMain,powerMonitor,BrowserWindow:{getFocusedWindow:()=>windows.at(-1)},dialog:{},shell:{},net:{fetch:async(url,options)=>{
   requests.push({url,options});if(offline)throw new Error('offline');
   return {ok:true,status:200,json:async()=>({update_available:true,latest:{version:'0.1.1',notes:'test',releases_url:`https://github.com/yunji-hub/${repository}/releases`}})};
  }}});
  const open=()=>{const w=new EventEmitter();w.webContents=new EventEmitter();w.sent=[];w.webContents.send=(channel,value)=>w.sent.push({channel,value});windows.push(w);telemetry.start(w);w.webContents.emit('did-finish-load');return w;};
  const settle=async()=>{for(let n=0;n<8;n++)await new Promise(resolve=>setImmediate(resolve));};
  const first=open();await settle();
  assert.equal(first.sent.length,0);
  const retry=timers.find(t=>t.ms===15000&&!t.cleared);assert(retry,'failed startup should schedule a bounded retry');
  offline=false;retry.fn();await settle();
  assert.equal(first.sent.at(-1).value.version,'0.1.1');
  assert(requests.some(r=>r.url.includes(`project=${project}`)&&r.url.includes('os=macos')));
  const second=open();await settle();assert.equal(second.sent.at(-1).value.version,'0.1.1','macOS reopen checks versions');
  assert.equal(intervals.filter(t=>t.ms===300000).length,1,'no duplicated reporting timers');
  if(tokenPresent){
   const report=requests.find(r=>r.options.method==='POST');assert(report,'startup reporting should not wait five minutes');
   assert.equal(JSON.parse(report.options.body).os_version,'macOS 15.2');
  }else assert(!requests.some(r=>r.options.method==='POST'),'missing token must not send unauthenticated reports');
  const log=fs.readFileSync(path.join(dir,'open-core-diagnostics.log'),'utf8');
  assert(log.includes('update_ready'));assert(!log.includes('test-report-token-never-real'));
  assert(log.includes(tokenPresent?'report_configured':'report_token_missing'));
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
}
(async()=>{
 const root=path.resolve(__dirname,'..');
 for(const token of [true,false])await test(root,'lynxcode','LynxCode',token);
 console.log('PASS: macOS startup, offline retry, window reopen, token isolation, initial reporting and safe diagnostics');
})().catch(e=>{console.error(e);process.exitCode=1;});
