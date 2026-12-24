const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function preparePreviewCommand(command, runDir, projectDir, editorDir) {
  const match = command.trim().match(/^npm\s+run\s+([\w:-]+)(?:\s|$)/) || command.trim().match(/^npm\s+(start)(?:\s|$)/);
  if (!match) return command;
  const pkg = JSON.parse(await fs.readFile(path.join(runDir, 'package.json'), 'utf8'));
  const script = pkg.scripts?.[match[1]] || '';
  if (!/^vite(?:\s|$)/.test(script) || /^vite\s+(?:build|preview)\b/.test(script)) return command;
  const configName = (await fs.readdir(runDir)).find(name => /^vite\.config\.[cm]?[jt]s$/.test(name));
  const original = configName ? `import original from './${configName}';` : 'const original = {};';
  const plugin = pathToFileURL(path.join(editorDir, 'editor-plugin.mjs')).href;
  await fs.writeFile(path.join(runDir, '.lynx-editor.config.mjs'), `${original}\nimport editor from ${JSON.stringify(plugin)};
export default async (env) => { const config = await (typeof original === 'function' ? original(env) : original);
return { ...config, server: { ...config.server, open: false }, preview: { ...config.preview, open: false }, plugins: [editor(${JSON.stringify(projectDir)}, { leases: false }), ...(config.plugins || [])] }; };`);
  const clean = command.replace(/\s+--config(?:=|\s+)\S+/g, '').replace(/\s+--open(?:=[^\s]+|\s+(?!-)[^\s]+)?/g, '').replace(/\s*&\s*$/, '');
  return `${clean}${/\s--(?:\s|$)/.test(clean) ? '' : ' --'} --config .lynx-editor.config.mjs`;
}
module.exports = { preparePreviewCommand };
