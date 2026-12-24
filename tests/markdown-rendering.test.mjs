import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ReactMarkdown from 'react-markdown';

// Run the actual Markdown component with only application stores and code highlighting stubbed.
const source=fs.readFileSync('src/components/chat/Markdown.tsx','utf8');
const output=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
const exports={};
const dependencies={
 react:{...React,memo:fn=>fn,useMemo:fn=>fn()},
 'react/jsx-runtime':await import('react/jsx-runtime'),
 'react-markdown':ReactMarkdown,
 '~/utils/logger':{createScopedLogger:()=>({trace(){},error(){}})},
 '~/utils/markdown':{remarkPlugins:()=>[],rehypePlugins:()=>[]},
 '~/lib/stores/workbench':{workbenchStore:{artifacts:{get:()=>({})}}},
 './Artifact':{Artifact:()=>null},
 './CodeBlock':{CodeBlock:({code})=>React.createElement('pre',{'data-highlighted':true},code)},
 './Markdown.module.scss':{},
};
vm.runInNewContext(output,{exports,require:id=>{assert.ok(id in dependencies,id);return dependencies[id];}});
const render=children=>renderToStaticMarkup(exports.Markdown({children}));

test('empty and unfinished fenced code blocks do not crash the conversation',()=>{
 for(const text of ['```','```tsx','```\n```','```tsx\n```','before\n\n```tsx\n']){
  assert.match(render(text),/<pre[ >]/);
 }
});
test('streaming a code fence through every prefix remains renderable',()=>{
 const content='Explanation\n\n```tsx\nconst value = 1;\n```\n\nDone';
 for(let i=0;i<=content.length;i++) assert.doesNotThrow(()=>render(content.slice(0,i)),`prefix ${i}`);
 assert.match(render(content),/data-highlighted/);
 assert.match(render(content),/const value = 1;/);
});
test('pre renderer preserves empty, missing and non-code nodes',()=>{
 const {pre}=exports.Markdown({children:''}).props.components;
 for(const node of [undefined,{children:[]},{children:[{type:'element',tagName:'code',children:[]}]},{children:[{type:'text',value:'plain'}]}]){
  assert.match(renderToStaticMarkup(pre({node,children:'preserved'})),/preserved/);
 }
});

