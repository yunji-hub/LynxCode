import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
const context = vm.createContext({});
vm.runInContext(stripTypeScriptTypes(fs.readFileSync('src/utils/contextSize.ts', 'utf8').replace('export function', 'function'), { mode: 'transform' }), context);

test('image bytes do not trigger the text limit while real source and conversation text still count', () => {
  const message = { role: 'user', content: 'Build the page from this image' };
  const messages = [{ ...message, images: ['data:image/png;base64,' + 'a'.repeat(500000)] }];
  assert.equal(context.textContextSize(messages), context.textContextSize([message]));
  assert.ok(context.textContextSize([{ role: 'user', content: 'a'.repeat(240001) }]) > 240000);
  assert.equal(messages[0].images[0].length, 500022);
});
