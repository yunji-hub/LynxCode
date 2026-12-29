import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';

function load(fetch) {
  const context = vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(), fetch, ReadableStream, TextEncoder, TextDecoder, Response, setTimeout, clearTimeout });
  const source = fs.readFileSync('src/lib/llm.ts', 'utf8').replace(/^import .*;\r?\n/gm, '').replace(/export /g, '');
  vm.runInContext(stripTypeScriptTypes(source, { mode: 'transform' }), context);
  return context;
}
const options = (provider, model) => ({ provider, model, disableThinking: false,
  messages: [{ role: 'user', content: '生成页面', images: ['data:image/png;base64,cG5n'] }] });

test('ordinary generation, prompt enhancement and titles disable thinking using official fields', () => {
  const context = load();
  for (const [provider, model, field, value] of [
    ['Kimi', 'kimi-k2.5', 'thinking', { type: 'disabled' }],
    ['Kimi', 'kimi-k2.6', 'thinking', { type: 'disabled' }],
    ['Kimi', 'kimi-k2.6-preview', 'thinking', { type: 'disabled' }],
    ['Deepseek', 'deepseek-flash', 'thinking', { type: 'disabled' }],
    ['Deepseek', 'deepseek-v4-pro', 'thinking', { type: 'disabled' }],
    ['Deepseek', 'deepseek-v4.1-flash-1214', 'thinking', { type: 'disabled' }],
    ['Qwen', 'qwen4-max', 'enable_thinking', false],
    ['Qwen', 'qwen3.7-plus', 'enable_thinking', false],
    ['Qwen', 'qwen-plus', 'enable_thinking', false],
    ['Qwen', 'qwen-plus-2025-04-28', 'enable_thinking', false],
  ]) {
    for (const thinkingTask of ['generation', 'prompt-enhancement', 'title']) {
      const body = JSON.parse(context.buildRequest({ ...options(provider, model), thinkingTask }).body);
      assert.deepEqual(body[field], value, `${provider}/${model}`);
      assert.equal(body.model, model);
      assert.equal(body.messages[0].content[1].image_url.url, 'data:image/png;base64,cG5n');
      assert.equal(body.extra_body, undefined, 'raw HTTP fields must be top-level, not SDK extra_body');
      assert.equal(body.chat_template_kwargs, undefined);
    }
  }
});

test('non-thinking legacy and fixed Instruct models do not receive unsupported toggle parameters', () => {
  const context = load();
  for (const [provider, model] of [
    ['Kimi', 'moonshot-v1-8k'], ['Kimi', 'kimi-k2-0905-preview'],
    ['Qwen', 'qwen-max'], ['Qwen', 'qwen-turbo-0624'], ['Qwen', 'qwen-plus-2025-01-25'],
    ['Qwen', 'qwen2.5-7b-instruct'], ['Qwen', 'qwen3-235b-a22b-instruct-2507'],
    ['Qwen', 'qwen3-coder-flash'], ['Qwen', 'qwen3-coder-plus'],
  ]) {
    const body = JSON.parse(context.buildRequest(options(provider, model)).body);
    assert.equal(body.thinking, undefined, model);
    assert.equal(body.enable_thinking, undefined, model);
    assert.equal(body.model, model);
  }
});

test('reasoning-only models retain their required mode without rejection or model switching', async () => {
  const requests = [];
  const context = load(async (_, request) => {
    requests.push(JSON.parse(request.body));
    return new Response('data: {"choices":[{"delta":{"reasoning_content":"required reasoning"}}]}\n\ndata: {"choices":[{"delta":{"content":"answer"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
  });
  for (const [provider, model] of [
    ['Kimi', 'kimi-k3'], ['Kimi', 'kimi-k3.1-pro'], ['Kimi', 'kimi-k3.2-flash'],
    ['Kimi', 'kimi-k2.7-code'], ['Kimi', 'kimi-k2.7-code-highspeed'], ['Kimi', 'kimi-k2-thinking'],
    ['Qwen', 'qwen3.7-max-preview'], ['Qwen', 'qwen3.7-max-2026-05-17'],
    ['Qwen', 'qwen3.8-2.4t-a95b'], ['Qwen', 'qwen3-235b-a22b-thinking-2507'],
    ['Qwen', 'qwq-plus'], ['Qwen', 'qvq-max'], ['Deepseek', 'deepseek-reasoner'], ['Deepseek', 'deepseek-r1'],
  ]) {
    assert.equal(await (await context.streamChat({ ...options(provider, model), thinkingTask: 'generation' })).text(), 'answer');
    const body = requests.at(-1);
    assert.equal(body.model, model);
    assert.equal(body.thinking, undefined);
    assert.equal(body.enable_thinking, undefined);
    if (provider === 'Kimi' && model.startsWith('kimi-k3')) assert.equal(body.reasoning_effort, 'low');
  }
});

test('a server that ignores the off switch cannot silently stream reasoning anyway', async () => {
  for (const [provider, model] of [['Kimi', 'kimi-k2.6'], ['Qwen', 'qwen-plus'], ['Deepseek', 'deepseek-flash']]) {
    const context = load(async () => new Response('data: {"choices":[{"delta":{"reasoning_content":"still thinking"}}]}\n\ndata: [DONE]\n\n'));
    const response = await context.streamChat({ ...options(provider, model), thinkingTask: 'generation' });
    await assert.rejects(response.text(), /关闭思考未生效/);
  }
});

test('repair and image-analysis tasks explicitly enable thinking even for default-off Qwen models', async () => {
  for (const [provider, model] of [['Kimi', 'kimi-k2.6'], ['Qwen', 'qwen-plus'], ['Deepseek', 'deepseek-flash']]) {
    const context = load(async (_, request) => {
      const body = JSON.parse(request.body);
      if (provider === 'Qwen') assert.equal(body.enable_thinking, true);
      else assert.deepEqual(body.thinking, { type: 'enabled' });
      assert.equal(body.model, model);
      return new Response('data: {"choices":[{"delta":{"reasoning_content":"analysis"}}]}\n\ndata: {"choices":[{"delta":{"content":"fixed"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    });
    for (const thinkingTask of ['repair', 'visual']) {
      const response = await context.streamChat({ ...options(provider, model), disableThinking: true, thinkingTask });
      assert.equal(await response.text(), 'fixed');
    }
  }
  const context = load();
  const body = JSON.parse(context.buildRequest({ ...options('Kimi', 'kimi-k3.1-pro'), thinkingTask: 'repair' }).body);
  assert.equal(body.reasoning_effort, 'high');
  assert.equal(body.thinking, undefined);
});

test('other providers retain existing screenshot reasoning behavior and output settings', () => {
  const context = load();
  const body = JSON.parse(context.buildRequest({ ...options('OpenAI', 'vision-model'), maxTokens: 1000 }).body);
  assert.equal(body.thinking, undefined);
  assert.equal(body.enable_thinking, undefined);
  assert.equal(body.max_tokens, 1000);
});
