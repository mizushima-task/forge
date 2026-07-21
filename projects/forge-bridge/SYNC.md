# SYNC — あなた⇄Claude の同期ドキュメント

> これ1枚を見れば現状が分かる、という唯一の真実。夜間ドライバはここを更新する。

## サービス概要

**Ollama Playground** — ブラウザからローカルの Ollama モデルに話しかける小さな web アプリ。
モデル選択・プロンプト送信・応答表示・会話履歴の保存ができる。外部APIキー不要、全部ローカル完結。

## スタック（TypeScript 完結 / npm依存ゼロ）

- **ランタイム: Bun 1.3.14**（`.ts` をビルド不要で直接実行）
- **サーバ: `Bun.serve`**（組込み）— ポート 3000
- **DB: `bun:sqlite`**（組込み）— 会話履歴を `data.sqlite` に保存
- **フロント: 素の TS + HTML/CSS**（Bun が client.ts を自動バンドル）
- **対象リポジトリ（WORK_REPO）: `~/projects/forge-app`**
- 起動: `bun run src/server.ts` → http://localhost:3000

Ollama API は `http://localhost:11434`（`/api/tags` でモデル一覧、`/api/chat` で対話）。

## タスク backlog

作業単位は細かく切る。状態: `todo` → `doing` → `review` → `done` / `blocked`
ドライバが上から順に処理し、各タスクは1ファイルを生成する。
（`tasks/01〜06` に配置済み。消化されると `.done` / `.needs-review` にリネームされる）

| # | タスク | 生成物 | 状態 | 備考 |
|---|--------|--------|------|------|
| 1 | Bunプロジェクト雛形（manifest, 依存なし, type:module, devスクリプト） | `package.json` | done | drive一発PASS |
| 2 | 履歴DB。bun:sqlite で history テーブル + addHistory/listHistory | `src/db.ts` | done | 退避→人間修正（LIMITバインド） |
| 3 | Ollamaクライアント。listModels(/api/tags)・chat(/api/chat, stream:false) | `src/ollama.ts` | done | drive一発PASS |
| 4 | フロント処理。モデル一覧→ドロップダウン, 送信→応答描画, 履歴表示 | `src/client.ts` | done | 退避→人間修正（nullキャスト2箇所） |
| 5 | 画面。model選択・ログ・プロンプト・送信・履歴。最小CSS | `public/index.html` | done | drive一発PASS |
| 6 | サーバ。Bun.serve で画面配信 + /api/models /api/chat /api/history | `src/server.ts` | done | drive一発PASS |
| 7 | （後回し）応答のストリーミング表示（SSE + ollama stream） | `src/server.ts`他 | todo | MVP後 |
| 8 | 見た目の調整 | `public/index.html` | done | 継続対応（ダーク時プルダウン視認性 fix 含む） |
| 20 | bridge読み取り層（tasks/runs/gate/usage） | `src/bridge.ts` | done | drive |
| 24 | コックピットUIシェル（3ビュー） | `public/index.html` | done | drive→Claude修正 |
| 25 | ダッシュボードビュー描画 | `src/dashboard.ts` | done | drive→Claude修正（el誤用） |
| 22 | タスクビュー本線（一覧選択→7bに投げる） | `src/tasks-view.ts` | done | qwen骨格→Claude修正・配線（07-19） |
| 30 | ライト/ダークトグル（localStorage永続） | index.html+client.ts | done | Claude手実装（既存改修） |
| 31 | Markdown描画（依存ゼロ・XSS安全） | `src/markdown.ts`他 | done | Claude手実装 |
| 32 | 会話を広く・履歴を左ペイン分離 | index.html | done | Claude手実装 |
| 33 | 履歴削除（1往復単位・DELETE API） | db/server/client | done | Claude手実装。真のスレッド削除は#23で |
| ★ | チャットにプロジェクト文脈のsystemプロンプト（自己説明可） | `src/project-context.ts`他 | done | live状態+SYNC.md注入。num_ctx=8192（07-19） |
| 23 | マルチターン＝真のセッション化（session_id・過去ターン送信・セッション一覧UI・num_ctx16384） | db/server/client/ollama | done | Claude手実装（2026-07-20）。多ターン文脈保持を実測（前ターンの名前を記憶✓）。既存履歴は legacy-N で「1行=1セッション」移行 |

**MVP = #1〜#6 → 2026-07-18 達成。** さらに **2026-07-19 に コックピット(20/24/25)・タスク本線(22)・チャットUX(30〜33)・自己説明systemプロンプト・夜間ゲートPhase1 まで完了。**
起動: `cd ~/projects/forge-app && bun run src/server.ts` → http://localhost:3000

### 夜間ゲート（drive の稼働制御）
- **Phase1 完了（2026-07-19）**: ①時間窓ガード 02:00–09:00（`drive.py` の `in_window`＋`worker.env` NIGHT_START/END、窓外は停止を実証）②gate 燃費記録（`claude_review.sh --output-format json`→`logs/usage.jsonl`）③燃費カード（`/api/usage`→dashboard）。
- **Phase2 todo**: 週次50%ガード。公式に週次制限%は非対話取得不可 → `usage.jsonl` の実消費を1〜2週ためて予算をトークン累積で数値化し、その50%以上で `run_overnight.sh` がスキップ。**実データ待ち（今夜の走行から蓄積開始）**。

## チェックポイント記録（Claudeの合否）

| 日時 | 対象 | VERDICT | NEXT |
|------|------|---------|------|
| 2026-07-18 23:07 | drive初回走行 #01/#03/#05/#06 | PASS | — |
| 2026-07-18 23:07 | drive初回走行 #02 db.ts | REVISE×3→退避 | bun:sqliteのLIMITバインドを.all(limit)へ → 人間修正済み |
| 2026-07-18 23:07 | drive初回走行 #04 client.ts | REVISE×3→退避 | nullキャスト2箇所+スクロール位置 → 人間修正済み |
| 2026-07-18 23:15 | MVP疎通（API3本+UI） | PASS（実測） | #7 ストリーミング表示へ |
| 2026-07-19 10:23 | task22 tasks-view（手動・qwen実装→Claudeゲート） | REVISE×2→Claude修正 | qwenが骨格を生成(17s)。TS型キャスト(as HTMLSelectElement/Option)を2ラウンドとも欠落→Claudeが補完・配線・CSS。既存改修の弱点パターン再現 |
| 2026-07-20 | task23 セッション化（Claude手実装）＋forge リネーム後の初夜間走行 | PASS（実測） | 多ターン文脈保持✓（名前記憶）。夜間 forge-overnight は02:00に新パスで正常起動・tasks0で空振り（燃費消費なし） |

## 決定事項ログ

- 2026-07-17 サービスは「Ollama Playground」（ローカルLLMに話しかける小webアプリ）に決定。
- 2026-07-17 スタックは **Bun + TypeScript 完結・npm依存ゼロ**（Flask/Python案は破棄）。DBは bun:sqlite、サーバは Bun.serve。
- 2026-07-17 MVPは #1〜#6。ストリーミング・装飾は後回し。
- 2026-07-18 **開発基盤を Mac から Windows 11 + WSL2 (Ubuntu) へ移植・再構築**。実体スクリプトは
  ドキュメントを仕様として書き直し。作業者は qwen2.5-coder:7b（RTX 3070 Ti・全量GPU）、
  NUM_CTX は VRAM 8GB に合わせ 8192 に変更（元16384）。WORK_REPO は `~/projects/forge-app`。
- 2026-07-18 夜間起動は launchd → **Windowsタスクスケジューラ**（`bin/register_overnight_task.ps1`）。**2026-07-19 ユーザーが登録済み → 今夜02:00から稼働**。
- 2026-07-19 **NUM_CTX を 16384 に戻す（実測で安全確認）**。qwen2.5-coder:7b を 16384 で走らせ `ollama ps`＝**100% GPU / SIZE 5.5GB**（8192=5.0GB、差はKVキャッシュ+0.5GBのみ）。2026-07-18 の「16k はCPU混在で激遅化」懸念は実測で覆った（README 更新済み）。※デスクトップ側VRAMが変動するので重い同時利用時のみ注意。
- 2026-07-19 **チャットにプロジェクト文脈の system プロンプトを注入**（`src/project-context.ts`）。概要＋live状態（タスク/走行/燃費を bridge から自動取得）＋SYNC.md を毎回添付。qwen が自プロジェクトを正確に説明できることを実測確認。
- 2026-07-19 **分担ルールの実運用**: 新規1ファイル=qwen、既存多ファイル改修/設計/レビュー=Claude。task22 で qwen が骨格生成→TS型キャスト欠落を Claude が補完（適性フロンティアの弱点=TS型・import整合が再確認）。

## 実行ログ

- 20260717-185154 drive(test): done=3, needs-review=0 → logs/drive-20260717-185154.md（Mac環境）
- 20260718-221314 drive: done=0, needs-review=6 → logs/drive-20260718-221314.md（Mac環境・最終走行）
- 20260718-230727 drive: done=4, needs-review=2 → logs/drive-20260718-230727.md
- 20260719-004627 drive: done=2, needs-review=0 → logs/drive-20260719-004627.md
- 20260719-015154 drive: done=0, needs-review=1 → logs/drive-20260719-015154.md
- 20260719-022330 drive: done=0, needs-review=2 → logs/drive-20260719-022330.md
- 20260720-020002 drive: done=0, needs-review=0 → logs/drive-20260720-020002.md
- 20260721-020002 drive: done=0, needs-review=0 → logs/drive-20260721-020002.md
