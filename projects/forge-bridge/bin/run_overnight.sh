#!/usr/bin/env bash
# 夜間無人実行の入口（WSL版）
#
# Mac版にあった caffeinate はここでは不要。ホスト(Windows)のスリープ抑止は
# タスクスケジューラ登録（bin/register_overnight_task.ps1 の -WakeToRun）と
# Windows の電源設定で行う。詳細は SETUP.md「夜間自動実行」。
set -uo pipefail
export PATH="$HOME/.local/share/mise/shims:$HOME/.local/bin:$PATH"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TS="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$ROOT/logs"

echo "[overnight] start $TS"
python3 "$ROOT/bin/drive.py" 2>&1 | tee "$ROOT/logs/overnight-$TS.log"
echo "[overnight] end $(date +%Y%m%d-%H%M%S)"
