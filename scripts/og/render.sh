#!/bin/sh
# scripts/og/home.html 을 헤드리스 Chrome으로 찍어 src/app/opengraph-image.png 로 저장한다(Next가 og:image·twitter:image 태그를 붙인다).
set -e
cd "$(dirname "$0")/../.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
  --virtual-time-budget=5000 --window-size=1200,630 \
  --screenshot="$PWD/src/app/opengraph-image.png" "file://$PWD/scripts/og/home.html" 2>/dev/null
echo "src/app/opengraph-image.png"
