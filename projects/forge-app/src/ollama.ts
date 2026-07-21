const BASE = "http://localhost:11434";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function listModels(): Promise<string[]> {
  const response = await fetch(`${BASE}/api/tags`);
  if (!response.ok) {
    throw new Error(`Failed to list models: ${response.statusText}`);
  }
  const data = await response.json();
  return data.models.map((model: { name: string }) => model.name);
}

export async function chat(model: string, messages: ChatMessage[], numCtx = 16384): Promise<string> {
  // system プロンプト＋マルチターン履歴が入るので既定2048では溢れる。実測で全量GPUに載る 16384 に。
  const body = JSON.stringify({ model, messages, stream: false, options: { num_ctx: numCtx } });
  const response = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  if (!response.ok) {
    throw new Error(`Failed to chat: ${response.statusText}`);
  }
  const data = await response.json();
  return data.message.content;
}
