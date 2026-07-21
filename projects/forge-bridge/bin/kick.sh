#!/usr/bin/env bash
# キックコマンド（入口）: 立ち上げ + 疎通確認。冪等。
# 使い方: bash bin/kick.sh [--smoke]
set -uo pipefail
export PATH="$HOME/.local/share/mise/shims:$HOME/.local/bin:$PATH"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
set -a
[[ -f "$ROOT/config/worker.env" ]] && . "$ROOT/config/worker.env"
set +a
OLLAMA_MODEL="${OLLAMA_MODEL:-qwen2.5-coder:7b}"
OLLAMA_HOST="${OLLAMA_HOST:-http://localhost:11434}"

FAIL=0
ok() { echo "✓ $*"; }
ng() { echo "✗ $*"; FAIL=1; }

echo "== kick: 環境確認 =="
command -v ollama >/dev/null 2>&1 && ok "ollama バイナリ" || ng "ollama バイナリ"

if ! curl -fsS "$OLLAMA_HOST/api/version" >/dev/null 2>&1; then
  echo "… ollama API が応答しない → 起動を試みる"
  systemctl start ollama >/dev/null 2>&1 || sudo -n systemctl start ollama >/dev/null 2>&1 \
    || { nohup ollama serve >/dev/null 2>&1 & }
  for _ in $(seq 1 10); do
    curl -fsS "$OLLAMA_HOST/api/version" >/dev/null 2>&1 && break
    sleep 1
  done
fi
curl -fsS "$OLLAMA_HOST/api/version" >/dev/null 2>&1 && ok "ollama API ($OLLAMA_HOST)" || ng "ollama API"

ollama list 2>/dev/null | grep -q "^${OLLAMA_MODEL}" \
  && ok "モデル $OLLAMA_MODEL" || ng "モデル $OLLAMA_MODEL → ollama pull $OLLAMA_MODEL"

command -v claude >/dev/null 2>&1 \
  && ok "claude CLI ($(claude --version 2>/dev/null | head -1))" || ng "claude CLI"
command -v python3 >/dev/null 2>&1 && ok "python3" || ng "python3"
command -v bun >/dev/null 2>&1 && ok "bun ($(bun --version 2>/dev/null))" || ng "bun（TSアプリ開発時のみ必要）"

if [[ $FAIL -ne 0 ]]; then
  echo "== 未整備の項目があります =="
  exit 1
fi
echo "== ready =="

if [[ "${1:-}" == "--smoke" ]]; then
  echo
  echo "== smoke: 実装→レビューの一往復 =="
  bash "$ROOT/bin/run_task.sh" \
    "Write a single Python function fizzbuzz(n: int) -> str that returns 'FizzBuzz' for multiples of 15, 'Fizz' for multiples of 3, 'Buzz' for multiples of 5, otherwise str(n). Output only the code."
fi
