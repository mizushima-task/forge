# SYNC — あなた⇄Claude の同期ドキュメント

> **この1枚を見れば現状が分かる、という唯一の真実（正典）。**
> 人間と Claude が現在地・決定・検証結果をここに記録し、夜間ドライバ（drive.py）は
> 走行のたびに末尾の「実行ログ」へ1行追記する。**「実行ログ」は必ず最終セクションに保つこと。**

## 現在地（2026-07-23）

- **フェーズ2「商用第1弾」完了**: WORK_REPO = `~/projects/forge-portfolio`。
  実職務経歴データ入りポートフォリオLP（9ブロック＋統合 index.html）が完成。
- **フェーズ1「Ollama Playground」完了・保守モード**: `~/projects/forge-app`。
  チャット・コックピット・セッション化まで実装済み（下記フェーズ1参照）。
- **夜間走行は稼働中**: Windows タスクスケジューラが毎晩 02:00 に起動。pending タスクが
  無ければ空振り（燃費消費なし）。
- **燃費**: gate 累計36回・約$2.9（1回あたり7〜8¢）。
- **次の候補**: 夜間ゲートPhase2（週次50%ガード・実データ蓄積中）／HTML系タスクの
  スクショ付きレビュー（Phase3候補）／ブロックキット第2弾／段階2（上申トリアージ）・track-J。

## フェーズ1: Ollama Playground（2026-07-17〜20・完了）

**サービス**: ブラウザからローカルの Ollama モデルに話しかける小さな web アプリ。
モデル選択・プロンプト送信・応答表示・会話履歴の保存。外部APIキー不要、全部ローカル完結。

**スタック（TypeScript 完結 / npm依存ゼロ）**:

- ランタイム: **Bun 1.3.14**（`.ts` をビルド不要で直接実行）
- サーバ: `Bun.serve`（組込み）— ポート 3000
- DB: `bun:sqlite`（組込み）— 会話履歴を `data.sqlite` に保存
- フロント: 素の TS + HTML/CSS（Bun が client.ts を自動バンドル）
- 起動: `cd ~/projects/forge-app && bun run src/server.ts` → http://localhost:3000
- Ollama API は `http://localhost:11434`（`/api/tags` でモデル一覧、`/api/chat` で対話）

**タスク実績**（状態: `todo` → `doing` → `review` → `done` / `blocked`。ドライバが上から
順に処理し、各タスクは1ファイルを生成。消化されると `.done` / `.needs-review` にリネーム）:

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

**マイルストーン**: MVP（#1〜#6）= 2026-07-18 達成 → 2026-07-19 にコックピット(20/24/25)・
タスク本線(22)・チャットUX(30〜33)・自己説明systemプロンプト・夜間ゲートPhase1 →
2026-07-20 セッション化(23) で完了。

## フェーズ2: forge-portfolio 商用第1弾（2026-07-21〜23・完了）

Tailwind/HTML 単一ファイルのポートフォリオLPブロックキット。1ブロック=1タスクで夜間driveに
量産させ、統合ビルドスクリプト（build.ts）で1枚の index.html に合成した。

- **成果物**: `blocks/*.html` ×9（実職務経歴データ入り）＋ `build.ts` ＋ `index.html`
- **経緯の要約**: 初回走行 done=5/9 → 差戻し3件は「厳守要件昇格」で再投入し2/3が一発PASS →
  残りと build.ts は Claude 手実装で完了。詳細はチェックポイント記録と決定事項ログ。
- **検証**: `bun run build.ts` の自己検証（CDN=1・全section id・footer=1）＋ playwright
  スクショで 1280px/375px の実写確認。

## 夜間ゲート（drive の稼働制御）

- **Phase1 完了（2026-07-19）**: ①時間窓ガード 02:00–09:00（`drive.py` の `in_window`＋
  `worker.env` NIGHT_START/END、窓外は停止を実証）②gate 燃費記録
  （`claude_review.sh --output-format json`→`logs/usage.jsonl`）③燃費カード（`/api/usage`→dashboard）。
- **Phase2 todo**: 週次50%ガード。公式に週次制限%は非対話取得不可 → `usage.jsonl` の実消費を
  1〜2週ためて予算をトークン累積で数値化し、その50%以上で `run_overnight.sh` がスキップ。
  **実データ蓄積中**。
- **Phase3 候補（2026-07-23 起案）**: HTML系タスクのスクショ付きレビュー。ゲートはコードしか
  読めず「崩れていないこと」を担保できない（実害あり、チェックポイント記録参照）。
  playwright は導入済み: `npx playwright screenshot --viewport-size=1280,2400 --full-page <URL> out.png`
- 手動走行: `NIGHT_START=0 NIGHT_END=24 python3 bin/drive.py`（環境変数が worker.env に優先）

## チェックポイント記録（Claudeの合否）

| 日時 | 対象 | VERDICT | NEXT |
|------|------|---------|------|
| 2026-07-18 23:07 | drive初回走行 #01/#03/#05/#06 | PASS | — |
| 2026-07-18 23:07 | drive初回走行 #02 db.ts | REVISE×3→退避 | bun:sqliteのLIMITバインドを.all(limit)へ → 人間修正済み |
| 2026-07-18 23:07 | drive初回走行 #04 client.ts | REVISE×3→退避 | nullキャスト2箇所+スクロール位置 → 人間修正済み |
| 2026-07-18 23:15 | MVP疎通（API3本+UI） | PASS（実測） | #7 ストリーミング表示へ |
| 2026-07-19 10:23 | task22 tasks-view（手動・qwen実装→Claudeゲート） | REVISE×2→Claude修正 | qwenが骨格を生成(17s)。TS型キャスト(as HTMLSelectElement/Option)を2ラウンドとも欠落→Claudeが補完・配線・CSS。既存改修の弱点パターン再現 |
| 2026-07-20 | task23 セッション化（Claude手実装）＋forge リネーム後の初夜間走行 | PASS（実測） | 多ターン文脈保持✓（名前記憶）。夜間 forge-overnight は02:00に新パスで正常起動・tasks0で空振り（燃費消費なし） |
| 2026-07-23 | p05 experience 差戻し2巡目（Claude手実装） | done | 日本語ダミー・縦タイムライン・font-sans を復元、h2/list-disc は維持。10/10ブロック完成。以後「差戻しdriveは1巡まで」ルール適用 |
| 2026-07-23 14:16 | p11 build.ts（手動drive・qwen実装→Claudeゲート） | REVISE→Claude修正 | qwenはBun API・全体構造◎だが、slice切り落としでsection id消失／ローカルheader混入／script抽出がheadのCDNを誤取得（TSロジックの弱点再確認）。Claudeが修正し `bun run build.ts` 実測PASS（CDN=1・全id・footer=1・h1=1）。**index.html 初版生成＝統合LP完成** |
| 2026-07-23 | index.html 初版のレイアウト崩れ（人間が発見） | FAIL→Claude修正 | **ゲートの盲点が判明: gateはコードを読むだけでレンダリング結果を見られない**。構造検証(CDN/id/footer数)はPASSでも、単体ページのbody/外側divにあった中央寄せがsection抽出で脱落＋grid sectionで救済h2が1セル化。build.tsに正規化（max-w/mx-auto/px/py/scroll-mt補完・h2にcol-span-full）を実装。教訓=**HTMLの完了基準「崩れないこと」はコードレビューでは担保不能。スクリーンショット検証工程が必要**。→ 同日ユーザーが libnspr4/libnss3/libasound2t64 導入、**playwright スクショ検証が稼働**。1280px/375px 両方で修正後レイアウトの正常を実写確認済み。※ヘッドレス環境に日本語フォント無し（□表示）だが配置検証には支障なし |

## 決定事項ログ（時系列）

- 2026-07-17 サービスは「Ollama Playground」（ローカルLLMに話しかける小webアプリ）に決定。
- 2026-07-17 スタックは **Bun + TypeScript 完結・npm依存ゼロ**（Flask/Python案は破棄）。DBは bun:sqlite、サーバは Bun.serve。
- 2026-07-17 MVPは #1〜#6。ストリーミング・装飾は後回し。
- 2026-07-18 **開発基盤を Mac から Windows 11 + WSL2 (Ubuntu) へ移植・再構築**。実体スクリプトはドキュメントを仕様として書き直し。作業者は qwen2.5-coder:7b（RTX 3070 Ti・全量GPU）、NUM_CTX は VRAM 8GB に合わせ 8192 に変更（元16384）。WORK_REPO は `~/projects/forge-app`。
- 2026-07-18 夜間起動は launchd → **Windowsタスクスケジューラ**（`bin/register_overnight_task.ps1`）。2026-07-19 ユーザーが登録済み → 稼働開始。
- 2026-07-19 **NUM_CTX を 16384 に戻す（実測で安全確認）**。qwen2.5-coder:7b を 16384 で走らせ `ollama ps`＝**100% GPU / SIZE 5.5GB**（8192=5.0GB、差はKVキャッシュ+0.5GBのみ）。「16k はCPU混在で激遅化」の懸念は実測で覆った（README 更新済み）。※デスクトップ側VRAMが変動するので重い同時利用時のみ注意。
- 2026-07-19 **チャットにプロジェクト文脈の system プロンプトを注入**（`src/project-context.ts`）。概要＋live状態（タスク/走行/燃費を bridge から自動取得）＋SYNC.md を毎回添付。qwen が自プロジェクトを正確に説明できることを実測確認。
- 2026-07-19 **分担ルールの実運用**: 新規1ファイル=qwen、既存多ファイル改修/設計/レビュー=Claude。task22 で qwen が骨格生成→TS型キャスト欠落を Claude が補完（適性フロンティアの弱点=TS型・import整合が再確認）。
- 2026-07-21 **商用第1弾へピボット: WORK_REPO を forge-app → forge-portfolio に変更**（playground は完成、次はポートフォリオLPブロックキット＝Tailwind/HTML単一ファイル×10）。hero を手動検証: qwenは構造◎だが**レスポンシブ(md:/flex-col)を初回で落とす**→1差戻しで自己修正（TS型キャストと同型の弱点）。残り9ブロックを夜間driveへ投入。目的=商用成果物＋新カテゴリ(HTML/Tailwind)の適性データ。
- 2026-07-22 **HTML/Tailwind でも qwen の弱点は同型と確定**: 初回走行 done=5/9、REVISE 4件は全て「仕様に明記した具体値の脱落」（grid-cols 指定の取り違え×2、カテゴリ構造/指定見出しの欠落、ナビのDOM配置ミス）。TS型キャスト欠落と同じ「制約の細部を落とす」パターン。**対策=差戻し時は gate の NEXT をタスク文言の『厳守要件』に昇格して再投入**（p01/p04/p05 で実施）。p08 は grid 1箇所＋装飾のみだったので Claude が即修正→done。燃費は gate 25回で $1.76（約7¢/回）。
- 2026-07-23 **厳守要件昇格は有効と実証（2/3が一発PASS）＋差戻し回数ルール制定**: p01/p04 は再走行で一発PASS。ただし p05 は指摘2点を直す代わりに共通制約側が退行（英語化・タイムライン構造消失・font-sans欠落）＝**qwen は厳守要件に集中すると明示されない元仕様を落とす**。→ **ルール化: 差戻し drive は1巡まで。2巡目からは Claude 手実装**（p05 で実施→done、ブロックキット10/10完成）。
- 2026-07-23 **ポートフォリオを実職務経歴データ化＋構成を9ブロックに変更**: careermaster.md（本人の統合職歴）を全ブロックへ反映（PII=電話/生年月日/年収/個人メール/最寄駅は除外、支援先は本人指定でぼかし表記）。**testimonials は「架空の推薦文は実在ポートフォリオに不適切」の方針で削除**（10→9ブロック）。projects に forge（github.com/mizushima-task/forge・public）の紹介カードとリンクを追加。同日 p11（統合ビルド build.ts）を手動driveで走行→qwen REVISE→Claude修正で **index.html 完成＝商用第1弾コンプリート**。
- 2026-07-23 **forge-bridge を git 管理下に**（それまで「git init 未実施」だった保留項目を解消）。ドキュメント推敲前の現状を保全コミット。

## 実行ログ

- 20260717-185154 drive(test): done=3, needs-review=0 → logs/drive-20260717-185154.md（Mac環境）
- 20260718-221314 drive: done=0, needs-review=6 → logs/drive-20260718-221314.md（Mac環境・最終走行）
- 20260718-230727 drive: done=4, needs-review=2 → logs/drive-20260718-230727.md
- 20260719-004627 drive: done=2, needs-review=0 → logs/drive-20260719-004627.md
- 20260719-015154 drive: done=0, needs-review=1 → logs/drive-20260719-015154.md
- 20260719-022330 drive: done=0, needs-review=2 → logs/drive-20260719-022330.md
- 20260720-020002 drive: done=0, needs-review=0 → logs/drive-20260720-020002.md
- 20260721-020002 drive: done=0, needs-review=0 → logs/drive-20260721-020002.md
- 20260722-020002 drive: done=5, needs-review=4 → logs/drive-20260722-020002.md
- 20260723-020002 drive: done=2, needs-review=1 → logs/drive-20260723-020002.md
- 20260723-141609 drive: done=0, needs-review=1 → logs/drive-20260723-141609.md
