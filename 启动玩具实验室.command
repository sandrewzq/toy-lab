#!/bin/zsh
set -eu
cd "${0:A:h}"

# Finder 启动的终端可能没有加载开发环境的 PATH。
export PATH="$PATH:$HOME/.local/nodejs/bin:/opt/homebrew/bin:/usr/local/bin"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo "未找到 Node.js 和 npm。请安装 Node.js 24 后重新打开。"
  exit 1
fi

echo "正在启动玩具实验室 · 本地预览"
if [[ ! -x node_modules/.bin/vite || ! -x node_modules/.bin/tsx ]]; then
  npm ci
fi
if [[ ! -d content ]]; then
  npm run example
elif [[ ! -f content/packs.json ]]; then
  npm run content
fi
npm run predev
exec node scripts/preview-web.mjs
