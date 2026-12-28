import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import macExecutableUuid from './mac-executable-uuid.cjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (process.platform !== 'darwin') throw new Error('Run this script on macOS.');
const test = process.argv.includes('--test-package');
const arch = process.argv.includes('--arm64') ? 'arm64' : 'x64';
const machArch = arch === 'x64' ? 'x86_64' : 'arm64';
const identity = process.env.CSC_NAME?.replace(/^Developer ID Application:\s*/, '');
const appDirectory = arch === 'x64' ? 'mac' : 'mac-arm64';
if (!test && !process.env.CSC_NAME) throw new Error('Set CSC_NAME to your Developer ID Application identity, or use --test-package for local testing.');
if (!test && !process.env.APPLE_KEYCHAIN_PROFILE && !(process.env.APPLE_ID && process.env.APPLE_APP_SPECIFIC_PASSWORD && process.env.APPLE_TEAM_ID) && !(process.env.APPLE_API_KEY && process.env.APPLE_API_KEY_ID && process.env.APPLE_API_ISSUER)) throw new Error('Configure Apple notarization credentials before making a distribution package.');
// GitHub checkouts deliberately exclude publisher credentials. Fail before downloads.
let reportConfig = {};
try { reportConfig = JSON.parse(await fs.readFile(path.join(root,'electron/report-config.local.json'),'utf8')); } catch {}
const reportToken = process.env.OPEN_CORE_REPORT_TOKEN || reportConfig.reportToken;
if (!test && (typeof reportToken !== 'string' || reportToken.length < 20 || /configure|example|placeholder/i.test(reportToken))) {
 throw new Error('Missing report token: copy this project\'s electron/report-config.local.json from your publishing machine, or set OPEN_CORE_REPORT_TOKEN before packaging. Never commit this file.');
}
const release = path.join(root, '.release');
const work = path.join(release, arch === 'x64' ? 'mac-build' : 'mac-build-arm64');
const stage = path.join(work, 'app');
const editor = path.join(work, 'editor');
const tools = path.join(work, 'tools');
const npmTool = path.join(work, 'npm');
function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', env: process.env });
  if (result.error || result.status !== 0) throw result.error || new Error(`${command} failed (${result.status})`);
}
await fs.mkdir(work, { recursive: true });
for (const dir of [editor, tools, npmTool]) {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
}
// Use the same npm version as the bundled runtime, independently of host npm policies.
run('npm', ['install', '--prefix', npmTool, '--no-audit', '--no-fund', 'npm@10.9.2']);
const npmCli = path.join(npmTool, 'node_modules/npm/bin/npm-cli.js');
function npm(args) { run(process.execPath, [npmCli, ...args]); }
npm(['install', '--prefix', tools, '--no-audit', '--no-fund', 'electron-builder@26.0.12']);
npm(['install', '--prefix', editor, '--no-audit', '--no-fund', '@babel/parser@7.28.5']);
for (const file of ['editor-plugin.mjs', 'editor-runtime.js', 'source-patches.mjs']) await fs.copyFile(path.join(root, 'exec-service', file), path.join(editor, file));
const archiveName = `node-v22.17.1-darwin-${arch}.tar.gz`;
const archive = path.join(work, archiveName);
run('curl', ['--fail', '--location', '--retry', '3', '--output', archive, `https://nodejs.org/dist/v22.17.1/${archiveName}`]);
const sums = path.join(work, 'SHASUMS256.txt');
run('curl', ['--fail', '--location', '--retry', '3', '--output', sums, 'https://nodejs.org/dist/v22.17.1/SHASUMS256.txt']);
const expected = (await fs.readFile(sums, 'utf8')).split('\n').find(line => line.trim().endsWith(archiveName))?.split(/\s+/)[0];
if (!expected || crypto.createHash('sha256').update(await fs.readFile(archive)).digest('hex') !== expected) throw new Error('Node download checksum mismatch');
run('tar', ['-xzf', archive, '-C', work]);
const runtime = path.join(work, `node-v22.17.1-darwin-${arch}`);
// The desktop process prepends resources/runtime to PATH.
await fs.copyFile(path.join(runtime, 'bin', 'node'), path.join(runtime, 'node'));
await fs.chmod(path.join(runtime, 'node'), 0o755);
await fs.symlink('bin/npm', path.join(runtime, 'npm')).catch(error => { if (error.code !== 'EEXIST') throw error; });
await fs.symlink('bin/npx', path.join(runtime, 'npx')).catch(error => { if (error.code !== 'EEXIST') throw error; });
run('lipo', [path.join(runtime, 'node'), '-verify_arch', machArch]);
if (process.arch === arch) run(path.join(runtime, 'node'), ['--version']);
// Prepare Electron explicitly so app-builder cannot substitute its own download URL.
const electronName = `electron-v33.4.11-darwin-${arch}.zip`;
const electronZip = path.join(work, electronName);
const electronChecksums = path.join(work, 'electron-SHASUMS256.txt');
const mirror = process.env.ELECTRON_MIRROR || 'https://github.com/electron/electron/releases/download/';
const versionDirectory = process.env.ELECTRON_MIRROR ? (process.env.ELECTRON_CUSTOM_DIR || 'v33.4.11') : 'v33.4.11';
const electronBase = `${mirror.replace(/\/+$/, '')}/${versionDirectory}/`;
console.log(`Electron source: ${electronBase}${electronName}`);
run('curl', ['--fail', '--location', '--retry', '3', '--output', electronChecksums, electronBase + 'SHASUMS256.txt']);
const electronExpected = (await fs.readFile(electronChecksums, 'utf8')).split('\n').find(line => line.trim().endsWith(electronName))?.split(/\s+/)[0];
if (!electronExpected) throw new Error('Electron checksum entry missing');
const electronHash = async () => crypto.createHash('sha256').update(await fs.readFile(electronZip)).digest('hex');
if (await electronHash().catch(() => '') !== electronExpected) {
  run('curl', ['--fail', '--location', '--retry', '3', '--output', electronZip, electronBase + electronName]);
}
if (await electronHash() !== electronExpected) throw new Error('Electron download checksum mismatch');
const electronDist = path.join(work, `electron-darwin-${arch}`);
await fs.rm(electronDist, { recursive: true, force: true });
await fs.mkdir(electronDist, { recursive: true });
run('ditto', ['-x', '-k', electronZip, electronDist]);
await fs.access(path.join(electronDist, 'Electron.app/Contents/MacOS/Electron'));
run('lipo', [path.join(electronDist, 'Electron.app/Contents/MacOS/Electron'), '-verify_arch', machArch]);
npm(['run', 'build']);
await fs.rm(stage, { recursive: true, force: true });
await fs.mkdir(stage, { recursive: true });
for (const dir of ['dist', 'electron']) await fs.cp(path.join(root, dir), path.join(stage, dir), { recursive: true });
if (reportToken) await fs.writeFile(path.join(stage,'electron/report-config.local.json'),JSON.stringify({reportToken}),{mode:0o600});
for (const file of ['stats.html', 'stats.html.gz']) await fs.rm(path.join(stage, 'dist', file), { force: true });
for (const file of ['LICENSE', 'NOTICE', 'TRADEMARKS.md']) await fs.copyFile(path.join(root, file), path.join(stage, file));
await fs.writeFile(path.join(stage, 'package.json'), JSON.stringify({ name: 'lynxcode', version: '0.1.0', private: true, main: 'electron/main.cjs', description: 'LynxCode AI website builder', author: 'AI Website Builder Contributors', license: 'Apache-2.0' }));
const config = {
  appId: 'com.lynxcode.websitebuilder', productName: 'LynxCode', electronVersion: '33.4.11', asar: true, npmRebuild: false,
  electronDist,
  afterPack: path.join(root, 'scripts/mac-executable-uuid.cjs'),
  directories: { app: stage, output: release, buildResources: path.join(root, 'electron/build') },
  files: ['dist/**/*', 'electron/**/*', 'package.json', 'LICENSE', 'NOTICE', 'TRADEMARKS.md'],
  extraResources: [
    { from: runtime, to: 'runtime' },
    { from: path.join(runtime, 'lib/node_modules'), to: 'runtime/lib/node_modules', filter: ['**/*'] },
    { from: editor, to: 'editor' },
    { from: path.join(editor, 'node_modules'), to: 'editor/node_modules', filter: ['**/*'] },
  ],
  mac: { target: [{ target: 'dmg', arch: [arch] }], icon: path.join(root, 'electron/build/icon.png'), identity: test ? '-' : identity, hardenedRuntime: !test, notarize: !test, extendInfo: {NSLocalNetworkUsageDescription: 'Connect to the configured management server for usage reports and version checks.'}, binaries: ['Contents/Resources/runtime/node', 'Contents/Resources/runtime/bin/node'] },
  artifactName: `LynxCode-mac-${arch}-0.1.0.dmg`,
};
const configPath = path.join(work, 'electron-builder.json');
if (test) {
  const entitlements = path.join(work, 'entitlements.test.plist');
  await fs.writeFile(entitlements, '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>com.apple.security.cs.allow-jit</key><true/><key>com.apple.security.cs.disable-library-validation</key><true/></dict></plist>');
  config.mac.entitlements = entitlements;
  config.mac.entitlementsInherit = entitlements;
}
await fs.writeFile(configPath, JSON.stringify(config, null, 2));
run(process.execPath, [path.join(tools, 'node_modules/electron-builder/cli.js'), '--config', configPath, '--mac', `--${arch}`, '--publish', 'never']);
const resources = path.join(release, appDirectory, 'LynxCode.app', 'Contents', 'Resources');
await fs.access(path.join(resources, 'editor/node_modules/@babel/parser/package.json'));
await fs.access(path.join(resources, 'runtime/lib/node_modules/npm/bin/npm-cli.js'));
run(process.arch === arch ? path.join(resources, 'runtime/node') : process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(pathToFileURL(path.join(resources, 'editor/editor-plugin.mjs')).href)}); console.log('Packaged editor dependencies verified');`]);
run('lipo', [path.join(resources, 'runtime/node'), '-verify_arch', machArch]);
run('lipo', [path.join(release, appDirectory, 'LynxCode.app/Contents/MacOS/LynxCode'), '-verify_arch', machArch]);
// Verify only: UUIDs must never be rewritten after signing/notarization.
await macExecutableUuid.verifyBundle(path.join(release, appDirectory, 'LynxCode.app'), 'com.lynxcode.websitebuilder', 'LynxCode');
run('codesign', ['--verify', '--deep', '--strict', '--verbose=2', path.join(release, appDirectory, 'LynxCode.app')]);
// Verify the signed output contains the permission purpose string.
run('/usr/libexec/PlistBuddy',['-c','Print :NSLocalNetworkUsageDescription',path.join(release, appDirectory, 'LynxCode.app/Contents/Info.plist')]);
if (process.arch !== arch) console.log('Cross-build: dependency import checked with host Node. Runtime testing on the target architecture is still required.');
if (!test) {
  run('xcrun', ['stapler', 'validate', path.join(release, appDirectory, 'LynxCode.app')]);
  run('spctl', ['--assess', '--type', 'execute', '--verbose', path.join(release, appDirectory, 'LynxCode.app')]);
}
console.log(`Created ${path.join(release, `LynxCode-mac-${arch}-0.1.0.dmg`)}`);
if (test) console.log('Local test package only. This package has not been Developer ID signed or notarized.');
