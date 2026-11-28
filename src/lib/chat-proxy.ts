import type {ReserveInvocation} from "./invocation-budget.ts";
import { chatCompletionsUrl } from "./portable.ts";

export type ChatPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string | ChatPart[] };

const MAX_TOKENS = 900;

export async function postChat(input: {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  messages: ChatMessage[];
  maxTokens?: number;
  reserve?: ReserveInvocation;
}): Promise<{ ok: true; content: string } | { ok: false; error: string }> {
  const url = chatCompletionsUrl(input.baseUrl);
  if (!url) return { ok: false, error: "The endpoint must be a public https address, not an IP or a local name." };
  if (!input.apiKey.trim()) return { ok: false, error: "Missing API key." };
  const model = input.model.trim();
  if (!model || !/^[A-Za-z0-9._:@/-]+$/.test(model)) return { ok: false, error: "That model id is not usable." };

  const reasoning = /^(?:gpt-5(?:[.-]|$)|o[134](?:[.-]|$))/i.test(model);
  const body = {
    model,
    ...(reasoning ? {max_completion_tokens: input.maxTokens ?? MAX_TOKENS} : {temperature: Math.min(1.2, Math.max(0, input.temperature)),max_tokens: input.maxTokens ?? MAX_TOKENS}),
    messages: input.messages,
  };

  if(input.reserve&&!input.reserve())return {ok:false,error:"Model HTTP attempt limit reached."};
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(60000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${input.apiKey.trim()}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: "The endpoint did not answer. Check CORS, connectivity and the base URL." };
  }
  if (response.status >= 300 && response.status < 400) {
    return { ok: false, error: "The endpoint tried to redirect. That is refused." };
  }
  if (!response.ok) {
    const detail = redact(await response.text().catch(() => "")).replaceAll(input.apiKey, "[redacted]").slice(0, 180);
    if (response.status === 400 && /max_tokens|max_completion_tokens|temperature/i.test(detail)) {
      return postChatWith(url, input.apiKey, { ...body, temperature: undefined, max_tokens: undefined, max_completion_tokens: input.maxTokens ?? MAX_TOKENS },input.reserve);
    }
    return { ok: false, error: `The endpoint returned ${response.status}${detail ? `: ${detail}` : "."}` };
  }
  return readContent(response);
}

async function postChatWith(
  url: string,
  apiKey: string,
  body: Record<string, unknown>,
  reserve?: ReserveInvocation,
): Promise<{ ok: true; content: string } | { ok: false; error: string }> {
  if(reserve&&!reserve())return {ok:false,error:"Model HTTP attempt limit reached."};
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(60000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: "The endpoint did not answer. Check CORS, connectivity and the base URL." };
  }
  if (!response.ok) {
    const detail = redact(await response.text().catch(() => "")).replaceAll(apiKey, "[redacted]").slice(0, 180);
    return { ok: false, error: `The endpoint returned ${response.status}${detail ? `: ${detail}` : "."}` };
  }
  return readContent(response);
}

async function readContent(response: Response): Promise<{ ok: true; content: string } | { ok: false; error: string }> {
  const json = (await response.json().catch(() => null)) as {
    choices?: { message?: { content?: unknown } }[];
  } | null;
  const content = json?.choices?.[0]?.message?.content;
  const text = typeof content === "string" ? content : contentParts(content);
  if (!text.trim()) return { ok: false, error: "The endpoint returned an empty reply." };
  return { ok: true, content: text };
}

function contentParts(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
      return "";
    })
    .join("")
    .trim();
}

function redact(value: string): string {
  return value.replace(/sk-[A-Za-z0-9_-]+/g, "sk-…").replace(/Bearer\s+\S+/gi, "Bearer …");
}
