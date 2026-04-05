#!/usr/bin/env bash
# Export src/agent/diagrams/agent-architecture.drawio → public/diagrams/export/*.svg
# Requires draw.io desktop CLI or Docker (rlespinasse/drawio-export).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IN="$ROOT/src/agent/diagrams/agent-architecture.drawio"
OUT="$ROOT/public/diagrams/export"
mkdir -p "$OUT"

if [[ ! -f "$IN" ]]; then
  echo "not found: $IN" >&2
  exit 1
fi

run_drawio() {
  local bin="$1"
  shift
  "$bin" "$@"
}

names=(01-orchestration 02-tool-routing 03-http-overview 04-loop-summary)

DRAWIO_BIN="${DRAWIO:-}"
if [[ -z "$DRAWIO_BIN" ]] && command -v drawio >/dev/null 2>&1; then
  DRAWIO_BIN="$(command -v drawio)"
fi
if [[ -z "$DRAWIO_BIN" && -x "/Applications/draw.io.app/Contents/MacOS/drawio" ]]; then
  DRAWIO_BIN="/Applications/draw.io.app/Contents/MacOS/drawio"
fi

if [[ -n "$DRAWIO_BIN" ]]; then
  echo "Using draw.io CLI: $DRAWIO_BIN"
  for i in 0 1 2 3; do
    run_drawio "$DRAWIO_BIN" -x -f svg -p "$i" -o "$OUT/${names[i]}.svg" "$IN"
    echo "  wrote ${names[i]}.svg"
  done
  exit 0
fi

echo "draw.io desktop CLI が見つかりません。" >&2
echo "次のいずれかを行ってください:" >&2
echo "  1) https://github.com/jgraph/drawio-desktop/releases からインストール（macOS は通常 ${DRAWIO_BIN:-/Applications/draw.io.app/Contents/MacOS/drawio}）" >&2
echo "  2) 環境変数 DRAWIO=/path/to/drawio を設定してから再実行" >&2
echo "  3) Docker 利用: https://github.com/rlespinasse/drawio-export の README に従い SVG を生成し、$OUT/ に配置" >&2
echo "  4) VS Code の Draw.io Integration で $IN を開く（プレビューのみ・SVG 一括出力は別）" >&2
exit 1
