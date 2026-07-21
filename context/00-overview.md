# 00 — 全体像（ここから読めば再構築できる）

> ローカルLLM開発プロジェクトの物語・目的・現在地の要約。アカウントやマシンが変わっても、
> これと `../memory/` と `../repo-docs/` を読めば文脈を復元できる。最終更新: 2026-07-19。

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

## 分担ルール（重要・不変）

**Claude は設計とレビュー(監督ゲート)まで。プロダクトの実装コードは書かない。実装はローカルLLMに
書かせる。** 目的はClaudeトークン最小化×高品質。Claudeが実装に踏み込むのは、qwenが本当に詰まった
残余の「上申」解決のみ（まず「タスクを小さく割れないか」を先に考える）。基盤スクリプトの整備は設計側の仕事。

## ハードウェアと制約（実測 2026-07-19）

- RTX 3070 Ti / VRAM 8GB。デスクトップ常駐で**実効の空きは ~6.5GB**。
- QLoRA 学習: **3B は載る（ピーク2.56GB）／7B は載らない**。→ **学習対象は3B、7Bは推論専用**。
- モデル戦略: 7B=ワーカー(推論)、3B=学習可能な生徒。同じログから2つの蒸留先 —
  track-J（Claudeゲート→3Bローカル判定器＝上申削減）/ track-W（受理実装→3B専用ワーカー、
  evalでstock-7B超えたら交代）。

## 機構ロードマップ

`データ捕捉(段階0) → RAG(段階1) → 上申トリアージ(段階2) → QLoRA track-J(段階3) → track-W(段階4)`
詳細は [[repo-docs/forge-bridge__ARCHITECTURE]]（= bridge の ARCHITECTURE.md）。

## 現在地（2026-07-19）

- **基盤稼働**: WSL2+GPU、Ollama、qwen2.5-coder:7b、Claude Code CLI（WSLで /login 済）。
  監督ゲートの hermetic 呼び出し確認済み。
- **段階0（データ捕捉）完了**: `~/projects/forge-learning` に store.py/ingest.py を drive.py 経由で
  構築。exemplar 4件を実データから生成（`forge-learning/exemplars.sqlite`）。
  初回自律ループでゲートが実バグを検出→隔離し、上申パス（Claudeが残余修正）も実演。
- **次**: 段階1（RAG）。exemplar store を使い推論時に類似(指示→正解)を注入。
- **保留**: bridge本体のgit init、オフマシン・バックアップの整備。

## リポジトリ地図

| 場所 | 役割 |
|------|------|
| `~/projects/forge-bridge` | 連携基盤。bin/（kick,ollama_ask,claude_review,run_task,drive,run_overnight,register_overnight_task）、config/worker.env、tasks/、ARCHITECTURE.md、SYNC.md |
| `~/projects/forge-learning` | 自己改善ツール。store.py, ingest.py, exemplars.sqlite |
| `~/projects/forge-app` | デモアプリ（Bun+TS, ローカルLLMチャット, Claude風UI） |
| `~/projects/sample-game` | 別件: スレスパ風カードゲーム（TS+React） |

## 詳細ドキュメントへの入口

各プロジェクトの主要ドキュメントは `../repo-docs/` にミラーしてある（bridge の
ARCHITECTURE.md / SYNC.md / README.md / SETUP.md）。まず SYNC.md が現状の正典。
※ 実行環境・アカウント固有の個別メモは開発機ローカルにのみ保管し、本リポジトリには含めない。
