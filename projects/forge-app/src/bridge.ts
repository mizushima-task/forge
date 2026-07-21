import * as fs from 'node:fs';
import * as path from 'node:path';

const BRIDGE_ROOT = process.env.BRIDGE_ROOT ?? path.resolve(process.cwd(), "../forge-bridge");

export interface BridgeTask {
  id: string;
  file: string;
  target: string;
  instruction: string;
  status: "pending" | "done" | "needs-review";
}

export function listTasks(): BridgeTask[] {
  const tasksDir = path.join(BRIDGE_ROOT, 'tasks');
  if (!fs.existsSync(tasksDir)) return [];

  const files = fs.readdirSync(tasksDir);
  const tasks: BridgeTask[] = [];

  for (const file of files) {
    if (/\.task(\.done|\.needs-review)?$/.test(file)) {
      const id = path.basename(file).replace(/\.task(\.done|\.needs-review)?$/, "");
      const content = fs.readFileSync(path.join(tasksDir, file), 'utf8');
      const match = /TARGET:\s*(.+?)\s*\n---\s*\n(.*)/s.exec(content);
      if (match) {
        tasks.push({
          id,
          file,
          target: match[1] || "",
          instruction: match[2].trim(),
          status: file.endsWith('.done') ? 'done' : file.endsWith('.needs-review') ? 'needs-review' : 'pending'
        });
      }
    }
  }

  return tasks.sort((a, b) => a.id.localeCompare(b.id));
}

export interface DriveRun {
  ts: string;
  done: number;
  needsReview: number;
  skip: number;
  file: string;
}

export function listRuns(): DriveRun[] {
  const logsDir = path.join(BRIDGE_ROOT, 'logs');
  if (!fs.existsSync(logsDir)) return [];

  const files = fs.readdirSync(logsDir);
  const runs: DriveRun[] = [];

  for (const file of files) {
    if (/drive-\d{8}-\d{6}\.md$/.test(file)) {
      const ts = file.slice(6, -3);
      const content = fs.readFileSync(path.join(logsDir, file), 'utf8');
      const match = /集計:\s*done=(\d+),\s*needs-review=(\d+),\s*skip=(\d+)/.exec(content) || [0, 0, 0];
      runs.push({
        ts,
        done: parseInt(match[1], 10),
        needsReview: parseInt(match[2], 10),
        skip: parseInt(match[3], 10),
        file
      });
    }
  }

  return runs.sort((a, b) => b.ts.localeCompare(a.ts));
}

export interface GateLog {
  ts: string;
  label: string;
  verdict: "PASS" | "REVISE" | "UNKNOWN";
  file: string;
}

export function listGateLogs(): GateLog[] {
  const logsDir = path.join(BRIDGE_ROOT, 'logs');
  if (!fs.existsSync(logsDir)) return [];

  const files = fs.readdirSync(logsDir);
  const gateLogs: GateLog[] = [];

  for (const file of files) {
    if (/[^.]*-review-[^.]+\.txt$/.test(file) && !/.*\.err$/.test(file)) {
      const match = /(\d{8}-\d{6})-review-(.+)\.txt/.exec(file);
      if (match) {
        const ts = match[1];
        const label = match[2];
        const content = fs.readFileSync(path.join(logsDir, file), 'utf8');
        const verdictMatch = /VERDICT:\s*(PASS|REVISE)/i.exec(content);
        const verdict = verdictMatch ? (verdictMatch[1].toUpperCase() as "PASS"|"REVISE") : "UNKNOWN";
        gateLogs.push({
          ts,
          label,
          verdict,
          file
        });
      }
    }
  }

  return gateLogs.sort((a, b) => b.ts.localeCompare(a.ts));
}

export interface UsageSummary {
  weekCostUsd: number;
  weekCalls: number;
  weekInput: number;
  weekOutput: number;
  totalCostUsd: number;
  totalCalls: number;
  weekStart: string; // YYYY-MM-DD (今週の月曜 00:00)
}

/**
 * bridge の logs/usage.jsonl（claude_review.sh が gate 1回ごとに追記する燃費ログ）を
 * 集計する。「今週」= 直近の月曜 00:00（ローカル時刻）以降。壊れた行は読み飛ばし、
 * ファイルが無ければゼロを返す（＝走行前でも落ちない）。
 */
export function readUsage(): UsageSummary {
  const now = new Date();
  const diff = (now.getDay() + 6) % 7; // 月曜からの経過日数（日=0→6）
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diff, 0, 0, 0);
  const weekStartStr = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, "0")}-${String(weekStart.getDate()).padStart(2, "0")}`;

  const empty: UsageSummary = {
    weekCostUsd: 0, weekCalls: 0, weekInput: 0, weekOutput: 0,
    totalCostUsd: 0, totalCalls: 0, weekStart: weekStartStr,
  };

  const usagePath = path.join(BRIDGE_ROOT, "logs", "usage.jsonl");
  if (!fs.existsSync(usagePath)) return empty;

  const lines = fs.readFileSync(usagePath, "utf8").split("\n");
  const summary = { ...empty };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let row: { ts?: string; cost_usd?: number; input?: number; output?: number };
    try {
      row = JSON.parse(trimmed);
    } catch {
      continue; // 壊れた行は無視
    }
    const cost = Number(row.cost_usd) || 0;
    summary.totalCostUsd += cost;
    summary.totalCalls += 1;

    // ts: "YYYYMMDD-HHMMSS" → Date
    const ts = row.ts ?? "";
    const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/.exec(ts);
    if (!m) continue;
    const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    if (d >= weekStart) {
      summary.weekCostUsd += cost;
      summary.weekCalls += 1;
      summary.weekInput += Number(row.input) || 0;
      summary.weekOutput += Number(row.output) || 0;
    }
  }

  return summary;
}
