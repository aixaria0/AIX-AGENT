const TEXT_CAP = 24_000;

export async function readUpload(name: string, bytes: Uint8Array): Promise<{ text: string } | { error: string }> {
  try {
    if (bytes.length === 0) return { error: `${name} is empty` };
    if (isPdf(bytes)) {
      const text = (await pdfText(bytes)).replace(/\s+/g, " ").trim();
      if (text.length < 8) return { error: `${name}: no text in this PDF. A scan needs a screenshot.` };
      return { text: text.slice(0, TEXT_CAP) };
    }
    if (isZip(bytes)) {
      const text = (await zipText(bytes)).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
      if (text.length < 2) return { error: `${name}: no text in that document` };
      return { text: text.slice(0, TEXT_CAP) };
    }
    const decoded = decodeText(bytes);
    if (!decoded.trim()) return { error: `${name}: no readable text` };
    if (isMostlyBinary(decoded)) return { error: `${name}: no readable text. Try PDF, Word, Markdown, JSON, or plain text.` };
    const ext = extension(name);
    const text = ext === "html" || ext === "htm" || /^\s*<!doctype html|<html[\s>]/i.test(decoded.slice(0, 400))
      ? htmlToPlain(decoded)
      : ext === "rtf" || decoded.startsWith("{\\rtf")
        ? rtfToPlain(decoded)
        : decoded;
    const clean = text.replace(/\u0000/g, "").trim();
    if (!clean) return { error: `${name}: no readable text` };
    return { text: clean.slice(0, TEXT_CAP) };
  } catch {
    return { error: `${name} could not be read` };
  }
}

function extension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
}

function isPdf(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}

function isZip(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07);
}

function decodeText(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  const sample = Math.min(bytes.length, 80);
  let zeros = 0;
  for (let i = 1; i < sample; i += 2) if (bytes[i] === 0) zeros += 1;
  if (sample > 8 && zeros > sample / 3) return new TextDecoder("utf-16le").decode(bytes);
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

function isMostlyBinary(text: string): boolean {
  const n = Math.min(text.length, 2000);
  if (n === 0) return true;
  let odd = 0;
  for (let i = 0; i < n; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 0 || (code < 9) || (code > 13 && code < 32)) odd += 1;
  }
  return odd / n > 0.08;
}

function htmlToPlain(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&/gi, "&")
    .replace(/</gi, "<")
    .replace(/>/gi, ">")
    .replace(/"/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function rtfToPlain(value: string): string {
  return value
    .replace(/\\par[d]?/g, "\n")
    .replace(/\\'[0-9a-fA-F]{2}/g, (hex) => String.fromCharCode(Number.parseInt(hex.slice(2), 16)))
    .replace(/\\[a-z]+-?\d* ?/gi, "")
    .replace(/[{}]/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  const source = new TextDecoder("latin1").decode(bytes);
  const parts: string[] = [];
  let cursor = 0;
  while (cursor < source.length) {
    const at = source.indexOf("stream", cursor);
    if (at < 0) break;
    let start = at + 6;
    if (source[start] === "\r") start += 1;
    if (source[start] === "\n") start += 1;
    const end = source.indexOf("endstream", start);
    if (end < 0) break;
    const dict = source.slice(Math.max(0, at - 240), at);
    const raw = copyBytes(bytes.slice(start, end));
    const decoded = /FlateDecode/.test(dict) ? await inflatePdf(raw) : raw;
    parts.push(stringsFromPdf(new TextDecoder("latin1").decode(decoded)));
    cursor = end + 9;
  }
  parts.push(stringsFromPdf(source));
  return parts.join(" ");
}

function stringsFromPdf(content: string): string {
  const found: string[] = [];
  for (const match of content.matchAll(/\((?:\\.|[^\\)]){1,400}\)/g)) {
    const text = unescapePdf(match[0].slice(1, -1)).trim();
    if (text && /[\p{L}\p{N}]/u.test(text)) found.push(text);
  }
  return found.join(" ");
}

function unescapePdf(value: string): string {
  return value
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\")
    .replace(/\\([0-7]{1,3})/g, (_, octal: string) => String.fromCharCode(Number.parseInt(octal, 8)));
}

async function inflatePdf(raw: Uint8Array): Promise<Uint8Array> {
  try {
    return await inflate(raw, "deflate");
  } catch {
    return inflate(raw, "deflate-raw");
  }
}

async function inflate(raw: Uint8Array, format: "deflate" | "deflate-raw"): Promise<Uint8Array> {
  const stream = new Blob([copyBytes(raw)]).stream().pipeThrough(new DecompressionStream(format));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function copyBytes(raw: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new ArrayBuffer(raw.byteLength);
  new Uint8Array(copy).set(raw);
  return new Uint8Array(copy);
}

async function zipText(bytes: Uint8Array): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts: string[] = [];
  let offset = 0;
  while (offset + 30 < bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const method = view.getUint16(offset + 8, true);
    const size = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const name = new TextDecoder().decode(bytes.slice(offset + 30, offset + 30 + nameLen));
    const dataAt = offset + 30 + nameLen + extraLen;
    const data = bytes.slice(dataAt, dataAt + size);
    offset = dataAt + size;
    if (!/word\/document\.xml|word\/header\d*\.xml|word\/footer\d*\.xml|content\.xml|xl\/sharedStrings\.xml/i.test(name)) continue;
    let xml = "";
    if (method === 0) xml = new TextDecoder().decode(data);
    else if (method === 8) xml = new TextDecoder().decode(await inflate(data, "deflate-raw"));
    else continue;
    parts.push(htmlToPlain(xml.replace(/<w:p[ >]/g, "\n").replace(/<w:tab\/>/g, " ")));
  }
  return parts.join("\n");
}
