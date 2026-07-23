# forge-portfolio — ポートフォリオLP（forge 商用第1弾）

転職用の個人ポートフォリオLP。**forge**（ローカルLLM=作業者 × Claude=監督 の自律開発基盤）の
夜間走行で量産したHTMLブロックを、ビルドスクリプトで1枚のLPに合成している。
このリポジトリ自体が「AI主体の開発パイプラインで商用品質の成果物を作れるか」の実証でもある。

## 成果物

| パス | 内容 |
|------|------|
| `index.html` | 完成品のLP（`build.ts` が生成。これをそのまま配布/公開できる） |
| `blocks/*.html` | 部品となる9ブロック。**各ファイルは単体でもブラウザで開いて成立する** |
| `build.ts` | ブロック結合スクリプト（Bun）。`bun run build.ts` で index.html を再生成 |
| `preview.html` | 全ブロックを一覧確認する開発用ギャラリー |

ブロック構成（結合順）: header-nav → hero → about → skills → experience →
projects(works) → education → contact → footer

## 作り方（再現手順）

```bash
bun run build.ts   # blocks/ から index.html を生成（自己検証付き）
```

`build.ts` は結合時に次を保証する（検証に失敗すると exit 1）:

- Tailwind CDN の `<script>` がページ全体で **ちょうど1つ**
- ナビのアンカー `#about` `#skills` `#works` `#contact` に対応する section id が存在
- `<footer>` は footer.html 由来の1つだけ（各ブロックのローカルfooterは除外）
- レイアウト正規化: 単体ページ時代に `<body>` 側にあった中央寄せ（`max-w-5xl mx-auto px-4`）を
  section に補完し、見出し救済の h2 には `col-span-full`（grid section 対策）を付与

表示確認（プレビューサーバ + スクリーンショット）:

```bash
python3 -m http.server 3210 --bind 0.0.0.0   # リポジトリ直下で
npx playwright screenshot --viewport-size=1280,2400 --full-page http://localhost:3210/index.html lp.png
npx playwright screenshot --viewport-size=375,1800  --full-page http://localhost:3210/index.html lp-mobile.png
```

## スタックと制約

- **Tailwind CDN + Google Fonts (Inter) のみ**。JSフレームワーク不使用
  （ハンバーガーメニューの開閉だけ最小の素のJS）
- 配色: 中立グレー（slate/zinc）+ アクセント1色 indigo-600（hover: indigo-700）
- モバイルファースト。375px / 1280px の両方で崩れないことが完了基準

## 内容のポリシー

- 職務経歴は本人の統合マスターデータ（careermaster.md）に基づく実データ
- **公開ページに載せない情報**: 電話・生年月日・年収・個人メール・最寄駅などのPII
- 過去の支援先は実名を出さず「大手精密機器メーカー・大手SIer・メガバンク」等のぼかし表記
- 架空の推薦文（testimonials）は信頼を損なうため**ブロックごと廃止**

## 生産プロセスの記録

1ブロック=1タスクで forge の夜間driveに投入（qwen実装 → Claudeゲート → PASSでコミット）。
コミットログの `drive:` プレフィックスが自動生産分、`[NEEDS-REVIEW]` はゲート差戻しの退避。
差戻しの扱いと得られた知見（qwenの弱点パターン、スクショ検証の必要性）は
`forge-bridge/SYNC.md` に記録している。
