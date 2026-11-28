import { isDirectBase } from "./portable.ts";

type DirectMessage = { role: "system" | "user" | "assistant"; content: string };

export async function directComplete(input: {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  messages: DirectMessage[];
}): Promise<{ ok: true; content: string } | { ok: false; error: string }> {
  if (!isDirectBase(input.baseUrl)) return { ok: false, error: "That address is not on this device. Public models stay on https." };
  const model = input.model.trim();
  if (!model) return { ok: false, error: "Name the local model." };
  const root = input.baseUrl.trim().replace(/\/+$/, "");
  const url = root.endsWith("/chat/completions") ? root : `${root}/chat/completions`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (input.apiKey.trim()) headers.Authorization = `Bearer ${input.apiKey.trim()}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(45000),
      headers,
      body: JSON.stringify({
        model,
        temperature: Math.min(1.2, Math.max(0, input.temperature)),
        max_tokens: 900,
        messages: input.messages,
      }),
    });
  } catch {
    return {
      ok: false,
      error: "This page could not reach that model. It has to be running, and it has to allow this site.",
    };
  }
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).replace(/sk-[A-Za-z0-9_-]+/g, "sk-…").slice(0, 160);
    return { ok: false, error: `The local model returned ${response.status}${detail ? `: ${detail}` : "."}` };
  }
  const json = (await response.json().catch(() => null)) as { choices?: { message?: { content?: unknown } }[] } | null;
  const content = json?.choices?.[0]?.message?.content;
  const text = typeof content === "string" ? content : "";
  if (!text.trim()) return { ok: false, error: "The local model returned an empty reply." };
  return { ok: true, content: text };
}
