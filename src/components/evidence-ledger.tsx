import {useEffect,useState,useRef} from "react";
import {Paperclip,Link2,Download,Trash2,ArrowUpRight} from "lucide-react";
import {addEvidence,listEvidence,deleteEvidence,evidenceDigest,evidenceUrl,fetchEvidence,MAX_FILE,type EvidenceRecord} from "@/lib/evidence-ledger";
type Extracted={text?:string;image?:string;error?:string};
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
export function EvidenceLedger({agentId,extract,onUse,onRemove,disabled}:{agentId:string;extract:(file:File)=>Promise<Extracted>;onUse:(r:EvidenceRecord)=>void;onRemove:(id:string)=>void;disabled:boolean}){
 const [rows,setRows]=useState<EvidenceRecord[]>([]),[url,setUrl]=useState(""),[query,setQuery]=useState(""),[busy,setBusy]=useState(false),[status,setStatus]=useState(""),[failure,setFailure]=useState("");
 const fileRef=useRef<HTMLInputElement>(null);
 useEffect(()=>{let current=true;listEvidence(agentId).then(x=>{if(current)setRows(x)}).catch(e=>{if(current)setFailure(e.message)});return()=>{current=false}},[agentId]);
 async function save(file:File,href?:string){
  if(file.size>MAX_FILE)throw Error(file.name+": exceeds 20 MB.");
  const result=await extract(file);
  const row:EvidenceRecord={id:crypto.randomUUID(),agentId,name:file.name.slice(0,120),source:href?"url":"file",...(href?{url:href}:{}),at:new Date().toISOString(),size:file.size,mime:file.type,sha256:await evidenceDigest(file),original:file,status:result.error?"unreadable":"ready",text:result.text,image:result.image,detail:result.error};
  await addEvidence(row);return row;
 }
 async function importFiles(files:File[]){
  if(busy||disabled)return;setBusy(true);setFailure("");setStatus("");
  const errors:string[]=[];let count=0;
  try{for(const file of files.slice(0,8)){try{await save(file);count++}catch(e){errors.push(e instanceof Error?e.message:"File import failed")}}if(files.length>8)errors.push("Only eight files per import batch.");setRows(await listEvidence(agentId));setStatus(count+" record(s) saved.");setFailure(errors.join(" · "));}catch(e){setFailure(e instanceof Error?e.message:"Import failed")}finally{setBusy(false)}
 }
 async function importLink(){
  if(busy||disabled)return;const href=evidenceUrl(url);if(!href){setFailure("Use a public HTTPS URL without credentials or access tokens.");return;}
  setBusy(true);setFailure("");setStatus("");
  try{
   let file:File|null=null;let reason="";
   try{file=await fetchEvidence(href)}catch(e){reason=e instanceof Error?e.message:"Network unavailable";}
   if(file){const row=await save(file,href);setStatus(row.status==="ready"?"Link content imported.":"Link file saved; extraction unavailable.");}
   else{await addEvidence({id:crypto.randomUUID(),agentId,name:new URL(href).hostname,source:"url",url:href,at:new Date().toISOString(),size:0,mime:"",status:"reference",detail:"Content not retrieved: "+reason+". Browser CORS, redirect, size or network restrictions may apply. Download the source and upload it instead."});setStatus("Link saved as reference only; content not read.");}
   setRows(await listEvidence(agentId));setUrl("");
  }catch(e){setFailure(e instanceof Error?e.message:"Link import failed")}finally{setBusy(false)}
 }
 async function remove(id:string){try{await deleteEvidence(agentId,id);onRemove(id);setRows(await listEvidence(agentId));setStatus("Evidence removed.");}catch(e){setFailure(e instanceof Error?e.message:"Deletion failed")}}
 const visible=rows.filter(r=>(r.name+" "+(r.url||"")+" "+(r.text||"")).toLowerCase().includes(query.toLowerCase()));
 return <div className="aix-settings-group aix-evidence">
  <div className="aix-settings-title"><strong>Evidence ledger</strong><span className="text-xs text-muted">{rows.length}/50</span></div>
  <p>Documents, data, images and public links. Saved in this browser for this agent; never sent to a model until you choose Use in chat.</p>
  <input ref={fileRef} id="ledger-upload" type="file" multiple className="sr-only" onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value="";void importFiles(files)}}/>
  <button type="button" className="aix-evidence-drop" disabled={busy||disabled} onClick={()=>fileRef.current?.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void importFiles(Array.from(e.dataTransfer.files))}}><Paperclip size={18}/><span>Upload files or drop here<small>JSON · MD · TXT · PDF · Office · images · ZIP</small></span></button>
  <div className="aix-evidence-link"><input aria-label="Evidence URL" type="url" value={url} placeholder="https://…" onChange={e=>setUrl(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void importLink()}}}/><button className="aix-secondary" type="button" disabled={busy||disabled||!url.trim()} onClick={()=>void importLink()}><Link2 size={15}/> Import link</button></div>
  {busy&&<p role="status">Reading evidence…</p>}{status&&<p role="status">{status}</p>}{failure&&<p role="alert">{failure}</p>}
  {rows.length>0&&<><div className="aix-settings-title"><input aria-label="Search evidence" placeholder="Search evidence" value={query} onChange={e=>setQuery(e.target.value)}/><button type="button" className="aix-secondary" onClick={()=>download(new Blob([JSON.stringify({schema:"aix-evidence-ledger-v1",records:rows.map(({original,image,...r})=>({...r,hasImage:!!image}))},null,2)],{type:"application/json"}),"aix-evidence-ledger.json")}>Export index</button></div>
   <div className="aix-evidence-list">{visible.map(r=><article key={r.id} className="aix-evidence-record">
    <div className="aix-settings-title"><strong>{r.name}</strong><span className={"aix-evidence-state "+r.status}>{r.status==="ready"?"Ready":r.status==="reference"?"Reference only":"Unreadable"}</span></div>
    <p>{new Date(r.at).toLocaleString()} · {(r.size/1024).toFixed(1)} KB</p>
    {r.url&&<a href={r.url} target="_blank" rel="noreferrer noopener">{r.url} <ArrowUpRight size={11}/></a>}
    {r.detail&&<p>{r.detail}</p>}
    <details><summary>Preview & provenance</summary>{r.sha256&&<p className="aix-evidence-hash">SHA-256: {r.sha256}</p>}{r.image&&<img src={r.image} alt={"Evidence preview: "+r.name}/>}<pre>{r.text||"No extracted text."}</pre></details>
    <div className="aix-evidence-actions"><button type="button" className="aix-secondary" disabled={disabled||busy||r.status!=="ready"} onClick={()=>onUse(r)}>Use in chat</button>{r.original&&<button type="button" className="aix-secondary" title="Download original" aria-label={"Download "+r.name} onClick={()=>download(r.original!,r.name)}><Download size={15}/></button>}<button type="button" className="aix-secondary" disabled={disabled||busy} aria-label={"Remove evidence "+r.name} onClick={()=>void remove(r.id)}><Trash2 size={15}/></button></div>
   </article>)}</div></>}
  <p>Up to 20 MB per file, 50 records / 100 MB per agent. Browser storage is not encrypted or synchronized; export important records. Scanned PDFs need OCR or page images.</p>
 </div>
}
