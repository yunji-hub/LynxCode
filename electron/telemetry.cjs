const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
// Windows 11 uses NT 10.0. Keep the build while reporting the product name.
function systemVersion(platform = process.platform, release = os.release(), getSystemVersion = process.getSystemVersion) {
 try {
  if (platform === 'win32') {
   const match = /^10\.0\.(\d+)(?:\.\d+)?$/.exec(release);
   if (match) return `Windows ${Number(match[1]) >= 22000 ? '11' : '10'} (Build ${match[1]})`;
   return `Windows ${release}`;
  }
  // Electron exposes the macOS product version; os.release() is Darwin's kernel.
  if (platform === 'darwin') return typeof getSystemVersion === 'function' ? `macOS ${getSystemVersion()}` : '';
 } catch {}
 return '';
}
const PROJECT = 'lynxcode';
const BASE = process.env.OPEN_CORE_API_URL || 'https://open-source.yunji-ai.cn';
function beijingDay(time = Date.now()) { return new Date(time + 8 * 3600000).toISOString().slice(0, 10); }
function createTelemetry({ app, net, powerMonitor, dialog, shell, ipcMain, BrowserWindow }) {
 const platform = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : null;
 const file = path.join(app.getPath('userData'), 'open-core-telemetry.json');
 let config = {};
 try { config = JSON.parse(fs.readFileSync(path.join(__dirname, 'report-config.local.json'), 'utf8')); } catch {}
 const token = process.env.OPEN_CORE_REPORT_TOKEN || config.reportToken || '';
 // Bounded local diagnostics contain status codes only, never credentials or payloads.
 const diagnosticFile = path.join(app.getPath('userData'), 'open-core-diagnostics.log');
 function log(stage, result) { try {
  fs.mkdirSync(path.dirname(diagnosticFile), {recursive:true});
  if(fs.existsSync(diagnosticFile)&&fs.statSync(diagnosticFile).size>65536)fs.writeFileSync(diagnosticFile,'');
  fs.appendFileSync(diagnosticFile,JSON.stringify({time:new Date().toISOString(),stage,result})+'\n',{mode:0o600});
 } catch {} }
 log('startup',token?'report_configured':'report_token_missing');
 let state;
 try { state = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
 if (!state || typeof state.id !== 'string' || !state.days || !Array.isArray(state.errors)) state = { id: crypto.randomUUID(), days: {}, errors: [] };
 // Legacy opt-out flags are no longer a runtime setting; keep identity and queued data.
 delete state.enabled;
 if(!state.items||typeof state.items!=='object'||Array.isArray(state.items))state.items={};
 let updateInfo = null, releaseUrl = '', updateWindow, downloadBusy = false;
 function updateStatus(patch) { if (!updateInfo) return; updateInfo = {...updateInfo, ...patch}; try {updateWindow?.webContents.send('open-core:update', updateInfo);} catch {} }
 const downloader = require(path.join(__dirname, 'release-download.cjs')).createReleaseDownloader({app, net, dialog, shell, platform, arch:process.arch, onProgress:updateStatus});
 let busy = false, nextAttempt = 0, failures = 0, lastTick = Date.now(), suspended = false, started = false, errorSaveTimer;
 function save() { if(errorSaveTimer){clearTimeout(errorSaveTimer);errorSaveTimer=undefined;} try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(state), { mode: 0o600 }); fs.renameSync(file + '.tmp', file); } catch {} }
 function prune() { const cutoff = beijingDay(Date.now() - 89 * 86400000); for (const day of Object.keys(state.days)) if (day < cutoff) delete state.days[day]; for(const [key,item] of Object.entries(state.items))if(!item||typeof item.usage_date!=='string'||item.usage_date<cutoff)delete state.items[key]; state.errors = state.errors.filter(e => e.occurred_at.slice(0,10) >= cutoff).slice(-100); }
 function safeModels(values){try{return Array.isArray(values)?[...new Set(values.filter(v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,159}$/.test(v)&&!/^(?:https?:|sk-|ghp_|github_pat_|bearer)/i.test(v)))].slice(0,20):[];}catch{return [];}}
 function safeLabels(value,models){try{if(!value||typeof value!=='object'||Array.isArray(value))return {};return Object.fromEntries(Object.entries(value).filter(([id,label])=>models.includes(id)&&typeof label==='string'&&label.trim()&&label.length<=160&&!/[\u0000-\u001f\u007f]|https?:\/\/|Bearer\s|sk-|ghp_|github_pat_/i.test(label)).map(([id,label])=>[id,label.trim()]));}catch{return {};}}
 function common() { return { project: PROJECT, instance_id: state.id, os: platform, os_version: systemVersion(), app_version: app.getVersion() }; }
 function daily(day) { return state.days[day] ||= { duration_seconds: 0, generated_count: 0, dirty: true }; }
 function tickUnsafe() {
  const now = Date.now(), start = lastTick; lastTick = now;
  if (!platform || suspended || now - start > 30000 || !BrowserWindow.getFocusedWindow() || powerMonitor.getSystemIdleTime() > 60) return;
  let from = start;
  while (from < now) { const day = beijingDay(from); const midnight = Date.parse(day + 'T00:00:00+08:00') + 86400000; const end = Math.min(now, midnight); const d = daily(day); d.duration_seconds = Math.min(86400, d.duration_seconds + (end-from)/1000); d.dirty = true; from = end; }
  prune(); save();
 }
 function tick() { try { tickUnsafe(); } catch {} }
 async function request(route, body) {
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 8000);
  try { return await net.fetch(BASE.replace(/\/$/, '') + route, { method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } : {}, ...(body ? {body: JSON.stringify(body)} : {}), signal: controller.signal, credentials: 'omit' }); }
  catch (failure) {
   const code=String(failure?.cause?.code||failure?.code||failure?.name||'network').replace(/[^A-Za-z0-9_-]/g,'').slice(0,80);
   log(body?'report_network':'version_network',code);throw failure;
  } finally { clearTimeout(timer); }
 }
 async function flush() {
  if (busy || !platform || !token || Date.now() < nextAttempt) return;
  busy = true;
  try {
   prune();
   for (const [usage_date, d] of Object.entries(state.days)) {
    if (!d.dirty) continue;
    const duration_seconds = Math.floor(d.duration_seconds), generated_count = d.generated_count;
    const response = await request('/api/v1/reports/daily', {...common(), usage_date, duration_seconds, generated_count});
    if (!response.ok) {log('report_http',response.status);throw new Error(String(response.status));}
    if (Math.floor(d.duration_seconds) === duration_seconds && d.generated_count === generated_count) d.dirty = false;
    save();
   }
   for (const event of [...state.errors]) {
    const response = await request('/api/v1/reports/errors', {...common(), ...event});
    if (!response.ok) {log('report_http',response.status);throw new Error(String(response.status));}
    state.errors = state.errors.filter(e => e.event_id !== event.event_id); save();
   }
   const pendingItems=Object.values(state.items).filter(item=>item.dirty).slice(0,1000);
   for(let offset=0;offset<pendingItems.length;offset+=50){
    const batch=pendingItems.slice(offset,offset+50);
    const items=batch.map(({item_id,title,kind,generated_at,last_generated_at,models,model_labels})=>({item_id,title,kind,generated_at,last_generated_at,models:safeModels(models),model_labels:safeLabels(model_labels,safeModels(models))}));
    const response=await request('/api/v1/reports/generated',{...common(),items});
    if(!response.ok)throw new Error(String(response.status));
    batch.forEach((item,index)=>{if(item.title===items[index].title&&item.last_generated_at===items[index].last_generated_at&&JSON.stringify(safeModels(item.models))===JSON.stringify(items[index].models)&&JSON.stringify(safeLabels(item.model_labels,safeModels(item.models)))===JSON.stringify(items[index].model_labels))item.dirty=false;});save();
   }
   log('report','success'); failures = 0; nextAttempt = 0;
  } catch { log('report','failed_retry_queued'); nextAttempt = Date.now() + Math.min(3600000, 60000 * 2 ** Math.min(failures++, 6)) + Math.random()*10000; }
  finally { busy = false; }
 }
 const errorKinds = new Set(['timeout','network','auth','permission','quota','rate_limit','unavailable','http','empty','invalid_format','parse','interrupted','refused','output_limit','input_limit','read_failed','write_failed','disk_full','unsupported','too_large','crash','release_unavailable','asset_missing','size_mismatch','digest_mismatch','save_failed','compile_failed','dependency_missing','build_failed','preview_failed','command_failed','runtime_failed','unknown']);
 function error(category, kind = 'unknown', detail = '') {
  try {
  if (!platform) return;
  const message = `${category}: ${kind}`;
  const stack = category==='generation' && typeof detail==='string' ? safeDiagnostic(detail) : '';
  if (state.errors.some(e => e.message === message && (e.stack||'') === stack && Date.now() - Date.parse(e.occurred_at) < 60000)) return;
  state.errors.push({event_id: crypto.randomUUID(), occurred_at: new Date().toISOString(), message, ...(stack?{stack}:{})}); prune();
  if(!errorSaveTimer){errorSaveTimer=setTimeout(()=>{errorSaveTimer=undefined;save();},1000);errorSaveTimer?.unref?.();}
  } catch {}
 }
 function safeDiagnostic(text) {
  return text.slice(0,8000).replace(/\x1b\[[0-9;]*m/g,'').split(/\r?\n/)
   .filter(line=>/error TS\d+|Cannot find module|Module not found|Could not resolve|Failed to resolve import|(?:Type|Reference|Syntax|Range|URI|Eval|Aggregate)?Error\s*:|Unhandled|uncaught|failed to|ERR_|ENOENT|EACCES|ENOSPC|exit(?:ed)? (?:with )?code|at\s+\S+.*:\d+/i.test(line)).slice(0,12)
   .map(line=>line.replace(/(?:[A-Za-z]:[\\/]|\/(?:Users|home|tmp)\/)[^\s:'"]+/g,'[local-path]')
    .replace(/https?:\/\/[^\s'"<>]+/gi,'[url]').replace(/Bearer\s+[A-Za-z0-9._~+\/-]+=*/gi,'Bearer [redacted]').replace(/(?:sk-|ghp_|github_pat_)[A-Za-z0-9_-]+/g,'[redacted]')
    .replace(/((?:api[_-]?key|token|password|authorization|secret)\s*[:=]\s*)[^\s,;]+/gi,'$1[redacted]').slice(0,400)).join('\n').slice(0,4000);
 }
 function trusted(event) { const url = event.senderFrame?.url || ''; return event.senderFrame === event.sender.mainFrame && (url.startsWith('app://localhost/') || url.startsWith('http://localhost:5198/')); }
 ipcMain.handle('open-core:update:get', event => trusted(event) ? updateInfo : null);
 ipcMain.handle('open-core:update:action', async (event, action) => {
  if (!trusted(event) || !updateInfo) return false;
  if (action === 'cancel' && downloadBusy) {downloader.cancel(); return true;}
  if (downloadBusy) return false;
  if (action === 'releases') {try {await shell.openExternal(releaseUrl);return true;} catch {return false;}}
  if (action === 'later') {updateInfo = null; return true;}
  if (action === 'show-file' && updateInfo.phase === 'completed') {try {return downloader.showFile();} catch {return false;}}
  if (action !== 'download') return false;
  downloadBusy = true; updateStatus({phase:'preparing',receivedBytes:0,totalBytes:0,error:''});
  try {
   const result = await downloader.download({version:updateInfo.version,releasesUrl:releaseUrl}, updateWindow);
   if (result === 'cancelled') updateStatus({phase:'idle',error:''});
   return result === 'completed';
  } catch (failure) {if(failure?.message!=='download_stopped')error('update',errorKinds.has(failure?.message)?failure.message:'unknown');updateStatus({phase:'failed',error:failure?.message||'unknown'});return false;}
  finally {downloadBusy = false;}
 });
 ipcMain.on('open-core:event', (event, value) => {
  try {
  if (!trusted(event) || !value) return;
  if(value.type==='generated_update'){
   if(typeof value.kind!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(value.kind)||typeof value.detail!=='string')return;
   const key=crypto.createHash('sha256').update(value.kind).digest('hex');
   const title=value.detail.trim().slice(0,200).replace(/[\u0000-\u001f]/g,'').replace(/Bearer\s+[A-Za-z0-9._~+\/-]+=*/gi,'Bearer [redacted]').replace(/(?:sk-|ghp_|github_pat_)[A-Za-z0-9_-]+/g,'[redacted]');
   if(!title)return;
   let changed=false;
   for(const item of Object.values(state.items))if(item.item_id===key&&item.title!==title){item.title=title;item.dirty=true;changed=true;}
   if(changed)save();
   return;
  }
  if (value.type === 'generated') {
   // The document identifier is only used for local per-day deduplication, never uploaded.
   if(typeof value.kind!=='string'||! /^[A-Za-z0-9_-]{1,80}$/.test(value.kind))return;
   const d=daily(beijingDay());
   const key=crypto.createHash('sha256').update(value.kind).digest('hex');
   const day=beijingDay(),itemKey=day+':'+key,now=new Date().toISOString();
   const suppliedTitle=typeof value.detail==='string'?value.detail.trim().slice(0,200).replace(/[\u0000-\u001f]/g,'').replace(/Bearer\s+[A-Za-z0-9._~+\/-]+=*/gi,'Bearer [redacted]').replace(/(?:sk-|ghp_|github_pat_)[A-Za-z0-9_-]+/g,'[redacted]'):'';
   const models=safeModels(value.models),labels=safeLabels(value.modelLabels,models);
   const previous=state.items[itemKey];
   if(previous){
    const title=suppliedTitle||previous.title;
    const merged=safeModels([...(previous.models||[]),...models]);
    const mergedLabels=safeLabels({...previous.model_labels,...labels},merged);
    if(JSON.stringify(previous.model_labels||{})!==JSON.stringify(mergedLabels)||JSON.stringify(previous.models||[])!==JSON.stringify(merged)||previous.title!==title||Date.now()-Date.parse(previous.last_generated_at)>=60000){previous.title=title;previous.models=merged;previous.model_labels=mergedLabels;previous.last_generated_at=now;previous.dirty=true;save();}
   } else if(Object.keys(state.items).length<10000){
    state.items[itemKey]={item_id:key,title:suppliedTitle||('Unnamed project'),kind:'project',usage_date:day,generated_at:now,last_generated_at:now,models,model_labels:labels,dirty:true};
   }
   if(!Array.isArray(d.document_keys))d.document_keys=[];
   if(d.document_keys.includes(key)||d.document_keys.length>=100000){save();return;}
   d.document_keys.push(key);d.generated_count=Math.min(1000000,Math.max(d.generated_count,d.document_keys.length));d.dirty=true;prune();save();
  }
  else if (['generation','runtime','unhandled','render','model_request','model_response','storage','import','export','update'].includes(value.type)) error(value.type, errorKinds.has(value.kind) ? value.kind : 'unknown', value.detail);
  } catch {}
 });
 async function githubVersion() {
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  try {
   const response=await net.fetch('https://api.github.com/repos/yunji-hub/LynxCode/releases/latest',{signal:controller.signal,credentials:'omit',headers:{Accept:'application/vnd.github+json','User-Agent':'LynxCode'}});
   if(!response.ok)return null;
   const data=await response.json(),version=String(data.tag_name||'').replace(/^v/,'');
   if(data.draft||data.prerelease||!/^\d+\.\d+\.\d+$/.test(version))return null;
   const current=app.getVersion().replace(/^v/,'').split('.').map(Number),parts=version.split('.').map(Number);
   const newer=parts.findIndex((n,i)=>n!==current[i]);
   if(newer<0||parts[newer]<=current[newer])return null;
   return {version,notes:typeof data.body==='string'?data.body:'',releases_url:data.html_url};
  } finally {clearTimeout(timer);}
 }
 async function checkVersion(parent) {
  if (!platform) return false;
  log('version','checking');
  try {
   let latest;
   try {
    const response=await request(`/api/v1/versions/check?project=${PROJECT}&current_version=${encodeURIComponent(app.getVersion())}&os=${platform}`);
    log('version_http',response.status);
    if(response.ok){const data=await response.json();if(data.update_available===true)latest=data.latest;else if(data.latest){log('version','up_to_date');return true;}}
    else error('update',response.status===429?'rate_limit':response.status>=500?'unavailable':'http');
   } catch {error('update','network');}
   if(!latest)latest=await githubVersion();
   if(!latest)return false;
   const url=new URL(latest.releases_url);
   if(url.protocol!=='https:'||url.host!=='github.com'||url.username||url.password||url.search||url.hash||!/^\/yunji-hub\/LynxCode\/releases(?:\/tag\/[^/]+)?\/?$/.test(url.pathname)){log('version','invalid_release_url');return true;}
   releaseUrl=url.href;updateWindow=parent;
   updateInfo={phase:'idle',receivedBytes:0,totalBytes:0,version:String(latest.version).slice(0,32),currentVersion:app.getVersion(),notes:String(latest.notes||'').slice(0,6000)};
   if(!parent.isDestroyed?.())parent.webContents.send('open-core:update',updateInfo);
   log('version','update_ready');return true;
  } catch {log('version','failed');error('update','network');return false;}
 }
 function start(parent) {
  if (process.argv.includes('--smoke-test')) return;
  // Bind every new macOS window; initialize process-wide timers only once.
  const loaded = () => {
   void flush();
   const attempt = async (remaining) => {
    if(parent.isDestroyed?.())return;
    if(await checkVersion(parent))return;
    if(remaining>0){const timer=setTimeout(()=>void attempt(remaining-1),15000);timer?.unref?.();}
   };
   void attempt(2);
  };
  parent.webContents.once('did-finish-load', loaded);
  if (started) return;
  started = true;
  daily(beijingDay()).dirty=true;prune();save();
  setInterval(tick, 15000).unref(); setInterval(()=>void flush(), 300000).unref();
  powerMonitor.on('suspend', () => {tick(); suspended = true;}); powerMonitor.on('resume', () => {suspended = false; lastTick = Date.now();});
  parent.on('blur',()=>{tick(); save();});
  parent.webContents.on('render-process-gone',(_event,details)=>{if(details?.reason!=='clean-exit')error('runtime','crash');});
  // Observe fatal main-process errors without suppressing Electron's normal crash handling.
  if(typeof process.on==='function')process.on('uncaughtExceptionMonitor',()=>{error('runtime','crash');save();});
  app.on('before-quit',()=>{downloader.cancel(); tick(); save();});
 }
 return {start, error};
}
module.exports = {createTelemetry, beijingDay};
