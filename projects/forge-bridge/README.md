# forge-bridge（WSL2版）

ローカルの Ollama モデル（**作業者**）と Claude Code（**監督**）をつなぐ連携基盤。
サービスに依存しない素の配管であり、任意の開発タスクを載せて使う。

> 元は macOS で構築したものを、Windows 11 + WSL2 (Ubuntu) 環境に移植・再構築した。

## ドキュメントの読み方

| 知りたいこと | 読む文書 |
|--------------|----------|
| 何ができるか・どう使うか | この README |
| 同じ環境をゼロから作る手順 | [SETUP.md](SETUP.md) |
| なぜこの設計か・今後どこへ向かうか | [ARCHITECTURE.md](ARCHITECTURE.md) |
| いまの現在地・決定の記録・走行履歴 | [SYNC.md](SYNC.md)（正典） |

## 役割分担

- **qwen2.5-coder:7b**（ローカル・無料・RTX 3070 Ti で全量GPU動作）
  … 細分化した1タスクを実装する作業者
- **Claude Code**（`claude -p`）
  … 区切り（チェックポイント）で成果を読み、合否と次アクションを返す監督

人間の承認プロンプトは挟まない。ただし Claude のレビューゲートは残す、という設計。
運用ルールは実データで更新している（新規1ファイル=qwen／既存改修・設計・レビュー=Claude／
差戻しdriveは1巡まで。詳細は SYNC.md の決定事項ログ）。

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
├── SYNC.md                           # あなた⇄Claude の同期ドキュメント（正典）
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
退避コミットし、次へ進む（＝翌朝あなたが見る対象）。人間の承認は挟まない。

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

# 時間窓（02:00–09:00）の外で手動走行したいとき（環境変数が worker.env に優先）
NIGHT_START=0 NIGHT_END=24 python3 bin/drive.py
```

作業は `WORK_REPO`（未設定なら `work/scratch` の使い捨てリポジトリ）で行い、
**push は一切しない**。結果は `git -C <work> log --oneline` と `logs/drive-*.md` で確認。
消化済みタスクは `.done` / `.needs-review` にリネームされ、再走行では処理されない。

**タスクの書き方のコツ（実データで実証済み）**: qwen の弱点は言語を問わず
「仕様に明記された具体値の脱落」（TS型キャスト・import整合・Tailwind の grid 指定・DOM配置）。
仕様に具体値を明記するほど一発PASS率が上がる。差戻すときはゲートの NEXT を
タスク文言の「厳守要件」セクションに昇格して再投入する（2/3が一発PASSした実績）。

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
| `WORK_REPO` | `$HOME/projects/forge-portfolio` | ドライバの対象 git リポジトリ。空なら `work/scratch` |
| `MAX_RETRIES` | `2` | 1タスクのゲート差し戻し上限。超えたら退避 |
| `MAX_TASKS` | `50` | 1走行で処理する最大タスク数 |
| `MAX_MINUTES` | `480` | 1走行の最大経過時間（分） |
| `NIGHT_START` / `NIGHT_END` | `2` / `9` | 稼働時間窓（24h表記）。`0` / `24` で常時 |

> **NUM_CTX の根拠（2026-07-19 実測）**: このマシンは RTX 3070 Ti (VRAM 8GB)。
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
  スモークで動作確認済みかは SYNC.md の検証記録を参照。

## ゲートの限界（実害から学んだこと）

ゲートは**コードしか読めない**。HTML の「表示が崩れていないこと」のような描画要件は
コードレビューでは担保できず、実際に統合LPで中央寄せ崩れを見逃した（2026-07-23、
SYNC.md チェックポイント記録参照）。HTML系の成果物は playwright のスクリーンショットで
実写確認する:

```bash
npx playwright screenshot --viewport-size=1280,2400 --full-page <URL> out.png
npx playwright screenshot --viewport-size=375,1800  --full-page <URL> mobile.png
```

## WSL固有の注意（このマシンの実測）

- **`ollama run` は TTY なしのパイプ経由で呼ぶとハングする。** スクリプトからは必ず
  API（`/api/chat`, `/api/generate`）を叩くこと。`ollama_ask.py` がAPI直叩きなのはこのため。
- **`nohup ... &` で起動したプロセスは wsl.exe セッション終了時に死ぬことがある。**
  常駐させたいものは systemd サービス（ollama は導入済み）か、呼び出し元プロセスを生かし続けること。
- **Windows側で編集したスクリプトは CRLF 改行になりがち。** 実行エラーが出たら
  `sed -i 's/\r$//' <file>` で除去する。
- **WSL内のサーバに Windows ブラウザからアクセスするなら `--bind 0.0.0.0` で立てる。**
  127.0.0.1 バインドは localhost 転送が効かない構成がある。
- Linux には `timeout` コマンドがあるが、Mac 互換の経緯でタイムアウトは Python 側で実装している。

## 現在地と次の課題

現在地の詳細（フェーズ・燃費・走行履歴）は **SYNC.md** を正とする。要約すると:

- **完了**: フェーズ1 = Ollama Playground（チャット/コックピット/セッション化）、
  フェーズ2 = forge-portfolio 商用第1弾（実職歴データ入りLP、9ブロック＋統合 index.html）
- **次の課題**: 夜間ゲート Phase2（週次50%ガード、`usage.jsonl` の実データ蓄積中）／
  HTML系タスクのスクショ付きレビュー（Phase3候補）／ブロックキット第2弾／
  学習ロードマップ段階2以降（ARCHITECTURE.md 参照）

## 検証済み

- **2026-07-17（Mac版）**: Ollama窓口 / Claudeゲート（hermetic）/ 実装→レビュー往復 / 夜間ドライバを実機確認。
  ドライバは scratch で 3/3 タスクを実装→PASS→コミットまで自動実行。
  「作業単位を細かく切る」効果を確認: qwen はモニタ本体では詰まった macOS の `vm_stat` パースを、関数単位に絞ると一発で通した。
- **2026-07-18（WSL版）**: 本READMEの構成で再構築。検証状況は SYNC.md の実行ログを参照。
- **2026-07-19**: 夜間ゲートPhase1（時間窓02–09＋gate燃費記録＋燃費カード）実装・実証。NUM_CTX 16384 の全量GPU動作を実測。
  task22 で分担実装ループ（qwen骨格→Claudeゲート→修正）を実運用。チャットにプロジェクト自己説明のsystemプロンプト注入。
- **2026-07-22〜23**: forge-portfolio で HTML/Tailwind カテゴリの適性データ取得。差戻し戦略
  （厳守要件昇格）の有効性と限界（2巡目退行）を実証。playwright スクショ検証を導入。詳細は SYNC.md。
