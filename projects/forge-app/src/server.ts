import index from "../public/index.html";
import { listModels, chat, type ChatMessage } from "./ollama";
import { addTurn, listSessions, listTurns, deleteSession, newSessionId } from "./db";
import { listTasks, listRuns, listGateLogs, readUsage } from "./bridge";
import { buildSystemPrompt } from "./project-context";

Bun.serve({
  port: 3000,
  routes: {
    "/": index,
    "/api/models": {
      GET: async () => {
        try {
          return Response.json({ models: await listModels() });
        } catch (err) {
          return Response.json({ error: String(err) }, { status: 500 });
        }
      },
    },
    "/api/chat": {
      POST: async (req) => {
        try {
          const { model, prompt, sessionId } = await req.json();
          // sessionId 未指定なら新規スレッド。既存なら過去ターンを文脈として渡す（=モデルが会話を覚える）。
          const sid = typeof sessionId === "string" && sessionId ? sessionId : newSessionId();
          const prior = listTurns(sid);
          const messages: ChatMessage[] = [
            { role: "system", content: buildSystemPrompt() },
            ...prior.flatMap((t): ChatMessage[] => [
              { role: "user", content: t.prompt },
              { role: "assistant", content: t.reply },
            ]),
            { role: "user", content: prompt },
          ];
          const reply = await chat(model, messages);
          addTurn(sid, model, prompt, reply);
          return Response.json({ reply, sessionId: sid });
        } catch (err) {
          return Response.json({ error: String(err) }, { status: 500 });
        }
      },
    },
    "/api/sessions": {
      GET: () => {
        try {
          return Response.json({ sessions: listSessions() });
        } catch (err) {
          return Response.json({ error: String(err) }, { status: 500 });
        }
      },
    },
    "/api/sessions/:id": {
      GET: (req) => {
        try {
          const id = (req.params as { id: string }).id;
          return Response.json({ turns: listTurns(id) });
        } catch (err) {
          return Response.json({ error: String(err) }, { status: 500 });
        }
      },
      DELETE: (req) => {
        try {
          const id = (req.params as { id: string }).id;
          return Response.json({ deleted: deleteSession(id) });
        } catch (err) {
          return Response.json({ error: String(err) }, { status: 500 });
        }
      },
    },
    "/api/tasks": {
      GET: () => {
        try {
          return Response.json({ tasks: listTasks() });
        } catch (err) {
          return Response.json({ error: String(err) }, { status: 500 });
        }
      },
    },
    "/api/runs": {
      GET: () => {
        try {
          return Response.json({ runs: listRuns() });
        } catch (err) {
          return Response.json({ error: String(err) }, { status: 500 });
        }
      },
    },
    "/api/gate": {
      GET: () => {
        try {
          return Response.json({ gate: listGateLogs() });
        } catch (err) {
          return Response.json({ error: String(err) }, { status: 500 });
        }
      },
    },
    "/api/usage": {
      GET: () => {
        try {
          return Response.json({ usage: readUsage() });
        } catch (err) {
          return Response.json({ error: String(err) }, { status: 500 });
        }
      },
    },
  },
});

console.log("Ollama Playground: http://localhost:3000");
