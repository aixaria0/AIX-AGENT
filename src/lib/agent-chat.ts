import type { ChatMessage, ChatPart } from "./chat-proxy.ts";

type Incoming = {
  link: "builtin" | "yours";
  baseUrl: string;
  model: string;
  apiKey: string;
  temperature: number;
  system: string;
  search: boolean;
  messages: { role: "user" | "assistant"; content: string }[];
  attachments?: { name: string; text: string }[];
  images?: { name: string; dataUrl: string }[];
};

export async function openSources({data}: {data:{text:string;search:boolean;files?:{name:string;text:string}[]}}) {
    const { gatherSources } = await import("./sources.ts");
    const { prefetchTools } = await import("./tools.ts");
    const text = typeof data.text === "string" ? data.text.slice(0, 4000) : "";
    const files = cleanAttachments(data.files);
    const fileBlock = files.map((file) => `File ${file.name}\n${file.text}`).join("\n\n");
    const opened = await gatherSources(text, data.search === true);
    const exact = prefetchTools(text);
    return { extra: [fileBlock, opened, exact].filter(Boolean).join("\n\n").slice(0, 24000) };
}

export async function completeAgent({data}:{data:Incoming}):Promise<ModelResult> {
    const { postChat } = await import("./chat-proxy.ts");
    const { chatCompletionsUrl } = await import("./portable.ts");
    const { gatherSources } = await import("./sources.ts");
    const { prefetchTools } = await import("./tools.ts");
    const messages = sanitize(data);
    if (!messages) return { ok: false as const, error: "That message is too long, or empty." };
    const temperature = Number.isFinite(data.temperature) ? data.temperature : 0.6;
    const attachments = cleanAttachments(data.attachments);
    const images = cleanImages(data.images);
    const last = messages[messages.length - 1];
    const userText = typeof last.content === "string" ? last.content : "";
    const search = data.search === true;
    const fileBlock = attachments.map((file) => `File ${file.name}\n${file.text}`).join("\n\n");
    const opened = await gatherSources(userText, search);
    const exact = prefetchTools(userText);
    const extra = [fileBlock, opened, exact].filter(Boolean).join("\n\n");
    if (extra) last.content = `${userText}\n\n${extra}`.slice(0, 28000);
    if (images.length) {
      const text = typeof last.content === "string" ? last.content : userText;
      const parts: ChatPart[] = [{ type: "text", text }, ...images.map((image) => ({ type: "image_url" as const, image_url: { url: image.dataUrl } }))];
      last.content = parts;
    }

    const baseUrl = typeof data.baseUrl === "string" ? data.baseUrl : "";
    if (!chatCompletionsUrl(baseUrl)) {
      return { ok: false as const, error: "Use a public https endpoint, or a model on this device (http://127.0.0.1)." };
    }
    const apiKey = typeof data.apiKey === "string" ? data.apiKey.trim() : "";
    if (apiKey.length < 8 || apiKey.length > 400 || /[\r\n]/.test(apiKey)) {
      return { ok: false as const, error: "The key does not look usable. It is not stored." };
    }
    const model = typeof data.model === "string" ? data.model : "";
    return maybeTools(
      await postChat({ baseUrl, apiKey, model, temperature, messages }),
      messages,
      (next) => postChat({ baseUrl, apiKey, model, temperature, messages: next }),
    );
}

type ModelResult = { ok: true; content: string } | { ok: false; error: string };

async function maybeTools(first: ModelResult, messages: ChatMessage[], again: (next: ChatMessage[]) => Promise<ModelResult>): Promise<ModelResult> {
  if (!first.ok) return first;
  const { parseReply } = await import("./portable.ts");
  const { runNeeds } = await import("./tools.ts");
  const parsed = parseReply(first.content);
  if (parsed.need.length === 0) return first;
  const toolText = runNeeds(parsed.need);
  const follow: ChatMessage[] = [
    ...messages.map((message) => ({
      role: message.role,
      content:
        typeof message.content === "string"
          ? message.content
          : message.content.map((part) => (part.type === "text" ? part.text : "[image]")).join("\n"),
    })),
    { role: "assistant", content: first.content.slice(0, 4000) },
    { role: "user", content: `Tool results, already computed. Use them. need must be empty.\n${toolText}` },
  ];
  const second = await again(follow);
  if (second.ok) return second;
  return { ok: true, content: JSON.stringify({ say: toolText, need: [], add: [], resolve: [], concepts: [], links: [] }) };
}

function sanitize(data: Incoming): ChatMessage[] | null {
  const system = typeof data.system === "string" ? data.system.trim().slice(0, 8000) : "";
  if (!system) return null;
  if (!Array.isArray(data.messages) || data.messages.length === 0 || data.messages.length > 16) return null;
  const history: ChatMessage[] = [{ role: "system", content: system }];
  for (const message of data.messages) {
    if (!message || (message.role !== "user" && message.role !== "assistant")) return null;
    const content = typeof message.content === "string" ? message.content.trim() : "";
    if (!content || content.length > 4000) return null;
    history.push({ role: message.role, content });
  }
  if (history[history.length - 1]?.role !== "user") return null;
  return history;
}

function cleanAttachments(raw: unknown): { name: string; text: string }[] {
  if (!Array.isArray(raw)) return [];
  const files: { name: string; text: string }[] = [];
  for (const item of raw.slice(0, 4)) {
    if (!item || typeof item !== "object") continue;
    const row = item as { name?: unknown; text?: unknown };
    const text = typeof row.text === "string" ? row.text.slice(0, 30000).trim() : "";
    if (!text) continue;
    const name = typeof row.name === "string" && row.name.trim() ? row.name.replace(/[\r\n]/g, " ").slice(0, 80) : "file";
    files.push({ name, text });
  }
  return files;
}

function cleanImages(raw: unknown): { name: string; dataUrl: string }[] {
  if (!Array.isArray(raw)) return [];
  const images: { name: string; dataUrl: string }[] = [];
  for (const item of raw.slice(0, 2)) {
    if (!item || typeof item !== "object") continue;
    const row = item as { name?: unknown; dataUrl?: unknown };
    const dataUrl = typeof row.dataUrl === "string" ? row.dataUrl : "";
    if (!/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(dataUrl)) continue;
    if (dataUrl.length > 1_800_000) continue;
    const name = typeof row.name === "string" && row.name.trim() ? row.name.replace(/[\r\n]/g, " ").slice(0, 80) : "image";
    images.push({ name, dataUrl });
  }
  return images;
}
