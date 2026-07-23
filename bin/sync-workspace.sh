#!/usr/bin/env bash
# モノレポ集約: メモリ + 主要ドキュメント + 全プロジェクトコード（重い生成物は除外）を
# このハブに集める。GitHubへ push する前に実行する。ライブの作業コピーは ~/projects/* のまま。
set -uo pipefail

HUB="$HOME/projects/forge-hub"
SRC="$HOME/projects"
# メモリ同期元は開発機・アカウント固有なので環境変数で指定する（未設定ならメモリ同期はスキップ）。
# 例: export FORGE_MEMORY_SRC="/path/to/claude/project/memory"
MEM_SRC="${FORGE_MEMORY_SRC:-}"

mkdir -p "$HUB/memory" "$HUB/repo-docs" "$HUB/projects"

echo "=== 1. Claudeメモリをミラー ==="
if [ -n "$MEM_SRC" ] && [ -d "$MEM_SRC" ]; then
  cp -f "$MEM_SRC"/*.md "$HUB/memory/" 2>/dev/null && echo "memory: $(ls -1 "$HUB/memory"/*.md | wc -l) files"
else
  echo "memory: skip（FORGE_MEMORY_SRC 未設定 or 不在）"
fi

echo "=== 2. 主要ドキュメントをミラー ==="
for rel in forge-bridge/ARCHITECTURE.md forge-bridge/SYNC.md \
           forge-bridge/README.md forge-bridge/SETUP.md; do
  [ -f "$SRC/$rel" ] && cp -f "$SRC/$rel" "$HUB/repo-docs/$(echo "$rel" | tr '/' '__')"
done
echo "repo-docs: $(ls -1 "$HUB/repo-docs"/*.md 2>/dev/null | wc -l) files"

echo "=== 3. プロジェクトコードを集約（重い生成物は除外）==="
EXCLUDES=(--exclude='.git' --exclude='node_modules' --exclude='logs' --exclude='work'
          --exclude='.venv' --exclude='training/.venv' --exclude='unsloth_compiled_cache'
          --exclude='__pycache__' --exclude='*.sqlite' --exclude='dist' --exclude='*.pyc')
for p in forge-bridge forge-learning forge-app forge-portfolio; do
  rsync -a --delete-excluded "${EXCLUDES[@]}" "$SRC/$p/" "$HUB/projects/$p/"
  echo "  synced: projects/$p"
done

echo "=== 4. 改行コード正規化 ==="
sed -i 's/\r$//' "$HUB"/memory/*.md "$HUB"/repo-docs/*.md 2>/dev/null || true

echo "=== workspace sync done: $HUB ==="
