# forge-bridge（WSL2版）

ローカルの Ollama モデル（作業者）と Claude Code（監督）をつなぐ連携機構。
サービス非依存の素の配管であり、後から任意の開発タスクを載せて使う。

> 元は macOS で構築したものを、Windows 11 + WSL2 (Ubuntu) 環境に移植・再構築した。
> 環境構築の手順は **[SETUP.md](SETUP.md)** を参照。

## 役割分担

- **qwen2.5-coder:7b（ローカル・無料・RTX 3070 Ti で全量GPU動作）** … 細分化した1タスクを実装する作業者
- **Claude Code（`claude -p`）** … 区切り（チェックポイント）で成果を読み、合否と次アクションを返す監督

人間（あなた）の承認プロンプトは挟まない。ただし Claude のレビューゲートは残す、という設計。

## 構成

```
forge-bridge/
├── config/worker.env                 # モデル・コンテキスト長・温度などの既定値
├── bin/
│   ├── kick.sh                       # キックコマンド（入口）: 立ち上げ + 疎通確認
│   ├── ollama_ask.py                 # Ollama窓口（ブラックボックス）: タスク→実装
│   ├── claude_review.sh              # Claudeゲート: 差分→PASS/REVISE 判定
│   ├── run_task.sh                   # 上2つをつなぐ最小デモ（実装→レビュー）
│   ├── drive.py                      # 夜間ドライバ: tasks/消化→ゲート→コミット/退避
│   ├── run_overnight.sh              # 夜間無人実行の入口（WSL版）
│   └── register_overnight_task.ps1   # Windowsタスクスケジューラ登録（launchd相当）
├── logs/                             # 全やり取りの自動ログ（監査証跡）+ drive-*.md レポート
├── tasks/                            # タスク定義（*.task）。ドライバが1件ずつ処理する
├── work/                             # ドライバの作業場（WORK_REPO未設定時のscratch）
├── SYNC.md                           # あなた⇄Claude の同期ドキュメント
└── README.md
```

## 使い方

### 0. 立ち上げ（キックコマンド）

```bash
bash bin/kick.sh          # Ollama serve起動確認→モデル確認→claude確認
bash bin/kick.sh --smoke  # 上記 + 実装→レビューの一往復スモーク
```

冪等。Ollama が落ちていれば起動を試みる（通常は systemd で常駐済み）。まずこれで ready を確認する。

### 1. Ollama窓口だけ叩く

```bash
# タスクを直接
python3 bin/ollama_ask.py --task "FizzBuzz を Python で。関数1つだけ。"

# 関連ファイルを文脈に渡す
python3 bin/ollama_ask.py --task "この関数に docstring を足して" --file path/to/foo.py
```

標準出力にモデルの回答本文だけが出る（メタ情報とログパスは標準エラー）。
やり取りは `logs/<timestamp>-<label>.json` に丸ごと残る。

### 2. Claudeゲートに通す

```bash
git diff | bash bin/claude_review.sh "認証まわりの初期実装チェックポイント"
```

`VERDICT: PASS | REVISE` / `NOTES` / `NEXT` の形式で返る。読み取り専用で呼ぶ（ツール無し）。

### 3. 実装→レビューの一往復

```bash
bash bin/run_task.sh "設定を読む load_config() を書いて" config/worker.env
```

### 4. 夜間ドライバ（無人で backlog を消化）

`tasks/*.task` を1件ずつ qwen に実装させ、チェックポイントで Claudeゲートに通す。
PASS ならコミット、`MAX_RETRIES` 回の差し戻しでも詰まったら `[NEEDS-REVIEW]` として
退避コミットし次へ進む（＝翌朝あなたが見る対象）。人間の承認は挟まない。

タスクファイルの形式:

```
TARGET: util/slugify.py        ← work リポジトリからの相対パス
---
Write a Python function slugify(s) that ...   ← qwen への指示
```

実行:

```bash
python3 bin/drive.py            # 手動で1回走らせる
bash bin/run_overnight.sh       # 夜間実行の入口（ログ複製付き）
```

作業は `WORK_REPO`（未設定なら `work/scratch` の使い捨てリポジトリ）で行い、
**push は一切しない**。結果は `git -C <work> log --oneline` と `logs/drive-*.md` で確認。
消化済みタスクは `.done` / `.needs-review` にリネームされ、再走行では処理されない。

### 5. 毎晩の自動起動（Mac版 launchd 相当）

Windows タスクスケジューラに登録する。**Windows側の** PowerShell で:

```powershell
cd \\wsl$\Ubuntu\home\t4sk\projects\forge-bridge\bin
powershell -ExecutionPolicy Bypass -File register_overnight_task.ps1 -Time 02:00
```

`-WakeToRun` 付きなのでスリープからも復帰して実行する（詳細は SETUP.md「夜間自動実行」）。
解除は `-Unregister`。

## 設定

`config/worker.env` を編集する（環境変数が優先）。

| キー | 既定 | 意味 |
|------|------|------|
| `OLLAMA_MODEL` | `qwen2.5-coder:7b` | 使用モデル |
| `OLLAMA_HOST` | `http://localhost:11434` | Ollama API |
| `NUM_CTX` | `16384` | コンテキスト長。**16384 でも全量GPUに載ることを実測確認**（下記参照） |
| `TEMPERATURE` | `0.1` | 低温度で決定的に |
| `NUM_PREDICT` | `4096` | 1回の最大生成トークン |
| `WORK_REPO` | `$HOME/projects/forge-app` | ドライバの対象 git リポジトリ。空なら `work/scratch` |
| `MAX_RETRIES` | `2` | 1タスクのゲート差し戻し上限。超えたら退避 |
| `MAX_TASKS` | `50` | 1走行で処理する最大タスク数 |
| `MAX_MINUTES` | `480` | 1走行の最大経過時間（分） |

> **NUM_CTX の根拠（2026-07-19 実測で更新）**: このマシンは RTX 3070 Ti (VRAM 8GB)。
> qwen2.5-coder:7b を各コンテキスト長で走らせ `ollama ps` を確認した結果：
>
> | num_ctx | SIZE | PROCESSOR |
> |---------|------|-----------|
> | 8192 | 5.0 GB | 100% GPU |
> | **16384** | **5.5 GB** | **100% GPU** |
>
> 8k→16k の増分は KVキャッシュ +0.5GB のみで、**16384 でも全量GPUに載る**。当初懸念した
> 「16k で CPU 混在・激遅化」は起きなかった（移植時に慎重を期して 8192 に落としていたが 16384 に復帰）。
> ただしデスクトップ側 VRAM は変動する（測定時に空きが一時 534MB まで減る場面あり）ので、
> 重いブラウザ/ゲームを同時に動かす時のみ溢れ得る。変えたら `ollama ps` の PROCESSOR 列が
> **100% GPU** のままか必ず確認すること。

## 設計上の注意（`claude -p` を入れ子で呼ぶとき）

Mac版構築時に踏んだ実測の落とし穴。WSL でも同じ挙動のため対策を踏襲している。
`claude_review.sh` がこの形になっている理由：

- **`claude -p` は stdin を読んで追加入力として扱う。** レビュー対象を引数プロンプトで
  渡していても、呼び出し元の stdin（ヒアドキュメント等）が claude に流れ込み、
  「レビュー対象に混入している」と誤認される。→ 子プロセスには **`stdin=/dev/null`** を渡す。
- **入れ子の `claude -p` は親セッションのコンテキストを引き継ぎうる。** Bashツール環境の
  `CLAUDE_CODE_SESSION_ID` 等が子に伝わると、現在の会話を参照してしまう。
  → `CLAUDE*` で始まる環境変数を動的に列挙して全部除去してから起動する（認証はenv非依存なので影響なし）。
- **ツールとcwdも封じる。** `--tools ""` で全ツール無効化、空の一時ディレクトリを cwd に
  して、探索されても何も読めない状態にする。
- 補足: `--tools ""`（全ツール無効）は Mac版 CLI 2.1.187 で実在を確認。WSL版 CLI 2.1.214 でも
  スモークで動作確認済みか SYNC.md の検証記録を参照。

## WSL固有の注意（このマシンの実測）

- **`ollama run` は TTY なしのパイプ経由で呼ぶとハングする。** スクリプトからは必ず
  API（`/api/chat`, `/api/generate`）を叩くこと。`ollama_ask.py` がAPI直叩きなのはこのため。
- **`nohup ... &` で起動したプロセスは wsl.exe セッション終了時に死ぬことがある。**
  常駐させたいものは systemd サービス（ollama は導入済み）か、呼び出し元プロセスを生かし続けること。
- **Windows側で編集したスクリプトは CRLF 改行になりがち。** 実行エラーが出たら
  `sed -i 's/\r$//' <file>` で除去する。
- Linux には `timeout` コマンドがあるが、Mac 互換の経緯でタイムアウトは Python 側で実装している。

## まだ無いもの

- **task 23: マルチターン＝真のセッション化**（session_id・過去ターン送信・セッション一覧UI・num_ctx16384）。
  既存多ファイル改修。次の主目標。詳細は SYNC.md。
- **夜間ゲート Phase2: 週次50%ガード**（`usage.jsonl` の実消費を1〜2週ためて予算化 → 50%超でスキップ）。実データ待ち。
- bridge リポジトリ自体の git init/commit は未実施。

> **完了済み（2026-07-19）**: スケジューラ登録（今夜02:00〜稼働）／Playground MVP＋コックピット（tasks/dashboard/chat）
> ＋チャットUX（テーマ・Markdown・レイアウト・履歴削除）＋タスク本線(22)＋自己説明systemプロンプト＋夜間ゲートPhase1。

## 検証済み

- **2026-07-17（Mac版）**: Ollama窓口 / Claudeゲート（hermetic）/ 実装→レビュー往復 / 夜間ドライバを実機確認。
  ドライバは scratch で 3/3 タスクを実装→PASS→コミットまで自動実行。
  「作業単位を細かく切る」効果を確認: qwen はモニタ本体では詰まった macOS の `vm_stat` パースを、関数単位に絞ると一発で通した。
- **2026-07-18（WSL版）**: 本READMEの構成で再構築。検証状況は SYNC.md の実行ログを参照。
- **2026-07-19**: 夜間ゲートPhase1（時間窓02–09＋gate燃費記録＋燃費カード）実装・実証。NUM_CTX 16384 の全量GPU動作を実測。
  task22 で分担実装ループ（qwen骨格→Claudeゲート→修正）を実運用。チャットにプロジェクト自己説明のsystemプロンプト注入。詳細は SYNC.md。
