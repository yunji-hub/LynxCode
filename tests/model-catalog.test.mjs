import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';

function load(fetch) {
  const context = vm.createContext({ fetch, URL, AbortSignal });
  const source = fs.readFileSync('src/utils/modelCatalog.ts', 'utf8')
    .replace(/^import type .*;$/gm, '').replace(/export /g, '');
  vm.runInContext(stripTypeScriptTypes(source, { mode: 'transform' }), context);
  return context;
}
const ok = (payload) => ({ ok: true, json: async () => payload });

test('provider catalogs deduplicate by provider and ID, not display label', () => {
  const { uniqueModels } = load();
  const rows = uniqueModels([
    { name: 'a', provider: 'OpenAI' }, { name: 'a', provider: 'OpenAI' },
    { name: 'a', provider: 'OpenRouter' }, { name: '', provider: 'OpenAI' },
  ]);
  assert.equal(rows.length, 2);
});

test('OpenAI retrieves new account models without a hardcoded whitelist and excludes non-chat models', async () => {
  const { fetchProviderModels } = load(async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/models');
    assert.equal(options.headers.Authorization, 'Bearer test-key');
    return ok({ data: [{ id: 'new-chat-model' }, { id: 'text-embedding-3-large' }, { id: 'whisper-1' }] });
  });
  const rows = await fetchProviderModels('OpenAI', 'test-key');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'new-chat-model');
});

test('Gemini follows pagination, strips resource prefix and filters generation capability', async () => {
  let calls = 0;
  const { fetchProviderModels } = load(async (url, options) => {
    assert.equal(options.headers['x-goog-api-key'], 'test-key');
    if (++calls === 1) return ok({ models: [{ name: 'models/new-gemini', supportedGenerationMethods: ['generateContent'] }], nextPageToken: 'page-2' });
    assert.equal(new URL(url).searchParams.get('pageToken'), 'page-2');
    return ok({ models: [{ name: 'models/embed', supportedGenerationMethods: ['embedContent'] }] });
  });
  const rows = await fetchProviderModels('Google', 'test-key');
  assert.equal(calls, 2);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'new-gemini');
});

test('Anthropic sends its own headers and reads every page', async () => {
  let calls = 0;
  const { fetchProviderModels } = load(async (url, options) => {
    assert.equal(options.headers['x-api-key'], 'test-key');
    assert.equal(options.headers['anthropic-version'], '2023-06-01');
    if (++calls === 1) return ok({ data: [{ id: 'claude-new' }], has_more: true, last_id: 'claude-new' });
    assert.equal(new URL(url).searchParams.get('after_id'), 'claude-new');
    return ok({ data: [{ id: 'claude-second' }], has_more: false });
  });
  assert.equal((await fetchProviderModels('Anthropic', 'test-key')).length, 2);
});

test('Cohere chat models and Together array responses are supported', async () => {
  const { fetchProviderModels } = load(async (url) => url.includes('cohere')
    ? ok({ models: [{ name: 'command-new', endpoints: ['chat'] }], next_page_token: null })
    : ok([{ id: 'new-chat', type: 'chat' }, { id: 'image-model', type: 'image' }]));
  assert.equal((await fetchProviderModels('Cohere', 'test-key'))[0].name, 'command-new');
  assert.equal((await fetchProviderModels('Together', 'test-key')).length, 1);
});

test('missing keys do not issue requests; errors and malformed responses are rejected', async () => {
  const { fetchProviderModels } = load(async () => { throw new Error('network unavailable'); });
  assert.equal((await fetchProviderModels('OpenAI')).length, 0);
  await assert.rejects(fetchProviderModels('OpenAI', 'test-key'), /network unavailable/);
  await assert.rejects(load(async () => ({ ok: false, status: 401 })).fetchProviderModels('OpenAI', 'bad'), /401/);
  await assert.rejects(load(async () => ok({})).fetchProviderModels('OpenAI', 'key'), /Invalid/);
});

test('one provider failure cannot discard successful catalogs and fallbacks are deduplicated', async () => {
  const source = fs.readFileSync('src/utils/constants.ts', 'utf8');
  const body = source.slice(source.indexOf('export async function getModelList('), source.indexOf('\nasync function getTogetherModels'));
  const catalog = load();
  const context = vm.createContext({
    PROVIDER_LIST: [
      { name: 'Fail', staticModels: [{ name: 'fallback', provider: 'Fail' }], getDynamicModels: async () => { throw new Error('offline'); } },
      { name: 'Live', staticModels: [], getDynamicModels: async () => [{ name: 'new', provider: 'Live' }] },
    ], uniqueModels: catalog.uniqueModels, MODEL_LIST: [],
  });
  vm.runInContext(stripTypeScriptTypes(body.replace('export ', ''), { mode: 'transform' }), context);
  const rows = await context.getModelList({});
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, 'fallback');
  assert.equal(rows[1].name, 'new');
});
