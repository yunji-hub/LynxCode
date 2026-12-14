import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('preview compilation overlays and runtime failures reach the workbench error protocol', () => {
  const messages = [], listeners = {}, observers = [];
  let overlays = [];
  const context = vm.createContext({
    window: { addEventListener(type, handler) { listeners[type] = handler; } },
    document: { documentElement: {}, addEventListener() {}, querySelectorAll() { return overlays; } },
    parent: { postMessage(message) { messages.push(message); } },
    MutationObserver: class { constructor(callback) { observers.push(callback); } observe() {} },
    customElements: { whenDefined() { return new Promise(() => {}); } },
  });
  vm.runInContext(fs.readFileSync('exec-service/editor-runtime.js', 'utf8').replace('__LYNX_LEASES__', 'false'), context);
  const fields = { '.message': 'Unexpected token (25:1)', '.file': 'src/components/MiniSpark.tsx:25:1', '.frame': '25 | </kiwiArtifact>', '.stack': 'Parser error stack' };
  overlays = [{ shadowRoot: { querySelector(selector) { return { textContent: fields[selector] }; } } }];
  observers[0]();
  assert.equal(messages[0].type, 'iframe_runtime_error');
  assert.match(messages[0].error.stack, /MiniSpark.tsx:25:1/);
  assert.match(messages[0].error.stack, /<\/kiwiArtifact>/);
  observers[0]();
  assert.equal(messages.length, 1);
  listeners.error({ message: 'Render failed', filename: 'App.tsx', lineno: 4, colno: 2 });
  assert.match(messages[1].error.stack, /App.tsx:4:2/);
  listeners.unhandledrejection({ reason: new Error('Unhandled promise') });
  assert.equal(messages[2].error.message, 'Unhandled promise');
});
