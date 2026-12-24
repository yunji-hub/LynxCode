import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';

const context = vm.createContext({});
const source = fs.readFileSync('src/utils/missingProjectImports.ts', 'utf8').replace('export function', 'function');
vm.runInContext(stripTypeScriptTypes(source, { mode: 'transform' }), context);
const check = files => Array.from(context.missingProjectImports(files));

test('missing App and stylesheet are identified and clear only after files are supplied', () => {
  const files = { 'src/main.tsx': 'import App from "./App";\nimport "./index.css";' };
  assert.deepEqual(check(files), ['src/main.tsx -> ./App', 'src/main.tsx -> ./index.css']);
  files['src/App.tsx'] = 'export default function App(){return null;}';
  assert.deepEqual(check(files), ['src/main.tsx -> ./index.css']);
  files['src/index.css'] = 'body {}';
  assert.deepEqual(check(files), []);
});

test('directory imports, runtime js paths, absolute workspace prefixes and package imports resolve', () => {
  assert.deepEqual(check({
    '/home/project/src/main.tsx': 'import React from "react";\nimport Header from "./components";\nimport { x } from "./utils.js";',
    'src/components/index.tsx': 'export default () => null;',
    'src/utils.ts': 'export const x = 1;',
  }), []);
});

test('re-exports report missing modules while comments are ignored', () => {
  assert.deepEqual(check({ 'src/index.ts': '// import Fake from "./fake";\nexport { Header } from "./Header";' }), ['src/index.ts -> ./Header']);
});


test('HTML entry scripts are checked before preview startup, including nested pages and query strings', () => {
  assert.deepEqual(check({'index.html':'<script type="module" src="/src/main.tsx"></script>'}), ['index.html -> /src/main.tsx']);
  assert.deepEqual(check({'index.html':'<script src="/src/main.tsx?v=1"></script>', 'src/main.tsx':''}), []);
  assert.deepEqual(check({'pages/index.html':'<script src="./boot.js"></script>'}), ['pages/index.html -> ./boot.js']);
  assert.deepEqual(check({'index.html':'<!-- <script src="missing.js"></script> --><script src="https://cdn.example/a.js"></script>'}), []);
});
