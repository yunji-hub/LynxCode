import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { preparePreviewCommand } from '../electron/preview-command.cjs';

test('desktop Vite preview preserves original configuration and loads the portable editor', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'lynx-preview-'));
  try {
    await writeFile(path.join(root, 'package.json'), JSON.stringify({ scripts: { dev: 'vite --host', build: 'vite build' } }));
    await writeFile(path.join(root, 'vite.config.ts'), 'export default {}');
    assert.equal(await preparePreviewCommand('npm install', root, root, root), 'npm install');
    assert.equal(await preparePreviewCommand('npm run build', root, root, root), 'npm run build');
    const command = await preparePreviewCommand('npm run dev -- --port 5173', root, root, root);
    assert.equal(command, 'npm run dev -- --port 5173 --config .lynx-editor.config.mjs');
    const config = await readFile(path.join(root, '.lynx-editor.config.mjs'), 'utf8');
    assert.match(config, /import original from '.\/vite.config.ts'/);
    assert.match(config, /file:\/\/\/.*editor-plugin.mjs/);
    assert.match(config, /leases: false/);
    assert.match(config, /config.plugins/);
    assert.match(config, /server: \{ \.\.\.config.server, open: false \}/);
    assert.match(config, /preview: \{ \.\.\.config.preview, open: false \}/);
    assert.ok(!(await preparePreviewCommand('npm run dev -- --open',root,root,root)).includes('--open'));
    await writeFile(path.join(root, 'package.json'), JSON.stringify({ scripts: { start: 'vite --host' } }));
    assert.equal(await preparePreviewCommand('npm start', root, root, root),'npm start -- --config .lynx-editor.config.mjs');
    await writeFile(path.join(root, 'package.json'), JSON.stringify({ scripts: { dev: 'other-server' } }));
    assert.equal(await preparePreviewCommand('npm run dev', root, root, root), 'npm run dev');
  } finally { await rm(root, { recursive: true, force: true }); }
});
