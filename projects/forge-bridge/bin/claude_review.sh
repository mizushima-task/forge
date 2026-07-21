#!/usr/bin/env bash
# Claudeゲート: stdin のレビュー対象を claude -p に渡し、VERDICT: PASS|REVISE を返す。
# --output-format json で usage を取得し logs/usage.jsonl に追記する（燃費計測）。
#
# 使い方: git diff | bash bin/claude_review.sh "チェックポイント名"
#
# hermetic 呼び出し（実測の落とし穴対策。詳細は README「設計上の注意」）:
#   - claude の stdin は /dev/null（呼び出し元の stdin 混入を防ぐ）
#   - CLAUDE* 環境変数を除去（親セッションの引き継ぎを防ぐ）
#   - --tools "" で全ツール無効・空の一時ディレクトリを cwd に
set -uo pipefail
export PATH="$HOME/.local/share/mise/shims:$HOME/.local/bin:$PATH"

LABEL="${1:-checkpoint}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOGDIR="$ROOT/logs"
mkdir -p "$LOGDIR"
TS="$(date +%Y%m%d-%H%M%S)"
SAFE_LABEL="$(printf '%s' "$LABEL" | tr -cs 'A-Za-z0-9._-' '-' | cut -c1-40)"

REVIEW_TARGET="$(cat)"
if [[ -z "$REVIEW_TARGET" ]]; then
  echo "VERDICT: REVISE"
  echo "NOTES: レビュー対象（stdin）が空。"
  echo "NEXT: 差分または成果物を stdin から渡して再実行する。"
  exit 0
fi

PROMPT="あなたは開発の監督です。チェックポイント「${LABEL}」の成果物をレビューし、必ず次の3行構成・日本語で答えてください:
VERDICT: PASS または REVISE （どちらか一語）
NOTES: 所見を簡潔に
NEXT: 次にやるべきこと

判定基準: タスクの意図を満たし、明白なバグ・構文エラー・仕様逸脱がなければ PASS。スタイルの好みで REVISE にしない。

--- レビュー対象 ---
${REVIEW_TARGET}"

# CLAUDE* 環境変数を動的に列挙して除去（認証情報は env に無いので影響しない）
UNSET_ARGS=()
while IFS= read -r var; do
  UNSET_ARGS+=("-u" "$var")
done < <(env | grep -oE '^CLAUDE[A-Za-z0-9_]*' | sort -u)

TMPD="$(mktemp -d)"
trap 'rm -rf "$TMPD"' EXIT

# --output-format json で応答全体（result + usage + cost）を取得
RAW="$(cd "$TMPD" && env ${UNSET_ARGS[@]+"${UNSET_ARGS[@]}"} \
  claude -p "$PROMPT" --tools "" --output-format json </dev/null 2>"$LOGDIR/$TS-review-$SAFE_LABEL.err")" || {
  echo "VERDICT: REVISE"
  echo "NOTES: claude ゲートの呼び出しに失敗（未認証か CLI 異常。logs/$TS-review-$SAFE_LABEL.err 参照）。"
  echo "NEXT: WSL 内で claude を起動して /login を済ませてから再実行する。"
  exit 0
}

# 燃費記録: usage/cost を logs/usage.jsonl に1行追記。jq失敗でも走行は止めない。
printf '%s' "$RAW" | jq -c \
  --arg ts "$TS" --arg label "$SAFE_LABEL" \
  '{ts:$ts, label:$label, cost_usd:(.total_cost_usd // 0), input:(.usage.input_tokens // 0), output:(.usage.output_tokens // 0), cache_read:(.usage.cache_read_input_tokens // 0), cache_creation:(.usage.cache_creation_input_tokens // 0)}' \
  >> "$LOGDIR/usage.jsonl" 2>/dev/null || true

# 本文（.result）を取り出して従来どおり出力＋txt保存（drive.py はここから VERDICT を拾う）
OUT="$(printf '%s' "$RAW" | jq -r '.result // empty' 2>/dev/null)"
if [[ -z "$OUT" ]]; then
  OUT="$RAW"   # 異常時は生を出して VERDICT 検出を最後まで試みる
fi
printf '%s\n' "$OUT" | tee "$LOGDIR/$TS-review-$SAFE_LABEL.txt"
