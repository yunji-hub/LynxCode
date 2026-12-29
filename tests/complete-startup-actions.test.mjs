import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
const ctx=vm.createContext({ runtimeText: (zh, en) => zh,});
for(const file of ['artifactActions','commandCwd','completeStartupActions']){
  const source=fs.readFileSync(`src/utils/${file}.ts`,'utf8').replace(/^import .*;\r?\n/gm,'').replace(/export /g,'');
  vm.runInContext(stripTypeScriptTypes(source,{mode:'transform'})+'\nglobalThis.complete = typeof completeStartupActions === "function" ? completeStartupActions : undefined;',ctx);
}
const files=(scripts={dev:'vite'},dependencies={react:'18'})=>({'package.json':JSON.stringify({scripts,dependencies})});
const envelope=(actions='')=>`<kiwiArtifact id="files" title="Files"><kiwiAction type="file" filePath="src/App.tsx">export default ()=>null;</kiwiAction>${actions}</kiwiArtifact>`;
const options={repairing:false,isNewWorkspace:true};
test('installation-only generation gains the actual startup and stays idempotent',()=>{
 const input=envelope('<kiwiAction type="shell">npm install</kiwiAction>');
 const result=ctx.complete(input,files(),options);
 assert.equal((result.match(/npm install/g)||[]).length,1);
 assert.equal((result.match(/npm run dev/g)||[]).length,1);
 assert.equal(ctx.complete(result,files(),options),result);
 assert.ok(result.startsWith(input));
});
test('start-only generation gains installation without replacing the start',()=>{
 const input=envelope('<kiwiAction type="start">npm run serve</kiwiAction>');
 const result=ctx.complete(input,files({serve:'vite --host'}),options);
 assert.equal((result.match(/npm run serve/g)||[]).length,1);
 assert.equal((result.match(/npm install/g)||[]).length,1);
});
test('file-only repair gains a visible start without reinstalling unchanged dependencies',()=>{
 const result=ctx.complete(envelope(),files({start:'vite'}),{repairing:true,isNewWorkspace:false,baseline:files()});
 assert.match(result,/npm run start/);
 assert.ok(!result.includes('npm install'));
});
test('repair with changed dependencies gains install and preview steps',()=>{
 const current=files({dev:'vite'},{react:'19'});
 const input=envelope(`<kiwiAction type="file" filePath="package.json">${current['package.json']}</kiwiAction>`);
 const result=ctx.complete(input,current,{repairing:true,isNewWorkspace:false,baseline:files()});
 assert.match(result,/npm install/); assert.match(result,/npm run dev/);
});
test('missing or invalid package scripts do not invent a start command',()=>{
 for(const project of [{},{'package.json':'not json'},files({build:'vite build'}),files({dev:' '})])assert.equal(ctx.complete(envelope(),project,options),envelope());
});
