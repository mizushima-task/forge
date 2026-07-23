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

    subgraph app["WORK_REPO（現: forge-portfolio。forge-app はコックピット）"]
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

### 夜間走行のシーケンス

```mermaid
sequenceDiagram
    autonumber
    participant S as 夜間スケジューラ
    participant D as drive.py
    participant Q as qwen（Ollama）
    participant G as Claude ゲート
    participant R as WORK_REPO（現: forge-portfolio）

    S->>D: 02:00 起動（run_overnight.sh）
    D->>D: 稼働窓 02-09 を確認（窓外なら停止）
    loop tasks/*.task を1件ずつ
        D->>Q: 実装依頼（RAGで過去の正解を注入）
        Q-->>D: 生成コード
        D->>R: ファイル書き込み
        D->>G: git diff をレビュー（--json）
        G-->>D: VERDICT ＋ 燃費を usage.jsonl に記録
        alt PASS
            D->>R: git commit
        else REVISE（MAX_RETRIES まで再試行）
            D->>Q: 差戻し・再実装
            Note over D,R: 上限超過なら<br/>[NEEDS-REVIEW] 退避commit
        end
    end
    D->>D: drive-*.md レポート / SYNC.md 更新
```

### 学習ロードマップ

同じゲート履歴を教材に、ローカルLLMを段階的に賢くしていく。学習対象は VRAM 制約から 3B（7B は推論専用）。

```mermaid
flowchart LR
    s0["段階0<br/>データ捕捉<br/>logs→exemplar"] --> s1["段階1<br/>RAG<br/>類似例 few-shot"]
    s1 --> s2["段階2<br/>上申トリアージ<br/>難易度ルーター/二段ゲート"]
    s2 --> s3["段階3<br/>QLoRA track-J<br/>3Bローカル判定器"]
    s3 --> s4["段階4<br/>QLoRA/DPO track-W<br/>3B専用ワーカー→交代"]

    classDef done fill:#e6f4ea,stroke:#3f9142,color:#1e3a24;
    classDef todo fill:#f0eee6,stroke:#8a877d,color:#3d3d3a;
    class s0,s1 done;
    class s2,s3,s4 todo;
```

*緑=完了（段階0/1）、灰=これから。段階3以降で GPU 学習（QLoRA）に入り、eval で旧モデルを上回った時だけ昇格・交代する。*

## なぜモノレポか

- Claude アカウントや作業マシンが変わっても、プロジェクトの文脈（成果物・設計・現在地）が
  断絶しないよう、1か所に集約したポータブルな "single source of truth" にしている。
- どのマシンからでも `git clone` → `context/00-overview.md` を読めば全体を再構築できる。

## 構成

```
forge-hub/
├── README.md
├── context/00-overview.md      # ← まずこれを読めば全体を再構築できる
├── memory/                     # プロジェクト記憶のミラー（分担ルール・環境知見など）
├── repo-docs/                  # 各プロジェクト主要ドキュメントのミラー（一望用）
├── projects/                   # 各プロジェクトのコード
│   ├── forge-bridge/           #   連携基盤（qwen作業者 × Claude監督ゲート）
│   ├── forge-learning/         #   自己改善ツール（store/ingest/embed/rag）
│   ├── forge-app/              #   Ollama Playground＝コックピット（Bun+TS）
│   └── forge-portfolio/        #   商用第1弾: ポートフォリオLP（blocks + build.ts + index.html）
└── bin/
    ├── sync-knowledge.sh       # ドキュメントを同期
    └── sync-workspace.sh       # ドキュメント + 全プロジェクトコードを集約
```

重い生成物（node_modules・学習venv・*.sqlite・logs）は除外して集約する（`.gitignore` 参照）。

## 別マシンで続きを行う手順

1. このリポジトリを clone する。
2. `context/00-overview.md` を読む（目的・ロードマップ・現在地）。
3. コードで再開するなら `projects/*` を `~/projects/` 直下に展開し、環境は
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
