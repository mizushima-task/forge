# SETUP — Claude + Ollama 開発環境ベースの構築手順（Windows 11 + WSL2 版）

このリポジトリ（`forge-bridge`）は、ローカルLLM（Ollama）を**作業者**、
Claude Code を**監督**にして開発を回す基盤。Windows + NVIDIA GPU のマシンで
同じ環境を立てるための手順書（macOS版から移植。2026-07-18 実機構築の実測反映）。

## 前提

- Windows 11 + NVIDIA GPU（実機: RTX 3070 Ti / VRAM 8GB / RAM 32GB）
- WSL2 + Ubuntu（GPUパススルー成立が大前提）
- VRAM 目安: `qwen2.5-coder:7b` (Q4, 4.7GB) は 8GB で全量GPU動作。それ未満は 3b 系に落とす。

## 鉄則（WSL2 × NVIDIA）

> **NVIDIA ドライバは Windows 側にだけ入れる。WSL2 の中に Linux ドライバを絶対に入れない。**
> WSL2 内に入れてよいのは CUDA Toolkit（必要な場合のみ）だけ。
> `apt upgrade` 前は `apt-get -s upgrade | grep -iE 'nvidia|cuda'` で混入チェックの習慣を。

## 必要なもの（チェックリスト）

| 要素 | 用途 | 導入コマンド例（WSL内） |
|------|------|------------------------|
| WSL2 + Ubuntu | 実行基盤 | `wsl --install`（下記の罠参照） |
| **Ollama** | ローカルLLMランタイム | `curl -fsSL https://ollama.com/install.sh \| sh`（要 `zstd`） |
| モデル | 作業者本体 | `ollama pull qwen2.5-coder:7b` |
| **Claude Code CLI** | 監督ゲート（`claude -p`） | `npm install -g @anthropic-ai/claude-code` → `claude` で `/login` |
| mise | ランタイム管理 | `curl -fsSL https://mise.run \| sh` |
| Bun | TSアプリ開発する場合のみ | `mise use -g bun@latest` |
| Python 3 | ドライバ/窓口スクリプト | Ubuntu標準 or `mise use -g python@3.13` |

## 手順

1. **WSL2 + Ubuntu**: 管理者 PowerShell で `wsl --install`。
   - **罠（実測）**: `wsl --install` が「wsl --install を実行してください」と循環して失敗する
     環境がある（Store経由のインストール不調）。その場合は
     [github.com/microsoft/WSL/releases](https://github.com/microsoft/WSL/releases) の
     `wsl.<ver>.x64.msi` を直接インストール +
     `dism /online /enable-feature /featurename:VirtualMachinePlatform /all /norestart` → 再起動。
   - `.wslconfig`（`C:\Users\<you>\.wslconfig`）でメモリ割当を調整（実機: memory=20GB, processors=8）。
2. **GPUパススルー確認**: WSL内で `nvidia-smi`。Windows側ドライバのバージョンが表示されれば成立。
   出なければ Windows側ドライバ更新 → `wsl --update` → `wsl --shutdown` → 再確認。
3. **Ollama**: WSL内でインストール（`zstd` が先に必要: `sudo apt install zstd`）。
   systemd サービスとして常駐する（Ubuntu の WSL は systemd 有効が既定）。
   ```bash
   ollama pull qwen2.5-coder:7b
   curl -s http://localhost:11434/api/version   # 稼働確認
   ollama ps                                     # 推論後に 100% GPU を確認
   ```
4. **Claude Code**: `npm install -g @anthropic-ai/claude-code`（mise の Node 経由）。
   その後、対話で一度ログインする（`claude` を起動し `/login`）。
   headless のゲート（`claude -p`）は同じ認証を使う。**認証はマシンごとに必要**（持ち運べない）。
5. **Bun**（アプリ開発する場合）: `mise use -g bun@latest` → `bun --version` を確認。
6. **リポジトリ配置**: この一式を新マシンへ（`git clone` またはコピー）。
   持ち込むのは `bin/ config/ tasks/ *.md`。`logs/ work/` は実行時に生成されるので不要。
7. **設定調整**: `config/worker.env` をマシンに合わせる。
   - `OLLAMA_MODEL` … 積んだモデル名に合わせる
   - `NUM_CTX` … まず 16384 で `ollama ps` の **100% GPU** を確認（実測: 8GB の RTX 3070 Ti
     でも 7b/16k が全量GPUに載る。KVキャッシュ増分は+0.5GBのみ）。溢れる場合のみ 8192 に落とす
   - `WORK_REPO` … 作る対象リポジトリのパス（空なら `work/scratch` に使い捨て）
8. **疎通確認**:
   ```bash
   bash bin/kick.sh --smoke
   ```
   全項目 ✓＋「実装→レビュー往復が PASS」まで出れば構築成功。

## 夜間自動実行（Mac版 launchd 相当）

Windows タスクスケジューラで毎晩 WSL 内の `run_overnight.sh` を起動する。
**Windows側の** PowerShell で:

```powershell
powershell -ExecutionPolicy Bypass -File bin\register_overnight_task.ps1 -Time 02:00
```

- `-WakeToRun` 付き: スリープからも復帰して実行（**電源に接続されていること**。
  電源オプションで「スリープ解除タイマーを許可」が有効か確認: `powercfg /waketimers` で検証可）
- 完全シャットダウンからは起動しない。夜間実行日はスリープ運用にする。
- Mac版の `caffeinate` は不要（タスク実行中はスリープに入らない）。
- 解除: `-Unregister`

## マシン差で効くところ

- **VRAM**: `NUM_CTX` とモデルサイズが最重要。実測では 8GB でも 7b/16k が全量GPU（デスクトップ
  常駐分を差し引いた実効 ~6.5GB で動作）。12GB+ なら 14b も視野。
  溢れると CPU 混在になり激遅化する（`ollama ps` の PROCESSOR 列で検出）。
- **CPU/GPU**: 生成速度。CUDA (RTX 3070 Ti) で 7b Q4 は実用速度。
- **認証**: `claude` はマシンごとに `/login` が要る。

## ハマりどころ（実測・重要）

- **`claude -p` は stdin を追加入力として読む**。スクリプト/入れ子から呼ぶと呼び出し元の
  stdin が混入する → 子プロセスに `stdin=/dev/null`。さらに `CLAUDE*` 環境変数を除去しないと
  親セッションを引き継ぐ。`--tools ""` でツール無効化。
  （実装は `bin/claude_review.sh`。詳細は README の「設計上の注意」）
- **`ollama run` は TTY なしだとハングする**（WSL実測）。スクリプトからは必ず API を叩く。
- **`nohup ... &` は wsl.exe セッション終了で死ぬことがある**（WSL実測）。常駐は systemd で。
- **CRLF**: Windows側で編集したスクリプトは `sed -i 's/\r$//' <file>` で改行を直す。
- **`wsl --install` の循環エラー**: 上記手順1の罠参照（GitHub MSI で回避）。

## 構成物の持ち運び対象

- **持ち込む**: `bin/`, `config/worker.env`, `tasks/`, `README.md`, `SETUP.md`, `SYNC.md`
- **生成される（持ち込み不要）**: `logs/`, `work/`, 各アプリの `data.sqlite` など

## 最短まとめ

WSL2+GPUパススルー → Ollama＋モデル → Claude Code＋login →（mise/Bun）→ リポジトリ配置 →
`worker.env` 調整 → `bash bin/kick.sh --smoke`。これだけ。
