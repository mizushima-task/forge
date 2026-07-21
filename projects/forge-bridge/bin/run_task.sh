#!/usr/bin/env bash
# 実装→レビューの最小往復デモ: qwen が書き、Claude が判定する
# 使い方: bash bin/run_task.sh "タスク" [関連ファイル...]
set -euo pipefail
export PATH="$HOME/.local/share/mise/shims:$HOME/.local/bin:$PATH"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TASK="${1:?使い方: run_task.sh \"タスク\" [関連ファイル...]}"
shift || true

FILE_ARGS=()
for f in "$@"; do FILE_ARGS+=(--file "$f"); done

echo "== 1) qwen 実装 =="
IMPL="$(python3 "$ROOT/bin/ollama_ask.py" --task "$TASK" ${FILE_ARGS[@]+"${FILE_ARGS[@]}"} --label run_task)"
printf '%s\n' "$IMPL"
echo
echo "== 2) Claude ゲート =="
printf 'TASK: %s\n\n--- 成果物 ---\n%s\n' "$TASK" "$IMPL" | bash "$ROOT/bin/claude_review.sh" "run_task"
