import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';

function load(files, globals = {}) {
  const context = vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(), TextEncoder, TextDecoder, ReadableStream, Response, setTimeout, clearTimeout,
    createScopedLogger: () => ({ warn() {}, debug() {} }), unreachable: (message) => { throw Error(message); }, ...globals });
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8').replace(/^import .*;\r?$/gm, '').replace(/export /g, '');
    vm.runInContext(stripTypeScriptTypes(source, { mode: 'transform' }), context);
  }
  return context;
}
const utilities = ['src/utils/artifactActions.ts', 'src/utils/generationContinuation.ts'];
const file = (path, text) => `<kiwiAction type="file" filePath="${path}">${text}</kiwiAction>`;
const artifact = '<kiwiArtifact id="p" title="项目">';
const close = '</kiwiArtifact>';
const sse = (content, reason = 'stop') => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: reason }] })}\n\ndata: [DONE]\n\n`);

test('maximum-output configuration preserves all input and the selected model', () => {
  const context = load(['src/lib/llm.ts']);
  for (const [provider, model, maximum, field] of [
    ['Kimi', 'kimi-k2.6', 262144, 'max_completion_tokens'],
    ['Kimi', 'kimi-k2.6-preview', 262144, 'max_completion_tokens'],
    ['Kimi', 'kimi-k2.5', 262144, 'max_completion_tokens'],
    ['Qwen', 'qwen4-max', 131072, 'max_tokens'],
    ['Qwen', 'qwen3.7-plus', 131072, 'max_tokens'],
    ['Qwen', 'qwen3.6-plus', 65536, 'max_tokens'],
    ['Qwen', 'qwen3.7-max', 131072, 'max_tokens'],
    ['Deepseek', 'deepseek-flash', 393216, 'max_tokens'],
    ['Deepseek', 'deepseek-v4-pro', 393216, 'max_tokens'],
    ['Kimi', 'moonshot-v1-32k', 32768, 'max_tokens'],
  ]) {
    const content = '完整需求'.repeat(100000);
    const body = JSON.parse(context.buildRequest({ provider, model, maxTokens: 100, messages: [{ role: 'user', content }] }).body);
    assert.equal(body[field], maximum);
    assert.equal(body.model, model);
    assert.equal(body.messages[0].content, content);
    assert.equal(body.max_input_tokens, undefined);
    assert.equal(body[field === 'max_tokens' ? 'max_completion_tokens' : 'max_tokens'], undefined);
  }
});

test('legacy caps are calibrated only from explicit endpoint errors, cached per model and URL', async () => {
  const requests = [];
  const context = load(['src/lib/llm.ts'], { fetch: async (url, options) => {
    const body = JSON.parse(options.body);
    requests.push({ url, body });
    if (body.max_tokens > 8192) return new Response(JSON.stringify({ error: { message: 'Range of max_tokens should be [1, 8192]' } }), { status: 400 });
    return sse('完整回复');
  } });
  const options = { provider: 'Qwen', model: 'qwen-old-snapshot', apiKey: 'test', maxTokens:1048576, messages: [{ role: 'user', content: '需求' }] };
  for (let i = 0; i < 2; i++) assert.equal(await (await context.streamChat(options)).text(), '完整回复');
  assert.deepEqual(requests.map((r) => r.body.max_tokens), [1048576, 8192, 8192]);
  assert.ok(requests.every((r) => r.body.model === options.model && r.body.messages[0].content === '需求'));
  await (await context.streamChat({ ...options, baseUrl: 'https://other.example/v1' })).text();
  assert.equal(requests[3].body.max_tokens, 1048576);
  assert.equal(context.reportedTokenCeiling('Range of input length should be [1, 8192]'), undefined);
});

test('unknown model limits use provider defaults, never another model context window', () => {
  const context = load(['src/lib/llm.ts']);
  for (const [provider, model] of [['Qwen','qwen-old-unknown'],['Kimi','kimi-future-model']]) {
    const body = JSON.parse(context.buildRequest({provider,model,messages:[{role:'user',content:'keep all input'}]}).body);
    assert.equal(body.max_tokens,undefined);
    assert.equal(body.max_completion_tokens,undefined);
    assert.equal(body.model,model);
  }
});

test('a truncated model stream fails instead of silently completing generation', async () => {
  const context = load(['src/lib/llm.ts'],{fetch:async()=>new Response('data: {"choices":[{"delta":{"content":"partial source"}}]}\n\n')});
  const response = await context.streamChat({provider:'Qwen',model:'qwen-plus',messages:[]});
  await assert.rejects(response.text(),error=>error.code==='MODEL_STREAM_INTERRUPTED');
  let reason;
  const delivered=await context.streamChat({provider:'Qwen',model:'qwen-plus',messages:[],onFinishReason:value=>{reason=value;}});
  assert.equal(await delivered.text(),'partial source');
  assert.equal(reason,'stream_interrupted');
});

test('final text sharing an SSE length event survives, including split UTF-8 bytes', async () => {
  const context = load(['src/lib/llm.ts'], { fetch: async () => {
    const data = new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: '末尾字节😀' }, finish_reason: 'length' }] })}\n\n`);
    return new Response(new ReadableStream({ start(c) { for (const byte of data) c.enqueue(Uint8Array.of(byte)); c.close(); } }));
  } });
  let reason;
  const response = await context.streamChat({ provider: 'Kimi', model: 'kimi-k2.6', messages: [], onFinishReason: (value) => { reason = value; } });
  assert.equal(await response.text(), '末尾字节😀');
  assert.equal(reason, 'length');
});

test('context corrections use exact server counts, preserve input and never permanently shrink model output', async () => {
  const requests = [];
  const context = load(['src/lib/llm.ts'], { fetch: async (_, options) => {
    const body = JSON.parse(options.body);
    requests.push(body);
    if (requests.length === 1) return new Response('Range of max_tokens should be [1, 8192]', { status: 400 });
    if (requests.length === 2) return new Response("This model's maximum context length is 32768 tokens. However, you requested 38192 tokens (30000 in the messages, 8192 in the completion).", { status: 400 });
    return sse('complete');
  } });
  const options = { provider: 'Qwen', model: 'legacy-context', maxTokens:1048576, messages: [{ role: 'user', content: 'never shorten this' }] };
  assert.equal(await (await context.streamChat(options)).text(), 'complete');
  assert.deepEqual(requests.map((r) => r.max_tokens), [1048576, 8192, 2768]);
  assert.ok(requests.every((r) => r.messages[0].content === 'never shorten this'));
  await (await context.streamChat(options)).text();
  assert.equal(requests[3].max_tokens, 8192);
  assert.equal(context.reportedRemainingOutput('maximum context length is 32768 tokens, 40000 input tokens'), undefined);
});

test('continuation closes unfinished file, ignores attempts to overwrite completed paths and duplicate shell actions', () => {
  const context = load(utilities);
  const previous = artifact + file('src/App.tsx', 'original') + '<kiwiAction type="shell">npm install</kiwiAction>' + '<kiwiAction type="file" filePath="src/Page.tsx">const page = ';
  const next = '42;</kiwiAction>' + file('/home/project/src/./App.tsx', 'OVERWRITE') + '<kiwiAction type="shell">npm install</kiwiAction>' + file('src/New.tsx', 'new') + close;
  const result = context.mergeGenerationContinuation(previous, next);
  assert.ok(result.startsWith(previous));
  assert.equal(context.completedMessageFiles(result)['src/App.tsx'], 'original\n');
  assert.equal(context.completedMessageFiles(result)['src/Page.tsx'], 'const page = 42;\n');
  assert.equal(context.completedMessageFiles(result)['src/New.tsx'], 'new\n');
  assert.ok(!result.includes('OVERWRITE'));
  assert.equal(result.match(/npm install/g).length, 1);
});

test('restart of unfinished file must match its exact checkpoint; mismatches never reach the parser', () => {
  const context = load(utilities);
  const previous = artifact + file('done.ts', 'done') + '<kiwiAction type="file" filePath="partial.ts">const n = ';
  const restarted = artifact + file('done.ts', 'WRONG') + file('partial.ts', 'const n = 5;') + file('last.ts', 'last') + close;
  const result = context.mergeGenerationContinuation(previous, restarted);
  assert.equal(context.completedMessageFiles(result)['partial.ts'], 'const n = 5;\n');
  assert.ok(!result.includes('WRONG'));
  assert.throws(() => context.mergeGenerationContinuation(previous, artifact + file('partial.ts', 'let x = 7;') + close), /断点不一致/);
});

test('multiple rounds use the real live parser without replaying completed file callbacks', () => {
  const context = load([...utilities, 'src/utils/normalizeArtifactEnvelope.ts', 'src/lib/runtime/message-parser.ts']);
  const written = [];
  context.written = written;
  const parser = vm.runInContext('new StreamingMessageParser({callbacks:{onActionClose: ({action}) => written.push({...action})}})', context);
  let text = artifact + file('one.ts', '1') + '<kiwiAction type="file" filePath="two.ts">2';
  parser.parse('same-message', text);
  text = context.mergeGenerationContinuation(text, '</kiwiAction>' + file('one.ts', 'OVERWRITE') + '<kiwiAction type="file" filePath="three.ts">3');
  parser.parse('same-message', text);
  text = context.mergeGenerationContinuation(text, '</kiwiAction>' + close);
  parser.parse('same-message', text);
  assert.deepEqual(written.map((a) => [a.filePath, a.content]), [['one.ts', '1\n'], ['two.ts', '2\n'], ['three.ts', '3\n']]);
});

test('a truncated replay of a completed file cannot overwrite it, and exact tail overlap is removed', () => {
  const context = load(utilities);
  const previous = artifact + file('done.ts', 'x'.repeat(80));
  assert.equal(context.mergeGenerationContinuation(previous, '<kiwiAction type="file" filePath="done.ts">WRONG'), previous);
  const next = previous.slice(-60) + file('new.ts', 'new') + close;
  assert.equal(context.mergeGenerationContinuation(previous, next), previous + file('new.ts', 'new') + close);
});

test('short repeated syntax is real code, not assumed replay; tags may be split at any character', () => {
  const context = load(utilities);
  assert.equal(context.mergeGenerationContinuation(artifact + '<kiwiAction type="file" filePath="x.ts">if (a) {if (b) {foo();}', '}'), artifact + '<kiwiAction type="file" filePath="x.ts">if (a) {if (b) {foo();}}');
  const full = artifact + file('a.ts', 'export const a = { nested: {} };') + close;
  for (let split = 1; split < full.length; split++) {
    assert.equal(context.mergeGenerationContinuation(full.slice(0, split), full.slice(split)), full, `split ${split}`);
  }
});

test('truncated bare Qwen code is format-corrected rather than continued as prose', () => {
  const context = load([...utilities, 'src/utils/normalizeArtifactEnvelope.ts', 'src/lib/runtime/message-parser.ts']);
  const bare = '```tsx\nexport default function App(){ return <div className="login">登录</div>; }';
  assert.equal(context.generationNeedsContinuation(bare, 'length'), false);
  assert.equal(context.generationHasUnscopedCode(artifact + file('vite-env.d.ts','setup') + close + '\n' + bare),true, 'closed setup artifacts cannot hide unparsed code');
  assert.equal(context.generationNeedsContinuation(artifact + file('src/vite-env.d.ts','/// <reference types="vite/client" />') + '\n' + bare, 'length'), false, 'setup files followed by fenced app source need format correction too');
  assert.equal(context.generationNeedsContinuation(artifact + '<kiwiAction type="file" filePath="README.md">\n```tsx\nexample', 'length'), true, 'fences inside file contents remain untouched');
  assert.equal(context.generationNeedsContinuation('[kiwiArtifact id="p"]' + bare, 'length'), false);
  assert.equal(context.generationNeedsContinuation(artifact + '<kiwiAction type="file" filePath="src/App.tsx">export default', 'length'), true);
  assert.equal(context.generationNeedsContinuation('<kiwiArt', 'length'), true);
  assert.equal(context.generationNeedsContinuation(artifact + file('src/App.tsx', 'export default function App(){return null;}') + close, 'stop'), false);
  // Exercise the live file parser after a replacement, with a fresh cursor.
  const written=[];context.written=written;
  const parser=vm.runInContext('new StreamingMessageParser({callbacks:{onActionClose:({action})=>written.push({...action})}})',context);
  parser.parse('unformatted',bare);
  assert.equal(written.length,0);
  const corrected=artifact+file('src/App.tsx','export default function App(){return <div>登录</div>;}')+close;
  parser.parse('replacement',corrected);
  assert.equal(written.length,1);assert.equal(written[0].filePath,'src/App.tsx');
  assert(written[0].content.includes('登录'));
});
