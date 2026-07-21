import { renderDashboard } from "./dashboard";
import { renderTasksView } from "./tasks-view";
import { renderMarkdown } from "./markdown";

interface SessionItem {
    sessionId: string;
    title: string;
    model: string;
    lastTs: string;
    turns: number;
}

interface Turn {
    id: number;
    ts: string;
    model: string;
    prompt: string;
    reply: string;
    session_id: string;
}

type MsgType = "user" | "assistant" | "error";

// いま開いているセッション（スレッド）。null = 新規チャット（送信で採番される）。
let currentSessionId: string | null = null;

const modelSelect = document.getElementById("model") as HTMLSelectElement;
const logDiv = document.getElementById("log") as HTMLDivElement;
const promptInput = document.getElementById("prompt") as HTMLTextAreaElement;
const sendBtn = document.getElementById("send") as HTMLButtonElement;
const historyDiv = document.getElementById("history") as HTMLDivElement;
const histPane = document.getElementById("hist-pane") as HTMLElement;
const histToggle = document.getElementById("hist-toggle") as HTMLButtonElement;
const newChatBtn = document.getElementById("new-chat") as HTMLButtonElement;

// 履歴ペインの開閉。狭い画面では会話にかぶさるドロワーなので既定で折り畳む。
histToggle.addEventListener("click", () => histPane.classList.toggle("collapsed"));
if (window.innerWidth <= 720) histPane.classList.add("collapsed");

// 新しいチャット（セッションをリセット）
newChatBtn.addEventListener("click", startNewChat);

// 会話を中央寄せするための内側カラム
const logInner = document.createElement("div");
logInner.className = "log-inner";
logDiv.appendChild(logInner);

document.addEventListener("DOMContentLoaded", async () => {
    try {
        const res = await fetch("/api/models");
        const data = (await res.json()) as { models: string[] };
        modelSelect.replaceChildren();
        data.models.forEach((model) => {
            const option = document.createElement("option");
            option.value = model;
            option.textContent = model;
            modelSelect.appendChild(option);
        });
    } catch {
        // モデル取得に失敗してもUIは出す
    }
    showEmptyState();
    refreshSessions();
});

sendBtn.addEventListener("click", sendChat);

// Enterで送信 / Shift+Enterで改行。日本語IME変換中のEnterは送信しない。
promptInput.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        sendChat();
    }
});

// 入力量に応じてテキストエリアを伸縮
promptInput.addEventListener("input", autoResize);

function autoResize() {
    promptInput.style.height = "auto";
    promptInput.style.height = Math.min(promptInput.scrollHeight, 200) + "px";
}

function showEmptyState() {
    logInner.replaceChildren();
    const wrap = document.createElement("div");
    wrap.className = "empty-state";
    const logo = document.createElement("div");
    logo.className = "logo";
    logo.textContent = "✳";
    const h1 = document.createElement("h1");
    h1.textContent = "何について話しましょうか？";
    const p = document.createElement("p");
    p.textContent = "ローカルの Ollama モデルとチャットできます。";
    wrap.appendChild(logo);
    wrap.appendChild(h1);
    wrap.appendChild(p);
    logInner.appendChild(wrap);
}

function clearEmptyState() {
    const empty = logInner.querySelector(".empty-state");
    if (empty) empty.remove();
}

// メッセージ行を追加し、本文の bubble 要素を返す（思考中→応答の差し替えに使う）
function appendMessage(type: MsgType, text: string): HTMLDivElement {
    clearEmptyState();
    const row = document.createElement("div");
    row.className = `msg-row ${type}`;

    if (type !== "user") {
        const avatar = document.createElement("div");
        avatar.className = "avatar";
        avatar.textContent = type === "error" ? "!" : "✳";
        row.appendChild(avatar);
    }

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    // アシスタント応答のみ Markdown 描画（パーサ側でエスケープ済み＝XSS安全）。user/error は素のテキスト。
    if (type === "assistant" && text) bubble.innerHTML = renderMarkdown(text);
    else bubble.textContent = text;
    row.appendChild(bubble);

    logInner.appendChild(row);
    return bubble;
}

function scrollToBottom() {
    logDiv.scrollTop = logDiv.scrollHeight;
}

async function sendChat() {
    const model = modelSelect.value.trim();
    const prompt = promptInput.value.trim();
    if (!model || !prompt) return;

    appendMessage("user", prompt);
    promptInput.value = "";
    autoResize();
    scrollToBottom();
    sendBtn.disabled = true;

    // 思考中インジケータ
    const bubble = appendMessage("assistant", "");
    bubble.classList.add("thinking");
    for (let i = 0; i < 3; i++) {
        const dot = document.createElement("span");
        dot.className = "dot";
        bubble.appendChild(dot);
    }
    scrollToBottom();

    try {
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ model, prompt, sessionId: currentSessionId }),
        });
        if (!response.ok) throw new Error("HTTP error " + response.status);
        const data = (await response.json()) as { reply?: string; error?: string; sessionId?: string };
        if (data.error) throw new Error(data.error);

        // 新規チャットならサーバが採番した sessionId を以後のターンに引き継ぐ
        if (data.sessionId) currentSessionId = data.sessionId;

        bubble.classList.remove("thinking");
        bubble.innerHTML = renderMarkdown(data.reply ?? "");
    } catch (error) {
        const row = bubble.parentElement as HTMLDivElement;
        row.className = "msg-row error";
        const avatar = row.querySelector(".avatar");
        if (avatar) avatar.textContent = "!";
        bubble.classList.remove("thinking");
        bubble.textContent = error instanceof Error ? error.message : String(error);
    } finally {
        sendBtn.disabled = false;
        scrollToBottom();
        refreshSessions();
        promptInput.focus();
    }
}

// 新しいチャットを始める（セッションをリセット）
function startNewChat() {
    currentSessionId = null;
    showEmptyState();
    logDiv.scrollTop = 0;
    highlightActiveSession();
    promptInput.focus();
    if (window.innerWidth <= 720) histPane.classList.add("collapsed");
}

// セッションを削除。開いていたものを消したら新規チャットに戻す。
async function deleteSessionItem(sessionId: string) {
    try {
        await fetch(`/api/sessions/${sessionId}`, { method: "DELETE" });
        if (sessionId === currentSessionId) startNewChat();
        refreshSessions();
    } catch {
        // 削除失敗はログを汚さない
    }
}

// セッションをクリックすると、そのスレッド全体（全ターン）を復元する
async function loadSession(sessionId: string) {
    try {
        const res = await fetch(`/api/sessions/${sessionId}`);
        const data = (await res.json()) as { turns: Turn[] };
        logInner.replaceChildren();
        data.turns.forEach((t) => {
            appendMessage("user", t.prompt);
            appendMessage("assistant", t.reply);
        });
        currentSessionId = sessionId;
        highlightActiveSession();
        logDiv.scrollTop = logDiv.scrollHeight;
        if (window.innerWidth <= 720) histPane.classList.add("collapsed");
    } catch {
        // 読み込み失敗はログを汚さない
    }
}

// 一覧内で現在開いているセッションを強調
function highlightActiveSession() {
    historyDiv.querySelectorAll<HTMLElement>(".hist-item").forEach((el) => {
        el.classList.toggle("active", el.dataset.session === currentSessionId);
    });
}

async function refreshSessions() {
    try {
        const res = await fetch("/api/sessions");
        const data = (await res.json()) as { sessions: SessionItem[] };
        historyDiv.replaceChildren();

        if (data.sessions.length === 0) {
            const empty = document.createElement("div");
            empty.className = "hist-empty";
            empty.textContent = "まだ会話はありません";
            historyDiv.appendChild(empty);
            return;
        }

        data.sessions.forEach((s) => {
            const el = document.createElement("div");
            el.className = "hist-item";
            el.dataset.session = s.sessionId;

            const body = document.createElement("div");
            body.className = "hist-item-body";

            const title = document.createElement("div");
            title.className = "hist-title";
            title.textContent = s.title;

            const meta = document.createElement("div");
            meta.className = "hist-meta";
            meta.textContent = `${s.model} · ${s.turns}往復 · ${new Date(s.lastTs).toLocaleString()}`;

            body.appendChild(title);
            body.appendChild(meta);
            body.addEventListener("click", () => loadSession(s.sessionId));

            const del = document.createElement("button");
            del.className = "hist-del";
            del.textContent = "×";
            del.setAttribute("aria-label", "この会話を削除");
            del.addEventListener("click", (e) => {
                e.stopPropagation(); // 行クリック（読み込み）に伝播させない
                deleteSessionItem(s.sessionId);
            });

            el.appendChild(body);
            el.appendChild(del);
            historyDiv.appendChild(el);
        });

        highlightActiveSession();
    } catch {
        // 一覧取得の失敗はログを汚さない
    }
}

// ===== ナビ切替（コックピット3ビュー）=====
const navItems = document.querySelectorAll<HTMLElement>(".nav-item");
const views = document.querySelectorAll<HTMLElement>(".view");
navItems.forEach((item) => {
    if (!item.dataset.view) return; // テーマトグル等、ビューを持たない項目は対象外
    item.addEventListener("click", () => {
        const view = item.dataset.view;
        navItems.forEach((n) => {
            if (n.dataset.view) n.classList.toggle("active", n === item);
        });
        views.forEach((v) => v.classList.toggle("active", v.id === `view-${view}`));
        if (view === "dashboard") renderDashboard();
        if (view === "tasks") renderTasksView();
    });
});

// ===== テーマ（ライト/ダーク）切替。localStorage で永続化 =====
const themeToggle = document.getElementById("theme-toggle") as HTMLElement;
function syncThemeLabel() {
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    themeToggle.textContent = dark ? "☀ ライトモード" : "🌙 ダークモード";
}
syncThemeLabel();
themeToggle.addEventListener("click", () => {
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    if (dark) {
        document.documentElement.removeAttribute("data-theme");
        try { localStorage.setItem("theme", "light"); } catch {}
    } else {
        document.documentElement.setAttribute("data-theme", "dark");
        try { localStorage.setItem("theme", "dark"); } catch {}
    }
    syncThemeLabel();
});
