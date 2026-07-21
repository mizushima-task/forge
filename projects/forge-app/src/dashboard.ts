function el(tag: string, className?: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

interface Run { ts: string; done: number; needsReview: number; skip: number; file: string; }
interface Task { id: string; file: string; target: string; instruction: string; status: "pending" | "done" | "needs-review"; }
interface Gate { ts: string; label: string; verdict: "PASS" | "REVISE" | "UNKNOWN"; file: string; }
interface Usage { weekCostUsd: number; weekCalls: number; weekInput: number; weekOutput: number; totalCostUsd: number; totalCalls: number; weekStart: string; }

export async function renderDashboard(): Promise<void> {
  const root = document.getElementById("dash-root");
  if (!root) return;
  root.replaceChildren();

  try {
    const [runsR, tasksR, gateR, usageR] = await Promise.all([
      fetch("/api/runs"), fetch("/api/tasks"), fetch("/api/gate"), fetch("/api/usage"),
    ]);
    const { runs } = (await runsR.json()) as { runs: Run[] };
    const { tasks } = (await tasksR.json()) as { tasks: Task[] };
    const { gate } = (await gateR.json()) as { gate: Gate[] };
    const { usage } = (await usageR.json()) as { usage: Usage };

    // (1) stat cards
    const statRow = el("div", "stat-row");

    const doneN = tasks.filter((t) => t.status === "done").length;
    const revN = tasks.filter((t) => t.status === "needs-review").length;
    const pendN = tasks.filter((t) => t.status === "pending").length;
    const cTasks = el("div", "stat-card");
    cTasks.appendChild(el("div", "stat-label", "タスク"));
    cTasks.appendChild(el("div", "stat-value", String(tasks.length)));
    cTasks.appendChild(el("div", "stat-sub", `done ${doneN} ・ review ${revN} ・ pending ${pendN}`));
    statRow.appendChild(cTasks);

    const latest = runs.length ? runs[0] : null;
    const cRun = el("div", "stat-card");
    cRun.appendChild(el("div", "stat-label", "直近走行"));
    cRun.appendChild(el("div", "stat-value", latest ? `done=${latest.done} / review=${latest.needsReview}` : "—"));
    statRow.appendChild(cRun);

    const pass = gate.filter((g) => g.verdict === "PASS").length;
    const rev = gate.filter((g) => g.verdict === "REVISE").length;
    const cGate = el("div", "stat-card");
    cGate.appendChild(el("div", "stat-label", "gate"));
    cGate.appendChild(el("div", "stat-value", `PASS ${pass} / REVISE ${rev}`));
    statRow.appendChild(cGate);

    // 燃費（北極星の可視化）: 今週の Claude gate 消費
    const cFuel = el("div", "stat-card");
    cFuel.appendChild(el("div", "stat-label", "燃費（今週）"));
    cFuel.appendChild(el("div", "stat-value", `$${(usage?.weekCostUsd ?? 0).toFixed(2)}`));
    cFuel.appendChild(el("div", "stat-sub", `${usage?.weekCalls ?? 0}回 ・ 累計 $${(usage?.totalCostUsd ?? 0).toFixed(2)}`));
    statRow.appendChild(cFuel);

    root.appendChild(statRow);

    // (2) run history
    const runSec = el("section");
    runSec.appendChild(el("h3", undefined, "走行履歴"));
    const table = el("table", "dash-table");
    const hr = el("tr");
    ["ts", "done", "needs-review", "skip"].forEach((h) => hr.appendChild(el("th", undefined, h)));
    table.appendChild(hr);
    runs.forEach((r) => {
      const row = el("tr");
      const t = r.ts;
      const nice = `${t.slice(4, 6)}/${t.slice(6, 8)} ${t.slice(9, 11)}:${t.slice(11, 13)}`;
      row.appendChild(el("td", undefined, nice));
      row.appendChild(el("td", undefined, String(r.done)));
      row.appendChild(el("td", undefined, String(r.needsReview)));
      row.appendChild(el("td", undefined, String(r.skip)));
      table.appendChild(row);
    });
    runSec.appendChild(table);
    root.appendChild(runSec);

    // (3) tasks
    const taskSec = el("section");
    taskSec.appendChild(el("h3", undefined, "タスク"));
    tasks.forEach((tk) => {
      const trow = el("div", "task-row");
      trow.appendChild(el("span", `dot dot-${tk.status}`));
      trow.appendChild(el("span", "task-id", tk.id));
      trow.appendChild(el("span", "task-target", tk.target));
      taskSec.appendChild(trow);
    });
    root.appendChild(taskSec);
  } catch {
    root.replaceChildren(el("div", "dash-error", "ダッシュボードの取得に失敗しました"));
  }
}
