import { parse } from '@babel/parser';
import path from 'node:path';
import { readFileSync } from 'node:fs';
export default function localEditor(root, { leases = true } = {}) {
  return {
    name: 'lynx-local-editor', enforce: 'pre',
    configResolved(config) {
      // CLI --open (including one inside package.json scripts) must not override
      // the embedded preview policy and launch the user's external browser.
      if (config.server) config.server.open = false;
      if (config.preview) config.preview.open = false;
    },
    configureServer(server) {
      if (!leases) return;
      server.middlewares.use('/__lynx_preview_activity', async (req, res) => {
        try {
          let raw = '';
          for await (const chunk of req) {
            raw += chunk;
            if (raw.length > 4096) throw new Error('Invalid preview lease');
          }
          const { clientId, sequence, release } = JSON.parse(raw || '{}');
          const response = await fetch(`http://127.0.0.1:${process.env.PORT || 3001}/preview-lease`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ projectDir: root, clientId, sequence, release }),
          });
          res.statusCode = response.ok ? 204 : 400;
        } catch { res.statusCode = 400; }
        res.end();
      });
    },
    transformIndexHtml() {
      return [{ tag: 'script', attrs: {}, children: '(() => {\n' + readFileSync(new URL('./editor-runtime.js', import.meta.url), 'utf8').replace('__LYNX_LEASES__', String(leases)) + '\n})();', injectTo: 'head-prepend' }];
    },
    transform(code, id) {
      const file = id.split('?')[0];
      if (!/\.[jt]sx$/.test(file) || file.includes('node_modules')) return;
      const ast = parse(code, { sourceType: 'module', plugins: ['jsx', 'typescript'] });
      const edits = [];
      function visit(node, inMap = false) {
        if (!node || typeof node !== 'object') return;
        if (node.type === 'CallExpression' && node.callee?.property?.name === 'map') inMap = true;
        if (node.type === 'JSXElement' && node.openingElement.name.type === 'JSXIdentifier' && /^[a-z]/.test(node.openingElement.name.name)) {
          const opening = node.openingElement;
          const name = opening.name.name;
          const rel = path.relative(root, file).split(path.sep).join('/');
          const literal = node.children.map(n => n.type === 'JSXText' ? n.value : n.type === 'JSXExpressionContainer' && n.expression.type === 'StringLiteral' ? n.expression.value : '').join('');
          const attrs = {
            'data-plugin-component-file-path': rel,
            'data-plugin-component-unique-id': `${rel}:${node.start}:${node.end}`,
            'data-plugin-start-line-column': `${node.loc.start.line}:${node.loc.start.column}`,
            'data-plugin-end-line-column': `${node.loc.end.line}:${node.loc.end.column}`,
            'data-plugin-tag-content': literal,
            'data-plugin-language': 'react',
            'data-plugin-element-map': inMap ? 'true' : '',
            'data-plugin-has-element-children': node.children.some(n => n.type !== 'JSXText' && !(n.type === 'JSXExpressionContainer' && n.expression.type === 'StringLiteral')) ? 'true' : 'false',
          };
          edits.push([opening.name.end, Object.entries(attrs).map(([k,v]) => ` ${k}="${encodeURIComponent(v)}"`).join('')]);
        }
        for (const [key, val] of Object.entries(node)) {
          if (key === 'loc' || key === 'extra') continue;
          if (Array.isArray(val)) val.forEach(n => visit(n, inMap));
          else if (val && typeof val === 'object') visit(val, inMap);
        }
      }
      visit(ast);
      for (const [at, value] of edits.sort((a,b) => b[0]-a[0])) code = code.slice(0,at)+value+code.slice(at);
      return { code, map: null };
    },
  };
}
