#!/usr/bin/env bash
# 项目启动脚本：Vite 开发服务器 + Electron 桌面外壳
# 本项目是 Electron 项目，每次启动都必须拉起 Electron 窗口（只起 vite 是不够的）
export LANG=en_US.UTF-8
export LC_ALL=en_US.UTF-8

set -u

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR" || exit 1

DEV_PORT=5198
DEV_URL="http://localhost:${DEV_PORT}"

echo "==> 项目根目录: $ROOT_DIR"

# ---------- 1. 依赖检查 ----------
if [ ! -d "node_modules" ]; then
  echo "==> 未检测到 node_modules，开始安装依赖..."
  npm install --loglevel=error || { echo "!! 依赖安装失败"; exit 1; }
else
  echo "==> 依赖已安装，跳过 npm install"
fi

if [ ! -d "node_modules/electron" ]; then
  echo "!! 未检测到 electron 依赖，请执行: npm install electron --save-dev"
  exit 1
fi

# ---------- 2. 端口占用检查 ----------
port_in_use() {
  if command -v lsof >/dev/null 2>&1; then
    lsof -i:"$1" >/dev/null 2>&1
  else
    # Windows / Git Bash 环境
    netstat -ano 2>/dev/null | grep -q ":$1 .*LISTENING"
  fi
}

if port_in_use "$DEV_PORT"; then
  echo "!! 端口 $DEV_PORT 已被占用，请先关闭占用进程后重试"
  exit 1
fi

# ---------- 3. 启动 Vite 开发服务器 ----------
echo "==> 启动 Vite 开发服务器 (端口 $DEV_PORT)..."
npm run dev > "$ROOT_DIR/vite-dev.log" 2>&1 &
VITE_PID=$!

cleanup() {
  echo ""
  echo "==> 正在关闭服务..."
  if [ -n "${ELECTRON_PID:-}" ] && kill -0 "$ELECTRON_PID" 2>/dev/null; then
    kill "$ELECTRON_PID" 2>/dev/null
  fi
  if kill -0 "$VITE_PID" 2>/dev/null; then
    kill "$VITE_PID" 2>/dev/null
  fi
  exit 0
}
trap cleanup INT TERM

# 等待开发服务器就绪
READY=0
for _ in $(seq 1 60); do
  if ! kill -0 "$VITE_PID" 2>/dev/null; then
    echo "!! Vite 进程已退出，日志如下:"
    tail -n 40 "$ROOT_DIR/vite-dev.log"
    exit 1
  fi
  if port_in_use "$DEV_PORT"; then
    READY=1
    break
  fi
  sleep 1
done

if [ "$READY" -ne 1 ]; then
  echo "!! Vite 启动超时，日志如下:"
  tail -n 40 "$ROOT_DIR/vite-dev.log"
  kill "$VITE_PID" 2>/dev/null
  exit 1
fi

echo "==> Vite 已就绪: $DEV_URL"

# ---------- 4. 启动 Electron ----------
echo "==> 启动 Electron 桌面窗口..."
npm run electron:dev &
ELECTRON_PID=$!

echo ""
echo "======================================================"
echo "  Vite 开发地址 : $DEV_URL"
echo "  Electron 窗口 : 已启动（加载上述开发地址）"
echo "  日志文件      : $ROOT_DIR/vite-dev.log"
echo "  按 Ctrl+C 结束全部服务"
echo "======================================================"

wait "$ELECTRON_PID"
ELECTRON_EXIT=$?

echo "==> Electron 已退出 (code=$ELECTRON_EXIT)，关闭 Vite..."
cleanup
