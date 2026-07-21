import { renderMarkdown } from "./markdown";

interface Task { id: string; file: string; target: string; instruction: string; status: "pending" | "done" | "needs-review" }

export async function renderTasksView(): Promise<void> {
  const container = document.getElementById("tasks-list");
  if (!container) return;
  container.replaceChildren();

  try {
    const [modelsR, tasksR] = await Promise.all([
      fetch("/api/models"),
      fetch("/api/tasks")
    ]);
    const { models } = (await modelsR.json()) as { models: string[] };
    const { tasks } = (await tasksR.json()) as { tasks: Task[] };

    const modelSelect = el("select", "task-model") as HTMLSelectElement;
    models.forEach(model => {
      const option = el("option", undefined, model) as HTMLOptionElement;
      option.value = model;
      modelSelect.appendChild(option);
    });
    container.appendChild(modelSelect);

    tasks.forEach(task => {
      const row = el("div", "task-row");
      row.appendChild(el("span", `dot dot-${task.status}`));
      row.appendChild(el("span", "task-id", task.id));
      row.appendChild(el("span", "task-target", task.target));
      row.addEventListener("click", () => renderTaskDetail(task, modelSelect));
      container.appendChild(row);
    });

    const detailPanel = el("div", "task-detail");
    container.appendChild(detailPanel);
  } catch {
    container.replaceChildren(el("div", "dash-error", "タスクの取得に失敗しました"));
  }
}

function renderTaskDetail(task: Task, modelSelect: HTMLSelectElement): void {
  const detailPanel = document.querySelector(".task-detail") as HTMLElement;
  if (!detailPanel) return;

  detailPanel.replaceChildren();
  detailPanel.appendChild(el("pre", "task-instruction", task.instruction));
  detailPanel.appendChild(el("button", "btn-run", "▶ 7bに投げる"));

  const replyContainer = el("div", "task-reply bubble");
  detailPanel.appendChild(replyContainer);

  const runButton = detailPanel.querySelector(".btn-run") as HTMLButtonElement;
  runButton.addEventListener("click", async () => {
    runButton.disabled = true;
    replyContainer.replaceChildren(el("div", "task-reply-loading", "7bが考えています…"));
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: modelSelect.value, prompt: task.instruction })
      });
      const data = (await response.json()) as { reply?: string; error?: string };
      if (!response.ok || data.error) {
        replyContainer.replaceChildren(el("div", "dash-error", data.error ?? `HTTP ${response.status}`));
      } else {
        replyContainer.innerHTML = renderMarkdown(data.reply ?? "");
      }
    } catch {
      replyContainer.replaceChildren(el("div", "dash-error", "リクエストに失敗しました"));
    } finally {
      runButton.disabled = false;
    }
  });
}

function el(tag: string, className?: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}
