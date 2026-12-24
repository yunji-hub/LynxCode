import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('preview compilation overlays and runtime failures reach the workbench error protocol', () => {
  const messages = [], listeners = {}, observers = [];
  let overlays = [];
  const context = vm.createContext({
    HTMLScriptElement: class {},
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
  const script = vm.runInContext('new HTMLScriptElement()', context);
  script.src = 'http://localhost:5175/src/main.tsx';
  listeners.error({target: script});
  assert.match(messages[3].error.stack, /Script load error.*main.tsx/);
});


test('desktop dev logs publish errors after readiness without waiting for END', () => {
  const source = fs.readFileSync('src/utils/shell.ts','utf8');
  const start = source.indexOf("                  const chunk = parsed.data ?? '';");
  const end = source.indexOf("                } else if (parsed?.status === 'error')", start);
  const branch = source.slice(start,end).replaceAll('this.#isStreaming', 'streaming');
  const diagnostics = [], previews = [];
  const ctx = vm.createContext({parsed:{}, terminalBuffer:'', settled:false, streaming:true, diagnosticRound:7,
    commandStr:'npm run dev', extractLocalPreviewUrl: text => text.includes('http://localhost:5175/') ? {url:'http://localhost:5175/'} : null,
    priviews:{updatePreviews:url=>previews.push(url)}, isWebStartDev:{set(){}}, resolve(){},
    workbenchStore:{updateTerminalContent:(text,round)=>diagnostics.push([text,round]),setBuildComplete(){},currentView:{set(){}},handlerRunProcessDataBase:{set(){}}},
  });
  vm.runInContext('globalThis.receive = function(data) { parsed = {data}; '+branch+' };',ctx);
  ctx.receive('Local: http://localhost:5175/\n');
  ctx.receive('[vite] Pre-transform error: Failed to load url /src/');
  ctx.receive('main.tsx. Does the file exist?\n');
  assert.equal(ctx.settled,true);
  assert.equal(previews.length,1);
  assert.match(diagnostics.at(-1)[0], /Failed to load url \/src\/main.tsx/);
  assert.equal(diagnostics.at(-1)[1],7);
});
