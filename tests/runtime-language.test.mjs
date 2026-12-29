import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
const require = createRequire(import.meta.url);
const native = require('../electron/runtime-language.cjs');
const { runStreamingCommand } = require('../electron/command-runtime.cjs');
function load(files, globals = {}) {
  const context = vm.createContext({ TextEncoder, TextDecoder, ReadableStream, Response, setTimeout, clearTimeout,
    reportClientError() {}, observeClientOperation: async (_type, operation) => operation(), ...globals });
  for (const file of ['src/locales/runtimeText.ts', ...files]) {
    const source = fs.readFileSync(file, 'utf8').replace(/^import .*;\r?\n/gm, '').replace(/export /g, '');
    vm.runInContext(stripTypeScriptTypes(source, {mode:'transform'}), context);
  }
  return context;
}
test('runtime messages follow each language switch without changing arguments or old output', () => {
  const c = load([]);
  const path = 'C:\\项目\\example';
  c.setRuntimeLanguage('en_US');
  assert.equal(c.runtimeText('执行目录', 'Working directory') + ': ' + path, 'Working directory: ' + path);
  const old = c.runtimeText('旧消息', 'Old message');
  c.setRuntimeLanguage('zh_CN');
  assert.equal(c.runtimeText('执行目录', 'Working directory'), '执行目录');
  assert.equal(old, 'Old message');
  c.setRuntimeLanguage('en-US');
  assert.equal(c.runtimeText('项目根目录', 'Project root'), 'Project root');
});
test('model failures use the selected language and preserve original HTTP details', async () => {
  const c = load(['src/lib/llm.ts'], {fetch:async () => new Response('provider-detail-中文', {status:401})});
  for (const [language, expected] of [['en_US', /Authentication failed/], ['zh_CN', /鉴权失败/]]) {
    c.setRuntimeLanguage(language);
    await assert.rejects(c.streamChat({provider:'Qwen',model:'test',messages:[]}), error => {
      assert.match(error.message, expected);
      assert.match(error.message, /401/);
      assert.match(error.message, /provider-detail-中文/);
      return true;
    });
  }
});
test('generated startup titles, history notices and checkpoint protection use both languages', () => {
  const c = load(['src/utils/artifactActions.ts','src/utils/commandCwd.ts','src/utils/completeStartupActions.ts','src/utils/conversationSnapshot.ts','src/utils/generationContinuation.ts']);
  const files = {'package.json':JSON.stringify({scripts:{dev:'vite'}})};
  for (const [language,title,notice,error] of [
    ['en_US','Start project preview',/previous execution/,/file checkpoint/],
    ['zh_CN','启动项目预览',/上次执行/,/断点不一致/],
  ]) {
    c.setRuntimeLanguage(language);
    const result = c.completeStartupActions('',files,{repairing:false,isNewWorkspace:true});
    assert.ok(result.includes(`title="${title}"`));
    assert.ok(result.includes('npm install') && result.includes('npm run dev'));
    assert.match(c.historicalActionStatus({status:'running'}).error,notice);
    assert.throws(() => c.mergeGenerationContinuation('<kiwiArtifact id="p"><kiwiAction type="file" filePath="src/App.tsx">original', '<kiwiAction type="file" filePath="src/App.tsx">changed</kiwiAction></kiwiArtifact>'),error);
  }
});
test('native command progress changes language while stdout, stderr and execution options stay intact', async () => {
  for (const [language, running, waiting] of [['en_US',/Running/,/Waiting for dependency installation/],['zh_CN',/正在执行/,/正在等待依赖安装/]]) {
    native.setLanguage(language);
    const child = new EventEmitter(); child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
    const events = []; let actualCommand, actualOptions;
    runStreamingCommand('npm install','C:/project', e=>events.push(e), {heartbeatMs:5,spawn:(command,_args,options)=>{actualCommand=command;actualOptions=options;return child;}});
    child.emit('spawn');
    await new Promise(resolve=>setTimeout(resolve,25));
    assert.match(events[0].data,running);
    assert.ok(events.some(e=>waiting.test(e.data || '')));
    child.stdout.emit('data',Buffer.from('npm 原始输出\n'));
    child.stderr.emit('data',Buffer.from('external error 未翻译\n'));
    child.emit('close',2);
    assert.equal(actualCommand,'npm install');
    assert.equal(actualOptions.cwd,'C:/project');
    assert.equal(actualOptions.windowsHide,true);
    assert.equal(events.at(-1).code,2);
    assert.ok(events.at(-1).output.endsWith('npm 原始输出\nexternal error 未翻译\n'));
  }
});
test('native language synchronization validates values and Windows packaging includes the helper', () => {
  native.setLanguage('en_US'); native.setLanguage(null); native.setLanguage({});
  assert.equal(native.runtimeText('保存安装包','Save installer'),'Save installer');
  native.setLanguage('zh_CN');
  assert.equal(native.runtimeText('保存安装包','Save installer'),'保存安装包');
  assert.match(fs.readFileSync('electron-builder.yml','utf8'),/electron\/runtime-language\.cjs/);
  const i18n = fs.readFileSync('src/locales/il8n.ts','utf8');
  assert.match(i18n,/setRuntimeLanguage\(language\)/);
  assert.match(i18n,/electronAPI\?\.setLanguage\?\.\(language\)/);
  assert.match(i18n,/i18n.on\('languageChanged', updateDocumentLanguage\)/);
});

test('runtime message paths contain no unlocalized Chinese literals', async () => {
  const ts = require('typescript');
  const files = ['src/utils/shell.ts','src/lib/llm.ts','src/lib/hooks/useChat.ts','src/lib/hooks/usePromptEnhancer.ts','src/lib/persistence/useChatHistory.ts','src/lib/stores/workbench.ts','src/lib/runtime/action-runner.ts','src/utils/repairValidation.ts','src/utils/conversationSnapshot.ts','src/utils/completeStartupActions.ts','src/utils/generationContinuation.ts','electron/main.cjs','electron/release-download.cjs','electron/command-runtime.cjs'];
  for (const file of files) {
    const source = ts.createSourceFile(file, fs.readFileSync(file,'utf8'), ts.ScriptTarget.Latest, true);
    const visit = node => {
      if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) && /\p{Script=Han}/u.test(node.text)) {
        let parent = node.parent, localized = false;
        while (parent) {
          if ((ts.isCallExpression(parent) && parent.expression.getText(source) === 'runtimeText') || (ts.isConditionalExpression(parent) && /language/.test(parent.condition.getText(source)))) localized = true;
          parent = parent.parent;
        }
        assert.ok(localized, file + ': unlocalized runtime message: ' + node.text.slice(0,100));
      }
      ts.forEachChild(node,visit);
    };
    visit(source);
  }
});
