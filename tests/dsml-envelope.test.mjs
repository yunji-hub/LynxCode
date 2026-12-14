import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
const context = vm.createContext({});
vm.runInContext(stripTypeScriptTypes(fs.readFileSync('src/utils/normalizeArtifactEnvelope.ts', 'utf8').replace('export function', 'function')), context);
for (const delimiter of ['｜', '||', '| |']) {
  test(`DSML envelope ${delimiter} becomes an executable artifact without changing file content`, () => {
    const body = '<kiwiAction type="file" filePath="src/App.tsx">export default () => null;</kiwiAction>';
    const input = `<${delimiter}DSML${delimiter}calls><${delimiter}DSML${delimiter}invoke name="kiwiArtifact id="files" title="Fix">${body}<${delimiter}DSML${delimiter}/invoke><${delimiter}DSML${delimiter}/calls>`;
    assert.equal(context.normalizeArtifactEnvelope(input), `<kiwiArtifact id="files" title="Fix">${body}</kiwiArtifact>`);
    for (let i = 1; i < input.indexOf('calls'); i++) assert.equal(context.normalizeArtifactEnvelope(input.slice(0, i)), '');
  });
}
