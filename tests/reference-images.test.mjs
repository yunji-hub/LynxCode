import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';

const png = 'data:image/png;base64,cG5n';
const jpeg = 'data:image/jpeg;base64,anBlZw==';
function contextFor(file, globals = {}) {
  const context = vm.createContext({ runtimeText: (zh, en) => zh,reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(), ...globals});
  const source = fs.readFileSync(file, 'utf8').replace(/^import .*;\r?\n/gm, '').replace(/export /g, '');
  vm.runInContext(stripTypeScriptTypes(source, { mode: 'transform' }), context);
  return context;
}

test('reference attachments survive native, imported and nested host formats without duplicates', () => {
  const { referenceImages } = contextFor('src/utils/referenceImages.ts');
  const images = referenceImages([
    { type: 'text', text: 'not an image' },
    { type: 'image', image: png },
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'anBlZw==' } },
    { type: 'image_url', image_url: { url: png } },
    [jpeg], null,
  ]);
  assert.deepEqual(Array.from(images), [png, jpeg]);
  assert.deepEqual(Array.from(referenceImages(png)), [png]);
});

test('OpenAI receives full original screenshots with high detail', () => {
  const context = contextFor('src/lib/llm.ts', { TextEncoder, TextDecoder });
  const request = context.buildRequest({ provider: 'OpenAI', model: 'vision-model', messages: [{ role: 'user', content: 'recreate', images: [png, jpeg] }], disableThinking: false });
  const body = JSON.parse(request.body);
  assert.equal(body.messages[0].content[1].image_url.url, png);
  assert.equal(body.messages[0].content[2].image_url.url, jpeg);
  assert.equal(body.messages[0].content[1].image_url.detail, 'high');
});

test('Claude and Gemini preserve image format and bytes, and image tasks retain default reasoning', () => {
  const context = contextFor('src/lib/llm.ts', { TextEncoder, TextDecoder });
  const options = { model: 'gemini-2.5-pro', messages: [{ role: 'user', content: 'recreate', images: [jpeg] }], disableThinking: false };
  const claude = JSON.parse(context.buildRequest({ ...options, provider: 'Anthropic' }).body);
  assert.equal(claude.messages[0].content[1].source.media_type, 'image/jpeg');
  assert.equal(claude.messages[0].content[1].source.data, 'anBlZw==');
  const google = JSON.parse(context.buildRequest({ ...options, provider: 'Google' }).body);
  assert.equal(google.contents[0].parts[1].inline_data.mime_type, 'image/jpeg');
  assert.equal(google.contents[0].parts[1].inline_data.data, 'anBlZw==');
  assert.equal(google.generationConfig?.thinkingConfig, undefined);
});

test('concurrent uploads retain all originals in order and enforce a shared image count', async () => {
  const source = fs.readFileSync('src/components/chat/BaseChat.tsx', 'utf8');
  const start = source.indexOf('    const uploadQueue =');
  const end = source.indexOf('    const handleFileUpload =', start);
  let images = [], files = [];
  const errors = [];
  const context = vm.createContext({ runtimeText: (zh, en) => zh, reportClientError() {}, reportGeneratedDocument() {}, observeClientOperation: async (_type, operation) => operation(),
    uploadedFiles: [], imageDataList: [], useRef: (current) => ({ current }),
    setUploadedFiles: (value) => { files = value; }, setImageDataList: (value) => { images = value; },
    t: (key) => key, toastConfigNone: {}, toast: { error: (message) => errors.push(message) },
    FileReader: class {
      readAsDataURL(file) { this.result = file.data; Promise.resolve().then(() => this.onload()); }
    },
  });
  vm.runInContext(stripTypeScriptTypes(source.slice(start, end), { mode: 'transform' }), context);
  const file = (data) => ({ type: 'image/png', size: 2 * 1024 * 1024, data });
  context.first = [file(png), file(jpeg)];
  context.second = [file('third'), file('fourth')];
  vm.runInContext('acceptReferenceImages(first); acceptReferenceImages(second);', context);
  await vm.runInContext('uploadQueue.current', context);
  assert.deepEqual(Array.from(images), [png, jpeg, 'third']);
  assert.equal(files.length, 3);
  assert.equal(vm.runInContext('pendingImageReads.current', context), 0);
  assert.deepEqual(errors, ['chat.referenceCount']);
});
