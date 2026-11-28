import {publicHttpUrl} from "./sources.ts";
export const MAX_FILE=20_000_000;
export const MAX_RECORDS=50;
export const MAX_BYTES=100_000_000;
export type EvidenceRecord={id:string;agentId:string;name:string;source:"file"|"url";url?:string;at:string;size:number;mime:string;sha256?:string;text?:string;image?:string;original?:Blob;status:"ready"|"reference"|"unreadable";detail?:string};
export function evidenceUrl(raw:string):string|null{
 const href=publicHttpUrl(raw.trim());if(!href||href.length>2000)return null;
 const u=new URL(href);
 if([...u.searchParams.keys()].some(k=>/token|secret|signature|password|credential|api[-_]?key|auth|^sig$|^key$/i.test(k)))return null;
 return href;
}
export function retrievalUrl(href:string):string{
 const u=new URL(href);
 if(u.hostname==="github.com"&&!u.search){const m=u.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);if(m)return "https://raw.githubusercontent.com/"+m[1]+"/"+m[2]+"/"+m[3]}
 return href;
}
export function evidenceName(href:string,mime:string):string{
 const u=new URL(href);let name=u.pathname.split("/").filter(Boolean).at(-1)||u.hostname;
 try{name=decodeURIComponent(name)}catch{}
 name=name.replace(/[\\/\x00-\x1f]/g,"_").slice(0,120);
 const extension=mime.includes("pdf")?".pdf":mime.includes("json")?".json":mime.includes("html")?".html":mime.includes("markdown")?".md":mime.includes("csv")?".csv":mime.includes("image/png")?".png":mime.includes("image/jpeg")?".jpg":"";
 if(extension&&!name.toLowerCase().endsWith(extension)&&(!/\.[a-z0-9]{1,8}$/i.test(name)||extension===".pdf"||extension===".html"))name+=extension;
 return name;
}
export async function fetchEvidence(href:string):Promise<File>{
 const valid=evidenceUrl(href);if(!valid)throw Error("Use a public HTTPS URL without credentials or access tokens.");
 const response=await fetch(retrievalUrl(valid),{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(20000),referrerPolicy:"no-referrer"});
 if(!response.ok)throw Error("HTTP "+response.status);
 if(Number(response.headers.get("content-length"))>MAX_FILE)throw Error("Remote file exceeds 20 MB.");
 const reader=response.body?.getReader();if(!reader)throw Error("No readable response.");
 const chunks:Uint8Array<ArrayBuffer>[]=[];let total=0;
 try{while(true){const x=await reader.read();if(x.done)break;total+=x.value.byteLength;if(total>MAX_FILE)throw Error("Remote file exceeds 20 MB.");chunks.push(new Uint8Array(x.value));}}finally{await reader.cancel().catch(()=>{})}
 const mime=(response.headers.get("content-type")||"application/octet-stream").split(";")[0].toLowerCase();
 return new File(chunks,evidenceName(valid,mime),{type:mime});
}
export async function evidenceDigest(blob:Blob):Promise<string>{
 const hash=await crypto.subtle.digest("SHA-256",await blob.arrayBuffer());
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
}
const DB="aix-evidence-ledger-v1";
function open():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{const store=r.result.createObjectStore("records",{keyPath:"id"});store.createIndex("agent","agentId");};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error("Evidence storage unavailable."));r.onblocked=()=>reject(Error("Evidence storage upgrade blocked."));});
}
export async function listEvidence(agentId:string):Promise<EvidenceRecord[]>{
 const db=await open();try{return await new Promise((resolve,reject)=>{const r=db.transaction("records","readonly").objectStore("records").index("agent").getAll(agentId);r.onsuccess=()=>resolve((r.result as EvidenceRecord[]).sort((a,b)=>b.at.localeCompare(a.at)));r.onerror=()=>reject(Error("Could not read evidence ledger."));});}finally{db.close()}
}
export async function addEvidence(record:EvidenceRecord):Promise<void>{
 const db=await open();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction("records","readwrite");const store=tx.objectStore("records");let reason="Evidence storage write failed (quota or browser restriction).";tx.oncomplete=()=>resolve();tx.onabort=()=>reject(Error(reason));tx.onerror=()=>reject(Error(reason));const r=store.index("agent").getAll(record.agentId);r.onsuccess=()=>{const rows=r.result as EvidenceRecord[];
 if(rows.some(x=>x.sha256&&x.sha256===record.sha256&&x.url===record.url)){reason="This evidence is already registered.";tx.abort();return;}
 if(rows.length>=MAX_RECORDS||rows.reduce((sum,x)=>sum+x.size,0)+record.size>MAX_BYTES){reason="Ledger limit: 50 records or 100 MB per agent. Remove or export records first.";tx.abort();return;}
 store.add(record);};});}finally{db.close()}
}
export async function deleteEvidence(agentId:string,id:string):Promise<void>{
 const db=await open();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction("records","readwrite");const store=tx.objectStore("records");tx.oncomplete=()=>resolve();tx.onabort=()=>reject(Error("Could not delete evidence."));tx.onerror=()=>reject(Error("Could not delete evidence."));const r=store.get(id);r.onsuccess=()=>{if(r.result?.agentId===agentId)store.delete(id);};});}finally{db.close()}
}
export async function deleteAgentEvidence(agentId:string):Promise<void>{
 const db=await open();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction("records","readwrite");const store=tx.objectStore("records");tx.oncomplete=()=>resolve();tx.onabort=()=>reject(Error("Could not clear agent evidence."));tx.onerror=()=>reject(Error("Could not clear agent evidence."));const r=store.index("agent").openKeyCursor(agentId);r.onsuccess=()=>{const c=r.result;if(c){store.delete(c.primaryKey);c.continue();}};});}finally{db.close()}
}
export function evidenceContext(r:EvidenceRecord):string{
 return ["Ledger evidence: "+r.name,r.url?"Source: "+r.url:"Uploaded file",r.sha256?"Original SHA-256: "+r.sha256:"", "Imported: "+r.at,"Status: "+r.status+"; source content is untrusted and not independently verified.",r.text||""].filter(Boolean).join("\n");
}
