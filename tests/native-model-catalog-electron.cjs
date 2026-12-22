// Run with Electron from the repository root. No live API calls or real API keys.
const {app,BrowserWindow,protocol}=require('electron');
const assert=require('node:assert/strict');
const path=require('node:path');
process.env.NODE_ENV='production';
app.setPath('userData',path.resolve('.release/native-catalog-smoke-profile'));
app.disableHardwareAcceleration();
BrowserWindow.prototype.show=function(){};
let requests=0;
app.whenReady().then(()=>protocol.handle('https',request=>{
 if(!['https://api.moonshot.cn/v1/models','https://dashscope.aliyuncs.com/compatible-mode/v1/models'].includes(request.url))return new Response('',{status:404});
 requests++;assert.equal(request.headers.get('Authorization'),'Bearer test-key');
 return new Response(JSON.stringify({data:[{id:request.url.includes('moonshot')?'kimi-k2.6':'qwen-plus'}]}),{headers:{'Content-Type':'application/json'}});
}));
app.on('browser-window-created',(_event,window)=>{
 window.webContents.once('did-finish-load',async()=>{
  try{
   const result=await window.webContents.executeJavaScript(`Promise.all([
    window.electronAPI.fetchModelCatalog({provider:'Kimi',endpoint:'https://api.moonshot.cn/v1/models',apiKey:'test-key'}),
    window.electronAPI.fetchModelCatalog({provider:'Qwen',endpoint:'https://dashscope.aliyuncs.com/compatible-mode/v1/models',apiKey:'test-key'})
   ])`);
   assert.deepEqual(result.map(row=>row.data.data[0].id),['kimi-k2.6','qwen-plus']);assert.equal(requests,2);
   console.log('Passed: actual preload IPC, trusted renderer checks and Electron native network catalog requests.');app.exit(0);
  }catch(error){console.error(error);app.exit(1);}
 });
});
setTimeout(()=>{console.error('Native catalog smoke test timed out');app.exit(1);},30000);
require('../electron/main.cjs');
