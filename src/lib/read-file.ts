const TEXT_CAP = 96_000;
const limitText=(text:string)=>text.length>TEXT_CAP?text.slice(0,TEXT_CAP)+"\n[Text extraction truncated at 96,000 characters]":text;

export async function readUpload(name: string, bytes: Uint8Array): Promise<{ text: string } | { error: string }> {
  try {
    if (bytes.length === 0) return { error: `${name} is empty` };
    if (isPdf(bytes)) {
      const text = (await pdfText(bytes)).replace(/\s+/g, " ").trim();
      if (text.length < 8) return { error: `${name}: no text in this PDF. A scan needs a screenshot.` };
      return { text: limitText(text) };
    }
    if (isZip(bytes)) {
      const text = (await zipText(bytes)).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
      if (text.length < 2) return { error: `${name}: no text in that document` };
      return { text: limitText(text) };
    }
    const decoded = decodeText(bytes);
    if (!decoded.trim()) return { error: `${name}: no readable text` };
    if (isMostlyBinary(decoded)) return { error: `${name}: unsupported binary format. Convert to text, PDF, modern Office, or an image.` };
    const ext = extension(name);
    const text = ext === "html" || ext === "htm" || /^\s*<!doctype html|<html[\s>]/i.test(decoded.slice(0, 400))
      ? htmlToPlain(decoded)
      : ext === "rtf" || decoded.startsWith("{\\rtf")
        ? rtfToPlain(decoded)
        : decoded;
    const clean = text.replace(/\u0000/g, "").trim();
    if (!clean) return { error: `${name}: no readable text` };
    return { text: limitText(clean) };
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
    if (code === 0 || code===0xfffd || (code < 9) || (code > 13 && code < 32)) odd += 1;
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
  const reader=stream.getReader();const chunks:Uint8Array[]=[];let length=0;
  try{while(true){const n=await reader.read();if(n.done)break;length+=n.value.byteLength;if(length>4_000_000)throw Error("Expanded entry too large");chunks.push(n.value)}}
  finally{await reader.cancel().catch(()=>{})}
  const out=new Uint8Array(length);let at=0;for(const chunk of chunks){out.set(chunk,at);at+=chunk.length}return out;
}

function copyBytes(raw: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new ArrayBuffer(raw.byteLength);
  new Uint8Array(copy).set(raw);
  return new Uint8Array(copy);
}

type ZipEntry={name:string;method:number;flags:number;size:number;expanded:number;offset:number};
function zipEntries(bytes:Uint8Array):ZipEntry[]{
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const entries:ZipEntry[]=[];const decoder=new TextDecoder();
 let eocd=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){if(view.getUint32(i,true)===0x06054b50){eocd=i;break}}
 if(eocd>=0){
  const count=view.getUint16(eocd+10,true);let at=view.getUint32(eocd+16,true);
  if(count>3000)throw Error("Too many ZIP entries");
  for(let i=0;i<count;i++){
   if(at+46>bytes.length||view.getUint32(at,true)!==0x02014b50)throw Error("Invalid ZIP directory");
   const n=view.getUint16(at+28,true),x=view.getUint16(at+30,true),c=view.getUint16(at+32,true);
   const local=view.getUint32(at+42,true);
   if(local+30>bytes.length||view.getUint32(local,true)!==0x04034b50)throw Error("Invalid ZIP entry");
   const offset=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
   entries.push({name:decoder.decode(bytes.slice(at+46,at+46+n)),method:view.getUint16(at+10,true),flags:view.getUint16(at+8,true),size:view.getUint32(at+20,true),expanded:view.getUint32(at+24,true),offset});
   at+=46+n+x+c;
  }
 }else{
  let at=0;while(at+30<=bytes.length&&view.getUint32(at,true)===0x04034b50&&entries.length<3000){
   const n=view.getUint16(at+26,true),x=view.getUint16(at+28,true),size=view.getUint32(at+18,true),offset=at+30+n+x;
   entries.push({name:decoder.decode(bytes.slice(at+30,at+30+n)),method:view.getUint16(at+8,true),flags:view.getUint16(at+6,true),size,expanded:view.getUint32(at+22,true),offset});
   at=offset+size;
  }
 }
 return entries;
}
function xmlText(s:string){return s.replace(/<[^>]*>/g,"").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&")}
function xmlStrings(s:string,tag:string){return [...s.matchAll(new RegExp("<"+tag+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+tag+">","g"))].map(m=>xmlText(m[1])).join(" ")}
async function zipText(bytes:Uint8Array):Promise<string>{
 const entries=zipEntries(bytes);
 const selected=entries.filter(e=>/^(word\/(?:document|header\d*|footer\d*|footnotes|endnotes)\.xml|ppt\/(?:slides\/slide\d+|notesSlides\/notesSlide\d+)\.xml|xl\/(?:sharedStrings|worksheets\/sheet\d+)\.xml|content\.xml)$/i.test(e.name));
 const decoder=new TextDecoder();let expanded=0;let shared:string[]=[];
 async function read(e:ZipEntry){
  if(e.flags&1||e.expanded>4_000_000||e.offset+e.size>bytes.length||expanded>12_000_000)return "";
  if(e.method!==0&&e.method!==8)return "";
  const raw=bytes.slice(e.offset,e.offset+e.size);
  const output=e.method===0?raw:await inflate(raw,"deflate-raw");
  expanded+=output.length;return decoder.decode(output);
 }
 const sharedEntry=selected.find(e=>e.name==="xl/sharedStrings.xml");
 if(sharedEntry){const xml=await read(sharedEntry);shared=[...xml.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map(m=>xmlStrings(m[1],"t"))}
 const parts:string[]=[];let total=0;
 const wanted=selected.length?selected.filter(e=>e!==sharedEntry):entries.filter(e=>!e.name.endsWith("/")&&/\.(?:md|txt|json|jsonl|csv|tsv|xml|yaml|yml|toml|ini|log|py|rs|js|ts|tsx|jsx|html|css|sql|sh|r|tex|rst|go|java|c|cpp|h)$/i.test(e.name)).slice(0,100);
 for(const e of wanted){
  if(total>=TEXT_CAP||expanded>12_000_000){parts.push("[Archive extraction truncated]");break}
  let xml="";try{xml=await read(e)}catch{parts.push("["+e.name+": could not extract]");continue}
  if(!xml){parts.push("["+e.name+": skipped (size, encryption, or format limit)]");continue}
  let text:string;
  if(/^xl\/worksheets\//.test(e.name)){
   const rows=[...xml.matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)].map(row=>[...row[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)].map(cell=>{
    const addr=/\br="([^"]+)"/.exec(cell[1])?.[1]||"";
    const value=/<v>([\s\S]*?)<\/v>/.exec(cell[2])?.[1]||"";
    const formula=/<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/.exec(cell[2])?.[1];
    const resolved=/\bt="s"/.test(cell[1])?shared[Number(value)]??"":/\bt="inlineStr"/.test(cell[1])?xmlStrings(cell[2],"t"):xmlText(value);
    return addr+"="+resolved+(formula?" [formula: "+xmlText(formula)+"]":"");
   }).join("\t")).join("\n");text=rows;
  }else if(/^word\//.test(e.name)){text=[...xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)].map(m=>xmlStrings(m[1],"w:t")).join("\n")||htmlToPlain(xml)}
  else if(/^ppt\//.test(e.name)){text=xmlStrings(xml,"a:t")}
  else if(e.name==="content.xml")text=htmlToPlain(xml);
  else text=isMostlyBinary(xml)?"":xml;
  if(text.trim()){const block=(selected.length===1&&e.name==="word/document.xml"?"":"["+e.name+"]\n")+text;parts.push(block);total+=block.length}
 }
 return parts.join("\n\n");
}
