#!/usr/bin/env bash
# deploy.sh [vX.Y.Z] — публикация прототипа на GitHub Pages
#   ./deploy.sh          → коммит "deploy: дата"
#   ./deploy.sh v0.2.0   → коммит + тег v0.2.0
set -euo pipefail
cd "$(dirname "$0")"
VER="${1:-}"

echo "→ 1/4 Копирую сайт в корень репо (что отдаёт Pages)..."
cp 03_prototype/index.html ./index.html
mkdir -p ./legal
cp 03_prototype/legal/terms.html ./legal/terms.html
cp 03_prototype/legal/privacy.html ./legal/privacy.html
cp 03_prototype/manifest.json ./manifest.json
cp 03_prototype/icon-192.png  ./icon-192.png
cp 03_prototype/icon-512.png  ./icon-512.png
mkdir -p ./img/demo
cp 03_prototype/img/demo/* ./img/demo/
cp 03_prototype/sw.js ./sw.js

echo "→ 2/4 Тесты прототипа (jsdom)..."
(cd 03_prototype/qa && node test_suite.js 2>&1 | tail -2)

echo "→ 3/4 Коммит..."
git add -A
if [ -n "$VER" ]; then
  git commit -q -m "deploy: $VER"
  git tag -f "$VER" -m "$VER"
  echo "   тег: $VER"
else
  git commit -q -m "deploy: $(date '+%Y-%m-%d %H:%M')"
fi

echo "→ 4/4 Push..."
git push origin main
[ -n "$VER" ] && git push --tags

echo "✅ Готово. Сайт обновится за ~1 мин:"
echo "   https://flautist1-cyber.github.io/garden_diary/"
