# forge-hub — ローカルLLM自律開発の実験モノレポ

無料のローカルLLM（Ollama 上の qwen）を「作業者」、Claude を「監督（レビューゲート）」として
開発を回し、その履歴でローカルLLMを継続学習させて賢くしていく——という自己改善型の自律開発基盤の
個人研究プロジェクト。関連する成果物（コード）・設計・コンテキストを1リポジトリに集約し、
どのマシンからでも clone して読み・再開できるようにしている。**Obsidian の vault** としても開ける
（実体は普通の Markdown）。

## アーキテクチャ（自律開発ループ）

```mermaid
flowchart TB
    sched["夜間スケジューラ<br/>02:00 起動・稼働窓 02-09"]

    subgraph bridge["forge-bridge （連携基盤）"]
        drive["drive.py<br/>夜間ドライバ"]
        tasks[("tasks/*.task<br/>バックログ")]
        ask["ollama_ask.py<br/>Ollama窓口"]
        gate["claude_review.sh<br/>レビューゲート"]
        usage[("logs/usage.jsonl<br/>燃費ログ")]
    end

    qwen["qwen2.5-coder:7b<br/>作業者（Ollama・無料）"]
    claude["Claude Code<br/>監督（PASS / REVISE）"]

    subgraph app["forge-app （Playground / WORK_REPO）"]
        code["実装コード（qwen生成）"]
        cockpit["コックピットUI<br/>tasks / dashboard / chat"]
    end

    subgraph learn["forge-learning （自己改善）"]
        ingest["ingest.py"]
        store[("exemplars.sqlite")]
        rag["rag.py<br/>類似例 few-shot"]
    end

    hub["forge-hub<br/>ドキュメント / コード集約ミラー"]

    sched --> drive
    drive --> tasks
    drive -->|1.実装依頼| ask --> qwen
    qwen -->|コード| code
    drive -->|2.差分レビュー| gate --> claude
    claude -->|合否| gate
    gate -->|PASS:commit / REVISE:差戻し| drive
    gate --> usage
    tasks --> ingest
    code --> ingest
    ingest --> store --> rag
    rag -.->|過去の正解を注入| ask
    tasks --> cockpit
    usage --> cockpit
    bridge -.->|sync| hub
    app -.->|sync| hub
    learn -.->|sync| hub
```

**ループの要点**: qwen が実装し、Claude が差分をゲート（PASS/REVISE）する。ゲート履歴（指示・qwenの誤答＝負例・受理版＝正例・レビュー根拠）は `forge-learning` が教材化し、RAG で次の実装依頼に「過去の正解」を注入する。**回すほどローカルLLMが賢くなり、Claude（＝コスト＝燃費）への依存が減っていく**——という自己改善フライホイールが北極星。

## なぜモノレポか

- Claude アカウントや作業マシンが変わっても、プロジェクトの文脈（成果物・設計・現在地）が
  断絶しないよう、1か所に集約したポータブルな "single source of truth" にしている。
- どのマシンからでも `git clone` → `context/00-overview.md` を読めば全体を再構築できる。

## 構成

```
forge-hub/
├── README.md
├── context/00-overview.md      # ← まずこれを読めば全体を再構築できる
├── repo-docs/                  # 各プロジェクト主要ドキュメントのミラー（一望用）
├── projects/                   # 各プロジェクトのコード
│   ├── forge-bridge/           #   連携基盤（qwen作業者 × Claude監督ゲート）
│   ├── forge-learning/         #   自己改善ツール（store/ingest/embed/rag）
│   └── forge-app/              #   デモアプリ（Bun+TS のローカルLLMチャット）
└── bin/
    ├── sync-knowledge.sh       # ドキュメントを同期
    └── sync-workspace.sh       # ドキュメント + 全プロジェクトコードを集約
```

重い生成物（node_modules・学習venv・*.sqlite・logs）は除外して集約する（`.gitignore` 参照）。

## 別マシンで続きを行う手順

1. このリポジトリを clone する。
2. `context/00-overview.md` を読む（目的・ロードマップ・現在地）。
3. コードで再開するなら `projects/*` を作業ディレクトリに展開し、環境は
   `projects/forge-bridge/SETUP.md`（WSL2+GPU ＋ Ollama ＋ Claude Code）に沿って用意。
4. exemplar データセット（gitignore対象）は再生成できる:
   ```bash
   cd forge-learning
   export EXEMPLAR_DB=$PWD/exemplars.sqlite
   python3 ingest.py                       # tasks/*.done + app から再構築
   python3 -c "import embed; embed.index_all()"   # 埋め込み索引を再構築
   ```

## 更新のしかた

- ライブの作業は各プロジェクトのディレクトリで行う。
- 集約は `bash bin/sync-workspace.sh`（ドキュメント＋コード）/ `bash bin/sync-knowledge.sh`（ドキュメントのみ）。

---
> 個人研究（hobby / 自由研究）プロジェクトです。実行環境に依存する個別メモ（開発機・アカウント固有の
> 覚書）は開発機ローカルにのみ保管し、本リポジトリには含めていません。
