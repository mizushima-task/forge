#!/usr/bin/env bash
# メモリ + 各リポジトリの主要ドキュメントを、このローカル知識ハブへ同期する（再実行可能）。
# アカウント紐づきのClaudeメモリを、機械ローカル（非クラウド・非アカウント）へミラーするのが主目的。
set -uo pipefail

HUB="$HOME/projects/forge-hub"
# メモリ同期元は開発機・アカウント固有なので環境変数で指定する（未設定ならメモリ同期はスキップ）。
# 例: export FORGE_MEMORY_SRC="/path/to/claude/project/memory"
MEM_SRC="${FORGE_MEMORY_SRC:-}"

mkdir -p "$HUB/memory" "$HUB/repo-docs"

echo "=== 1. Claudeメモリをミラー ==="
if [ -n "$MEM_SRC" ] && [ -d "$MEM_SRC" ]; then
  cp -f "$MEM_SRC"/*.md "$HUB/memory/" 2>/dev/null && echo "memory: $(ls -1 "$HUB/memory"/*.md | wc -l) files"
else
  echo "memory: skip（FORGE_MEMORY_SRC 未設定 or 不在）"
fi

echo "=== 2. リポジトリ主要ドキュメントをミラー ==="
DOCS=(
  "forge-bridge/ARCHITECTURE.md"
  "forge-bridge/SYNC.md"
  "forge-bridge/README.md"
  "forge-bridge/SETUP.md"
)
for rel in "${DOCS[@]}"; do
  src="$HOME/projects/$rel"
  if [ -f "$src" ]; then
    dst="$HUB/repo-docs/$(echo "$rel" | tr '/' '__')"
    cp -f "$src" "$dst"
  fi
done
echo "repo-docs: $(ls -1 "$HUB/repo-docs"/*.md 2>/dev/null | wc -l) files"

echo "=== 3. 改行コード正規化 ==="
sed -i 's/\r$//' "$HUB"/memory/*.md "$HUB"/repo-docs/*.md 2>/dev/null || true

echo "=== sync done: $HUB ==="
