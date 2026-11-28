import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readUpload } from "./read-file.ts";

const utf8 = (value: string) => new TextEncoder().encode(value);

describe("readUpload", () => {
  it("reads json and markdown as text", async () => {
    const json = await readUpload("notes.json", utf8('{"title":"Damavand","n":2}'));
    assert.equal("text" in json && json.text.includes("Damavand"), true);
    const md = await readUpload("chapter.md", utf8("# Fractures\n\nA quiet line."));
    assert.equal("text" in md && md.text.includes("quiet line"), true);
  });

  it("reads utf-16 json instead of treating it as binary", async () => {
    const bytes = new Uint8Array(utf8('{"ok":true}').length * 2);
    const source = utf8('{"ok":true}');
    for (let i = 0; i < source.length; i += 1) bytes[i * 2] = source[i];
    const read = await readUpload("wide.json", bytes);
    assert.equal("text" in read && read.text.includes("ok"), true);
  });

  it("pulls text out of a simple pdf", async () => {
    const body = "BT (Hello from the pdf) Tj ET";
    const pdf = `%PDF-1.1\n1 0 obj<</Length ${body.length}>>stream\n${body}\nendstream\nendobj\n%%EOF`;
    const read = await readUpload("page.pdf", utf8(pdf));
    assert.equal("text" in read && read.text.includes("Hello from the pdf"), true);
  });

  it("pulls text out of a stored docx", async () => {
    const xml = "<w:document><w:p><w:t>From the document</w:t></w:p></w:document>";
    const name = "word/document.xml";
    const xmlBytes = utf8(xml);
    const nameBytes = utf8(name);
    const local = new Uint8Array(30 + nameBytes.length + xmlBytes.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(8, 0, true);
    view.setUint32(18, xmlBytes.length, true);
    view.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(xmlBytes, 30 + nameBytes.length);
    const read = await readUpload("note.docx", local);
    assert.equal("text" in read && read.text.includes("From the document"), true);
  });
});
