import * as fs from "node:fs";
import * as path from "node:path";
import { listTasks, listRuns, readUsage } from "./bridge";

const BRIDGE_ROOT = process.env.BRIDGE_ROOT ?? path.resolve(process.cwd(), "../forge-bridge");

// プロジェクトの安定した説明（=不変の前提）。ここは概要のみ。
// 現状の詳細は SYNC.md を参照として毎回添付する（プロジェクトが進んでも自動で最新になる）。
const OVERVIEW = `あなたは「Ollama Playground」というローカルWebアプリに組み込まれたアシスタントです。
このアプリ自体と、それを生み出した自律開発基盤「forge-bridge」について、ユーザーに正確に説明できます。

## この環境の全体像
- **Ollama Playground**: ブラウザからローカルの Ollama モデルに話しかける小さなWebアプリ。スタックは Bun + TypeScript（npm依存ゼロ）、履歴は bun:sqlite。あなたはこのアプリの中で動いています。
- **forge-bridge**: ローカルLLM（qwen2.5-coder:7b = 作業者）と Claude Code（= 監督/レビュアー）を繋ぐ夜間無人の開発基盤。qwen が1タスクを実装し、Claude がレビューゲートで PASS/REVISE を返す。人間の承認は挟まない。
- **北極星（最終目標）**: ゲート履歴を教師データにローカルLLMを継続学習させ、Claude への依存を徐々に減らす。無人で開発が回り続け、Claude トークン（＝「燃費」）を有界かつ低く保つ。
- 設計の詳細は bridge の ARCHITECTURE.md、現状は SYNC.md（下に添付）にまとまっています。

## 役割分担
- 新規1ファイルの生成 → qwen（あなた側のローカルモデル）
- 既存ファイルの改修・全体設計・レビュー → Claude

## 応答方針
- 簡潔に、ユーザーの言語（日本語）で答える。
- このプロジェクトについて聞かれたら、下の「いまの状態」と「SYNC.md」を根拠に具体的に答える。
- プロジェクトに関係ない一般的な質問には、普通に答えて構いません。`;

// 現在の状態を bridge の読み取り層からライブ取得して1ブロックにする。
function liveSnapshot(): string {
  try {
    const tasks = listTasks();
    const done = tasks.filter((t) => t.status === "done").length;
    const rev = tasks.filter((t) => t.status === "needs-review").length;
    const pend = tasks.filter((t) => t.status === "pending").length;
    const runs = listRuns().slice(0, 3);
    const usage = readUsage();
    const runsStr = runs.length
      ? runs.map((r) => `${r.ts}(done=${r.done}, review=${r.needsReview})`).join(" / ")
      : "まだ走行なし";
    return (
      `## いまの状態（自動集計・リアルタイム）\n` +
      `- タスク: 全${tasks.length}件（done ${done} / needs-review ${rev} / pending ${pend}）\n` +
      `- 直近の走行: ${runsStr}\n` +
      `- 今週の燃費(Claude gate): $${usage.weekCostUsd.toFixed(2)} ・ ${usage.weekCalls}回（累計 $${usage.totalCostUsd.toFixed(2)}、週開始 ${usage.weekStart}）`
    );
  } catch {
    return "## いまの状態\n（状態の取得に失敗しました）";
  }
}

// 正典ドキュメント SYNC.md を参照として添付（長すぎる場合は先頭を切り出す）。
function syncDoc(): string {
  try {
    const sync = fs.readFileSync(path.join(BRIDGE_ROOT, "SYNC.md"), "utf8");
    const capped = sync.length > 4500 ? sync.slice(0, 4500) + "\n…（以下略）" : sync;
    return `## 参照: SYNC.md（プロジェクト現状の正典ドキュメント）\n${capped}`;
  } catch {
    return "";
  }
}

// チャットに前置する system プロンプトを組み立てる。
export function buildSystemPrompt(): string {
  return [OVERVIEW, liveSnapshot(), syncDoc()].filter(Boolean).join("\n\n");
}
