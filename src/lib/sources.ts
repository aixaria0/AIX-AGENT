
const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;

export function extractUrls(text: string): string[] {
  const found = text.match(URL_RE) ?? [];
  const urls: string[] = [];
  for (const raw of found) {
    const href = publicHttpUrl(raw.replace(/[.,;:!?)]+$/, ""));
    if (href && !urls.includes(href)) urls.push(href);
    if (urls.length >= 3) break;
  }
  return urls;
}

export function publicHttpUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase().replace(/\.+$/, "");
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) {
    return null;
  }
  if (/^\d+$/.test(host)) return null;
  if (/^[0-9.]+$/.test(host) || host.includes(":") || !host.includes(".")) return null;
  url.hash = "";
  return url.toString();
}

export function isPrivateAddress(address: string): boolean {
  const ip = address.toLowerCase();
  if (ip === "::1" || ip === "0.0.0.0") return true;
  if (ip.startsWith("fe80:") || ip.startsWith("fc") || ip.startsWith("fd")) return true;
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  const parts = v4.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

export function htmlToText(html: string): string {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "";
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&/gi, "&")
    .replace(/</gi, "<")
    .replace(/>/gi, ">")
    .replace(/"/gi, '"')
    .replace(/&#39;|'/gi, "'");
  const text = decodeNumeric(body).replace(/\s+/g, " ").trim();
  const heading = decodeNumeric(title).replace(/\s+/g, " ").trim();
  const combined = heading ? `${heading}\n${text}` : text;
  return combined.slice(0, 8000);
}

function decodeNumeric(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, n) => safeChar(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => safeChar(Number.parseInt(n, 16)));
}

function safeChar(code: number): string {
  if (!Number.isFinite(code) || code < 32 || code > 0x10ffff) return " ";
  return String.fromCodePoint(code);
}

export async function openPage(raw: string): Promise<string> {
  const href = publicHttpUrl(raw);
  if (!href) return "Link rejected: use a public HTTPS URL.";
  try {
    const response = await fetch(href, {credentials:"omit", redirect:"error", signal:AbortSignal.timeout(8000)});
    if (!response.ok) return "Could not open " + href + ": HTTP " + response.status;
    const reader = response.body?.getReader();
    if (!reader) return "No readable body: " + href;
    const decoder = new TextDecoder(); let value = ""; let total = 0;
    try { while (total < 350000) { const next = await reader.read(); if (next.done) break; total += next.value.byteLength; value += decoder.decode(next.value.slice(0, Math.max(0, 350000-(total-next.value.byteLength))), {stream:true}); } }
    finally { await reader.cancel().catch(()=>{}); }
    return "Page " + href + "\n" + htmlToText(value);
  } catch { return "Could not open " + href + ": browser CORS, redirect or network restriction. Attach the text instead."; }
}
export async function searchWeb(query: string): Promise<string> {
  const q = query.trim().slice(0,180);
  if (!q) return "";
  try {
    const response = await fetch("https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=3&srsearch="+encodeURIComponent(q),{credentials:"omit",signal:AbortSignal.timeout(8000)});
    if(!response.ok) throw Error("Search unavailable");
    const data = await response.json() as {query?:{search?:{title:string;snippet:string}[]}};
    const hits = data.query?.search ?? [];
    return hits.length ? "Wikipedia search:\n"+hits.map(h=>h.title+" — "+h.snippet.replace(/<[^>]+>/g,"")+"\nhttps://en.wikipedia.org/wiki/"+encodeURIComponent(h.title.replace(/ /g,"_"))).join("\n") : "Wikipedia returned no results.";
  } catch { return "Wikipedia search failed (network or browser restriction)."; }
}
export async function gatherSources(text: string, search: boolean): Promise<string> {
  const blocks: string[] = [];
  const pages = await Promise.all(extractUrls(text).map((url) => openPage(url)));
  blocks.push(...pages);
  if (search) {
    const query = text.replace(URL_RE, " ").replace(/\s+/g, " ").trim();
    const found = await searchWeb(query);
    if (found) blocks.push(found);
  }
  if (blocks.length === 0) return "";
  return `\n\nSources opened for this turn:\n${blocks.join("\n\n")}`.slice(0, 24000);
}
