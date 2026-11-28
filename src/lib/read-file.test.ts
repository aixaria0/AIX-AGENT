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

function storedEntries(entries:Record<string,string>){
  const parts=Object.entries(entries).map(([name,value])=>{
    const n=utf8(name),v=utf8(value);const p=new Uint8Array(30+n.length+v.length);const d=new DataView(p.buffer);
    d.setUint32(0,0x04034b50,true);d.setUint32(18,v.length,true);d.setUint32(22,v.length,true);d.setUint16(26,n.length,true);
    p.set(n,30);p.set(v,30+n.length);return p;
  });
  const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;for(const p of parts){out.set(p,at);at+=p.length}return out;
}
it("extracts spreadsheet cells, shared strings and formulas",async()=>{
 const r=await readUpload("book.xlsx",storedEntries({"xl/sharedStrings.xml":"<sst><si><t>Revenue</t></si></sst>","xl/worksheets/sheet1.xml":'<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><f>1+2</f><v>3</v></c></row></sheetData></worksheet>'}));
 assert("text" in r);assert.match(r.text,/A1=Revenue/);assert.match(r.text,/B1=3 \[formula: 1\+2\]/);
});
it("extracts slides and text members in source archives",async()=>{
 const slides=await readUpload("slides.pptx",storedEntries({"ppt/slides/slide1.xml":"<p:sld><a:t>Slide evidence</a:t></p:sld>"}));
 const archive=await readUpload("project.zip",storedEntries({"src/main.rs":"fn main() {}","README.md":"# Example"}));
 assert("text" in slides);assert.match(slides.text,/Slide evidence/);
 assert("text" in archive);assert.match(archive.text,/fn main/);assert.match(archive.text,/# Example/);
});
it("reads CSV, YAML, XML, logs and flags unsupported binary content",async()=>{
 for(const name of ["table.csv","config.yaml","data.xml","notes.txt","service.log","script.py"]){
  const r=await readUpload(name,utf8("sample content"));assert("text" in r);assert.equal(r.text,"sample content");
 }
 const binary=await readUpload("unknown.bin",new Uint8Array(100).fill(1));assert("error" in binary);
});
