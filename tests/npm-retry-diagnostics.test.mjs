import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
const context=vm.createContext({});
vm.runInContext(stripTypeScriptTypes(fs.readFileSync('src/utils/captureError.ts','utf8').replace(/export /g,''),{mode:'transform'})+'\nglobalThis.ignored=isIgnoredError;',context);

test('npm retry progress does not trigger code repair for any registry',()=>{
  for(const code of ['ECONNRESET','ETIMEDOUT','ERR_SOCKET_TIMEOUT','EAI_AGAIN']) {
    assert.equal(context.ignored(`npm http fetch GET https://registry.npmjs.org/lucide-react attempt 1 failed with ${code}`),true);
    assert.equal(context.ignored(`npm http fetch GET https://registry.example.test/react attempt 2 failed with ${code}`),true);
  }
});

test('final installation failures and compiler errors remain visible',()=>{
  for(const line of ['npm error code ETIMEDOUT','npm ERR! network request to https://registry.npmjs.org/react failed, reason: ERR_SOCKET_TIMEOUT','error TS2305: Module has no exported member CodeIcon','[execution error] Command exited with code 1']) {
    assert.equal(context.ignored(line),false);
  }
});
