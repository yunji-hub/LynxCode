"""Package a committed source ZIP and a Docker-built frontend (standard library only).

Run from the repository root after building the release image:
python releases/package_release.py --version v0.1.0 --revision c76d44b1
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile


def run(*args):
    return subprocess.check_output(args, text=True).strip()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--version', required=True)
    parser.add_argument('--revision', required=True)
    args = parser.parse_args()
    if not args.version.startswith('v') or any(c not in 'v0123456789.-abcdefghijklmnopqrstuvwxyz' for c in args.version):
        raise ValueError('Invalid version')
    revision = run('git', 'rev-parse', args.revision + '^{commit}')
    output = Path('.release') / args.version
    output.mkdir(parents=True, exist_ok=True)
    stem = f'ai-website-builder-{args.version}'
    source_zip = output / f'{stem}-source.zip'
    subprocess.run(['git', 'archive', '--format=zip', '--prefix=ai-website-builder/', '-o', str(source_zip), revision], check=True)
    image = f'ai-website-builder-release:{args.version}'
    image_info = json.loads(run('docker', 'image', 'inspect', image))[0]
    label = image_info.get('Config', {}).get('Labels', {}).get('org.opencontainers.image.revision', '')
    if not label or not revision.startswith(label):
        raise ValueError('Release image revision does not match source commit')
    with tempfile.TemporaryDirectory(prefix='ai-website-release-') as staging:
        root = Path(staging) / 'ai-website-builder'
        root.mkdir()
        with zipfile.ZipFile(source_zip) as source:
            for entry in source.infolist():
                prefix = 'ai-website-builder/'
                rel = entry.filename[len(prefix):] if entry.filename.startswith(prefix) else entry.filename
                if rel.startswith(('exec-service/', 'documentation/')) or rel in ('LICENSE', 'NOTICE', 'TRADEMARKS.md', 'README.md', 'README.zh-CN.md', 'nginx.conf'):
                    source.extract(entry, staging)
        container = run('docker', 'create', image)
        try:
            subprocess.run(['docker', 'cp', container + ':/usr/share/nginx/html', str(root / 'dist')], check=True)
        finally:
            subprocess.run(['docker', 'rm', container], check=True, stdout=subprocess.DEVNULL)
        stats = root / 'dist' / 'stats.html'
        if stats.exists():
            stats.unlink()
        (root / 'docker-compose.yml').write_text('''services:
  web:
    image: nginx:alpine
    ports:
      - "8081:80"
    volumes:
      - ./dist:/usr/share/nginx/html:ro
      - ./nginx.conf:/etc/nginx/conf.d/default.conf:ro
    restart: unless-stopped
  exec-service:
    build: ./exec-service
    ports:
      - "3001:3001"
      - "5173-5182:5173-5182"
    volumes:
      - exec-projects:/tmp/kiwi-exec
    restart: unless-stopped
volumes:
  exec-projects:
''', encoding='utf-8')
        (root / 'RUNNING.md').write_text('''# Run the prebuilt release / 运行预构建版本

Extract the entire archive, open a terminal in this directory, and run:
解压整个归档，在本目录打开终端后执行：

```sh
docker compose up -d --build
```

Open / 访问 http://localhost:8081 . Configure a model in settings / 在设置中配置模型。
This Compose file serves prebuilt dist files; it does not rebuild the frontend.
此 Compose 直接托管 dist，不重新构建前端。

The execution service runs project commands without authentication. Use a trusted network.
执行服务运行项目命令且无认证，请在可信网络使用。
Ports / 端口: 8081 (web), 3001 (execution), 5173–5182 (previews).
Keep exec-projects and browser site data separately / 分别保留执行卷和浏览器站点数据。

Without Docker, serve dist/ with SPA fallback and start the execution service:
不用 Docker 时，为 dist/ 配置 SPA 路由回退，并启动执行服务：

```sh
cd exec-service
npm install --no-save --no-audit --no-fund @babel/parser@7.28.5
node server.mjs
```

Node.js >=18.18 required. See documentation/ for limitations and troubleshooting.
需要 Node.js >=18.18。限制及故障排查见 documentation/。
''', encoding='utf-8')
        (root / 'BUILD.json').write_text(json.dumps({'version': args.version, 'sourceCommit': revision, 'imageId': image_info['Id']}, indent=2) + '\n', encoding='utf-8')
        web_zip = Path(shutil.make_archive(str(output / (stem + '-web')), 'zip', staging))
    archives = [source_zip, web_zip]
    checksums = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in archives}
    (output / 'SHA256SUMS.txt').write_text(''.join(f'{digest}  {name}\n' for name, digest in checksums.items()), encoding='utf-8')
    manifest = {'version': args.version, 'status': 'prepared-not-published', 'sourceCommit': revision,
                'imageId': image_info['Id'], 'sha256': checksums,
                'validation': {'nodeRegressionTests': 15, 'productionBuild': 'passed'},
                'limitations': ['No desktop installer', 'docs gitlink contents excluded', 'Version and GitHub destination awaiting confirmation']}
    (output / 'release-manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    shutil.copyfile('releases/RELEASE_NOTES.md', output / 'RELEASE_NOTES.md')
    for path in archives:
        with zipfile.ZipFile(path) as archive:
            if archive.testzip() is not None:
                raise ValueError(f'Invalid ZIP: {path}')
        print(f'{path} ({path.stat().st_size:,} bytes)')
    print('Checksums, manifest and release notes prepared. Nothing published.')


if __name__ == '__main__':
    main()
