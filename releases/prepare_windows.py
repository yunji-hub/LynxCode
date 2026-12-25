"""Prepare the local test app; run electron-builder with electron-builder.yml next."""
from pathlib import Path
import json
import shutil
import argparse
import subprocess
import hashlib

parser = argparse.ArgumentParser()
parser.add_argument('--dist', required=True, help='Fresh frontend build directory; never reuse an older release ZIP')
args = parser.parse_args()
frontend = Path(args.dist).resolve()
if not (frontend / 'index.html').is_file():
    raise ValueError('A freshly built frontend with index.html is required')

root = Path('.release/windows-app')
root.mkdir(parents=True, exist_ok=True)
destination = (root / 'dist').resolve()
expected_parent = (Path.cwd() / '.release/windows-app').resolve()
if destination.parent != expected_parent:
    raise ValueError('Unexpected staging directory')
if destination.exists():
    shutil.rmtree(destination)
shutil.copytree(frontend, destination)
(root / 'electron').mkdir(exist_ok=True)
for name in ['main.cjs', 'preload.cjs', 'command-runtime.cjs', 'preview-command.cjs', 'model-catalog.cjs', 'telemetry.cjs', 'release-download.cjs']:
    shutil.copyfile(Path('electron') / name, root / 'electron' / name)
local_config = Path('electron/report-config.local.json')
if local_config.is_file():
    shutil.copyfile(local_config, root / 'electron/report-config.local.json')
for name in ['LICENSE', 'NOTICE', 'TRADEMARKS.md']:
    shutil.copyfile(name, root / name)
(root / 'electron' / 'build').mkdir(exist_ok=True)
shutil.copyfile('electron/build/icon.ico', root / 'electron' / 'build' / 'icon.ico')
(root / 'package.json').write_text(json.dumps({
    'name': 'lynx-ai-website-builder', 'version': '0.1.0',
    'description': 'Self-hosted AI website builder - local Windows test build',
    'author': 'AI Website Builder Contributors', 'license': 'Apache-2.0',
    'main': 'electron/main.cjs', 'private': True,
}, indent=2) + '\n', encoding='utf-8')
print('Prepared', root)
(root / 'build-info.json').write_text(json.dumps({
    'sourceCommit': subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip(),
    'sourceDirty': bool(subprocess.check_output(['git', 'status', '--porcelain'], text=True).strip()),
    'sourceDiffSha256': hashlib.sha256(subprocess.check_output(['git', 'diff', 'HEAD'])).hexdigest(),
    'version': '0.1.0', 'frontendSource': 'fresh production build supplied with --dist',
}, indent=2) + '\n', encoding='utf-8')

editor = Path('.release/windows-editor')
editor.mkdir(exist_ok=True)
subprocess.run(['npm.cmd', 'install', '--prefix', str(editor), '--no-audit', '--no-fund', '@babel/parser@7.28.5'], check=True)
for name in ['editor-plugin.mjs', 'editor-runtime.js', 'source-patches.mjs']:
    shutil.copyfile(Path('exec-service') / name, editor / name)
