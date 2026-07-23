# 00 — 全体像（ここから読めば再構築できる）

> ローカルLLM開発プロジェクトの物語・目的・現在地の要約。アカウントやマシンが変わっても、
> これと `../memory/` と `../repo-docs/` を読めば文脈を復元できる。最終更新: 2026-07-23。

## 何を作っているか

**自己改善する自律開発基盤**。無料のローカルLLM（Ollama上の qwen）を「作業者」、Claude を
「監督」にして開発を回し、その履歴でローカルLLMを継続学習させ、賢くしていく仕組み。

## 目的の階層（北極星）

1. **最終目標**: ローカルLLMを対話・ゲート履歴で継続学習させ、**Claudeへの依存＝分担領域を
   徐々に狭める**。基本開発はローカルで進み、難しい/相談が要る場面だけ Claude に上申する形へ。
2. **運用形**: ユーザー不在中も**自律・無人で開発が回り続ける**。
3. **制約＝燃費**: 上を持続させるため一晩あたりの Claude トークンを**有界かつ低く**保つ。
   すべての判断は「無人で持続するか」「Claudeトークンを食い潰さないか」で評価する。

**中心洞察**: 監督ゲートは既に学習データを副産物として生む。1タスクごとに
`(指示, qwenのREVISE版=負例, PASS/修正版=正例, レビュー根拠)` が残る＝SFT/選好学習の教材。
追加Claudeトークン無しで教師データが貯まる。

## 分担ルール（重要・実データで更新中）

原則: **Claude は設計とレビュー(監督ゲート)、qwen が実装**。目的はClaudeトークン最小化×高品質。
適性データの蓄積により運用ルールが精緻化された（詳細は [[memory/role-design-not-implement]]）:

- **新規1ファイル生成 = qwen**（適性圏。仕様に具体値を明記するほど一発PASS率が上がる）
- **既存多ファイル改修・設計・レビュー = Claude**
- **差戻し drive は1巡まで。2巡目からは Claude 手実装**（2026-07-23 ルール化。qwenは差戻しの
  厳守要件に集中すると、明示されない元仕様を落とす＝注意資源のトレードオフが実証されたため）
- 差戻し時はゲートの NEXT をタスク文言の「厳守要件」に昇格して再投入（有効性実証: 2/3が一発PASS）
- qwen の弱点は言語を問わず同型: **「仕様に明記された具体値の脱落」**（TS型キャスト・import整合・
  Tailwindのgrid指定・DOM配置）。骨格・構造の生成は強い。

## ハードウェアと制約（実測 2026-07-19）

- RTX 3070 Ti / VRAM 8GB。デスクトップ常駐で**実効の空きは ~6.5GB**。
- QLoRA 学習: **3B は載る（ピーク2.56GB）／7B は載らない**。→ **学習対象は3B、7Bは推論専用**。
- モデル戦略: 7B=ワーカー(推論)、3B=学習可能な生徒。同じログから2つの蒸留先 —
  track-J（Claudeゲート→3Bローカル判定器＝上申削減）/ track-W（受理実装→3B専用ワーカー、
  evalでstock-7Bを超えたら交代）。

## 機構ロードマップ

`データ捕捉(段階0) → RAG(段階1) → 上申トリアージ(段階2) → QLoRA track-J(段階3) → track-W(段階4)`
詳細は [[repo-docs/forge-bridge__ARCHITECTURE]]（= bridge の ARCHITECTURE.md）。

## 現在地（2026-07-23）

- **基盤稼働**: WSL2+GPU、Ollama、qwen2.5-coder:7b（NUM_CTX=16384・全量GPU実測済）、
  Claude Code CLI。夜間は Windows タスクスケジューラで 02:00 起動、時間窓ガード02–09時＋
  燃費記録（usage.jsonl、累計 gate 36回・約$2.9）。
- **段階0（データ捕捉）・段階1（RAG）完了**（07-19）: forge-learning に store/ingest/embed/rag を構築。
- **Ollama Playground（forge-app）完成**（07-18 MVP → 07-20 セッション化まで）: チャット・コックピット
  （タスク/ダッシュボード/燃費カード）・自己説明systemプロンプト・マルチターンセッション。
- **商用第1弾コンプリート（07-21〜23）**: WORK_REPO を forge-portfolio にピボット。ポートフォリオLP
  ブロックキット（Tailwind/HTML）を夜間driveで量産 → **実職務経歴データを反映した9ブロック＋
  build.ts 統合で index.html 完成**。testimonials は「架空の推薦文は不適切」の方針で削除。
  公開ポートフォリオに PII（電話・生年月日・年収等）は載せない。
- **次**: 夜間ゲートPhase2（週次50%ガード、実データ蓄積中）／ブロックキット第2弾 or 段階2
  （上申トリアージ）・track-J（3B判定器）。
- **保留**: bridge本体のgit init、オフマシン・バックアップの整備。

## リポジトリ地図

| 場所 | 役割 |
|------|------|
| `~/projects/forge-bridge` | 連携基盤。bin/（kick,ollama_ask,claude_review,run_task,drive,run_overnight,register_overnight_task）、config/worker.env、tasks/、ARCHITECTURE.md、SYNC.md |
| `~/projects/forge-learning` | 自己改善ツール。store.py, ingest.py, embed.py, rag.py, exemplars.sqlite |
| `~/projects/forge-app` | Ollama Playground＝コックピット（Bun+TS, チャット+タスク+ダッシュボード）。完成・保守モード |
| `~/projects/forge-portfolio` | **現WORK_REPO**。商用第1弾: ポートフォリオLP（blocks/×9 + build.ts → index.html、実職務経歴データ入り）。GitHub: mizushima-task/forge（public） |
| `~/projects/forge-hub` | このリポジトリ。ポータブル知識ミラー（Obsidian vault） |
| `~/projects/sample-game` | 別件: スレスパ風カードゲーム（TS+React） |

## 詳細ドキュメントへの入口

各プロジェクトの主要ドキュメントは `../repo-docs/` にミラーしてある（bridge の
ARCHITECTURE.md / SYNC.md / README.md / SETUP.md）。まず SYNC.md が現状の正典。
※ 実行環境・アカウント固有の個別メモは開発機ローカルにのみ保管し、本リポジトリには含めない。
