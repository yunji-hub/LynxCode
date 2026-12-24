import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

test('missing layout utilities are reported after two checks while working CSS is left alone', async () => {
  for (const healthy of [false,true]) {
    const css=healthy?'<style>.flex{display:flex}.grid{display:grid}.fixed{position:fixed}.relative{position:relative}</style>':'';
    const dom=new JSDOM(`<!doctype html><html><head>${css}</head><body><div class="flex"><div class="grid"><div class="relative">Test</div></div><div class="fixed">Action</div></div></body></html>`,{runScripts:'outside-only',url:'http://localhost:5173'});
    const {window}=dom,messages=[];
    try {
      if (window.document.readyState!=='complete') await new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
      window.postMessage=message=>messages.push(message);
      window.eval(fs.readFileSync('exec-service/editor-runtime.js','utf8').replace('__LYNX_LEASES__','false'));
      const before=window.document.body.innerHTML;
      window.checkUtilityStyles();
      assert.equal(messages.length,0,'one sample is not sufficient');
      window.checkUtilityStyles();
      if(healthy) assert.equal(messages.length,0);
      else {
        assert.equal(messages.length,1);
        assert.match(messages[0].error.stack,/Utility stylesheet error/);
        assert.match(messages[0].error.stack,/expected display=flex/);
      }
      assert.equal(window.document.body.innerHTML,before,'diagnostics must not rewrite the design');
    } finally {window.close();}
  }
});

test('preview compilation overlays and runtime failures reach the workbench error protocol', () => {
  const messages = [], listeners = {}, observers = [];
  let overlays = [];
  const context = vm.createContext({
    HTMLScriptElement: class {},
    HTMLLinkElement: class {},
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
  const link = vm.runInContext('new HTMLLinkElement()', context);
  link.relList = {contains:value=>value==='stylesheet'};
  link.href = 'http://localhost:5175/src/index.css';
  listeners.error({target:link});
  assert.match(messages[4].error.stack, /Stylesheet load error.*index.css/);
});


test('desktop dev logs publish errors after readiness without waiting for END', () => {
  const source = fs.readFileSync('src/utils/shell.ts','utf8');
  const start = source.indexOf("                  const chunk = parsed.data ?? '';");
  const end = source.indexOf("                } else if (parsed?.status === 'error')", start);
  const branch = source.slice(start,end).replaceAll('this.#isStreaming', 'streaming');
  const diagnostics = [], previews = [];
  const ctx = vm.createContext({parsed:{}, terminalBuffer:'', settled:false, streaming:true, diagnosticRound:7,startsPreview:true,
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
