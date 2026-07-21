import { Database } from "bun:sqlite";
import { randomUUID } from "node:crypto";

const db = new Database("data.sqlite");

db.run(`
  CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL,
    model TEXT NOT NULL,
    prompt TEXT NOT NULL,
    reply TEXT NOT NULL
  );
`);

// --- マイグレーション: session_id 列を追加（既存DB対応） ---
// 既存行は「1行=1セッション」で移行し、それぞれ独立スレッドとして残す。
const cols = db.query<{ name: string }, []>("PRAGMA table_info(history)").all();
if (!cols.some((c) => c.name === "session_id")) {
  db.run("ALTER TABLE history ADD COLUMN session_id TEXT");
  db.run("UPDATE history SET session_id = 'legacy-' || id WHERE session_id IS NULL");
}

export interface HistoryRow {
  id: number;
  ts: string;
  model: string;
  prompt: string;
  reply: string;
  session_id: string;
}

export interface SessionRow {
  sessionId: string;
  title: string; // セッション最初のプロンプト
  model: string; // 最新ターンのモデル
  lastTs: string; // 最新ターンの時刻
  turns: number; // ターン数
}

// 新しいセッションIDを生成。
export function newSessionId(): string {
  return randomUUID();
}

// 1ターン（1往復）を保存。sessionId でスレッドにまとめる。
export function addTurn(sessionId: string, model: string, prompt: string, reply: string): void {
  const ts = new Date().toISOString();
  db.run(
    "INSERT INTO history (ts, model, prompt, reply, session_id) VALUES (?, ?, ?, ?, ?)",
    [ts, model, prompt, reply, sessionId]
  );
}

// セッション一覧（新しい順）。タイトル=最初のプロンプト、件数・最新時刻つき。
export function listSessions(): SessionRow[] {
  return db
    .query<SessionRow, []>(
      `SELECT
         session_id AS sessionId,
         (SELECT prompt FROM history f WHERE f.session_id = h.session_id ORDER BY f.id ASC LIMIT 1) AS title,
         (SELECT model  FROM history l WHERE l.session_id = h.session_id ORDER BY l.id DESC LIMIT 1) AS model,
         MAX(ts) AS lastTs,
         COUNT(*) AS turns
       FROM history h
       GROUP BY session_id
       ORDER BY MAX(id) DESC`
    )
    .all();
}

// 1セッションの全ターン（古い順＝会話の流れ順）。
export function listTurns(sessionId: string): HistoryRow[] {
  return db
    .query<HistoryRow, [string]>("SELECT * FROM history WHERE session_id = ? ORDER BY id ASC")
    .all(sessionId);
}

// セッションを丸ごと削除。削除された行があれば true。
export function deleteSession(sessionId: string): boolean {
  const res = db.run("DELETE FROM history WHERE session_id = ?", [sessionId]);
  return res.changes > 0;
}
