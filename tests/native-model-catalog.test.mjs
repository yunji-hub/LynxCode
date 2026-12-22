import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {isOfficialCatalog,fetchModelCatalog}=require('../electron/model-catalog.cjs');

test('native catalog transport accepts only the exact official provider endpoints',()=>{
 assert.equal(isOfficialCatalog('Kimi','https://api.moonshot.cn/v1/models'),true);
 assert.equal(isOfficialCatalog('Qwen','https://llm-example.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/models'),true);
 for(const url of ['file:///etc/passwd','http://api.moonshot.cn/v1/models','https://api.moonshot.cn.evil.example/v1/models','https://api.moonshot.cn/v1/chat/completions','https://user:password@api.moonshot.cn/v1/models','https://api.moonshot.cn/v1/models?target=evil'])assert.equal(isOfficialCatalog('Kimi',url),false,url);
});
test('native catalog requests use a timeout and do not follow authenticated redirects',async()=>{
 let called=0;
 const result=await fetchModelCatalog({provider:'Kimi',endpoint:'https://api.moonshot.cn/v1/models',apiKey:' test-key '},async(url,options)=>{
  called++;assert.equal(options.headers.Authorization,'Bearer test-key');assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');assert.ok(options.signal);return new Response(JSON.stringify({data:[{id:'kimi-k2.6'}]}));
 });assert.equal(called,1);assert.equal(result.data.data[0].id,'kimi-k2.6');assert.ok(!JSON.stringify(result).includes('test-key'));
});
test('native failures are classified without exposing secrets or provider error bodies',async()=>{
 const request={provider:'Qwen',endpoint:'https://dashscope.aliyuncs.com/compatible-mode/v1/models',apiKey:'private-test-key'};
 const unauthorized=await fetchModelCatalog(request,async()=>new Response('private-test-key',{status:401}));assert.equal(unauthorized.status,401);assert.ok(!JSON.stringify(unauthorized).includes('private-test-key'));
 const timeout=await fetchModelCatalog(request,async()=>{const error=new Error('private-test-key');error.name='TimeoutError';throw error;});assert.equal(timeout.error,'timeout');
 const invalid=await fetchModelCatalog(request,async()=>new Response('not JSON'));assert.equal(invalid.error,'invalid-catalog');
 const unsupported=await fetchModelCatalog({...request,endpoint:'https://custom.example/models'},async()=>{throw Error('must not request');});assert.deepEqual(unsupported,{supported:false});
});
