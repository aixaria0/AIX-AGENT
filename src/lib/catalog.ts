import type {Profile} from "./gateway.ts";
import {chatCompletionsUrl,isDirectBase} from "./portable.ts";
export type PriceKind="free"|"paid"|"unknown"|"developer";
export type CatalogModel={id:string;name:string;input:number|null;output:number|null;kind:PriceKind;context:number|null;vision:boolean|null;chat:boolean;subscription:boolean;extra:boolean};
export type Catalog={models:CatalogModel[];fetchedAt:string;source:string;complete:boolean;notice?:string};
const publicHosts=["openrouter.ai","api.nano-gpt.com","nano-gpt.com","integrate.api.nvidia.com"];
const num=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:typeof v==="string"&&v.trim()!==""&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
export function parseModel(raw:any,host:string):CatalogModel|null{
 const id=typeof raw?.id==="string"?raw.id:typeof raw?.name==="string"?raw.name.replace(/^models\//,""):"";
 if(!id||id.length>240)return null;
 const pricing=raw.pricing??{};
 const scale=host==="openrouter.ai"?1e6:pricing.unit==="per_million_tokens"&&pricing.currency==="USD"?1:pricing.unit==="per_token"&&pricing.currency==="USD"?1e6:null;
 const a=num(pricing.prompt),b=num(pricing.completion);
 const input=scale!==null&&a!==null?a*scale:null,output=scale!==null&&b!==null?b*scale:null;
 // Non-token charges are not silently described as free.
 const extra=Object.entries(pricing).some(([k,v])=>/^(request|image|web_search|internal_reasoning|audio|video|image_output|audio_output)$/.test(k)&&(num(v)??0)>0);
 const kind:PriceKind=input!==null&&output!==null?(input===0&&output===0&&!extra?"free":"paid"):host==="integrate.api.nvidia.com"?"developer":"unknown";
 const inputs=raw.architecture?.input_modalities;
 const outputs=raw.architecture?.output_modalities;
 const chat=Array.isArray(raw.endpoints)?raw.endpoints.some((x:unknown)=>typeof x==="string"&&x.endsWith("/chat/completions")):Array.isArray(outputs)?outputs.includes("text"):true;
 const vision=typeof raw.capabilities?.vision==="boolean"?raw.capabilities.vision:Array.isArray(inputs)?inputs.includes("image"):null;
 return {id,name:typeof raw.displayName==="string"?raw.displayName:typeof raw.name==="string"?raw.name:id,input,output,kind,context:num(raw.context_length??raw.inputTokenLimit),vision,chat,subscription:raw.subscription?.included===true,extra};
}
export function catalogFrom(raw:any,host:string,source:string):Catalog{
 const rows=Array.isArray(raw?.data)?raw.data:Array.isArray(raw?.models)?raw.models:[];
 const models:CatalogModel[]=[];const seen=new Set<string>();
 for(const row of rows){if(host==="generativelanguage.googleapis.com"&&!row.supportedGenerationMethods?.includes("generateContent"))continue;const m=parseModel(row,host);if(m&&!seen.has(m.id)){seen.add(m.id);models.push(m)}}
 return {models,fetchedAt:new Date().toISOString(),source,complete:!(typeof raw.total_count==="number"&&raw.total_count>rows.length)&&!raw.nextPageToken&&!raw.has_more&&!raw.links?.next};
}
function plan(p:Profile,key:string){
 let url:string;
 const headers:Record<string,string>={};
 if(p.format==="anthropic"){if(!key||new URL(p.baseUrl).origin!=="https://api.anthropic.com")return null;url="https://api.anthropic.com/v1/models?limit=100";headers["x-api-key"]=key;headers["anthropic-version"]="2023-06-01";headers["anthropic-dangerous-direct-browser-access"]="true";}
 else if(p.format==="gemini"){if(!key||new URL(p.baseUrl).origin!=="https://generativelanguage.googleapis.com")return null;url="https://generativelanguage.googleapis.com/v1beta/models?pageSize=100";headers["x-goog-api-key"]=key;}
 else {
  const root=isDirectBase(p.baseUrl)?p.baseUrl.replace(/\/+$/,"").replace(/(?:\/chat\/completions)?$/,"/chat/completions"):chatCompletionsUrl(p.baseUrl);
  if(!root)return null;
  url=root.replace(/\/chat\/completions$/,"/models");
  const u=new URL(url);if(u.username||u.password||u.search||u.hash)return null;const host=u.hostname;
  if(!key&&!publicHosts.includes(host)&&!isDirectBase(p.baseUrl))return null;
  if(key)headers.Authorization="Bearer "+key;
  if(host==="api.nano-gpt.com"||host==="nano-gpt.com")url+="?detailed=true";
 }
 return {url,headers,host:new URL(url).hostname};
}
export async function fetchCatalog(p:Profile,key:string,signal?:AbortSignal):Promise<Catalog>{
 const config=plan(p,key);
 if(!config)throw Error("Enter API key or a valid endpoint.");
 const {url,headers,host}=config;
 const first=new URL(url);let next:string|null=url;let complete=true;const models=new Map<string,CatalogModel>();
 const seen=new Set<string>();
 for(let i=0;next&&i<100;i++){
  const current=new URL(next);
  if(current.origin!==first.origin||current.pathname!==first.pathname||seen.has(next)){complete=false;break}
  seen.add(next);
  const r:Response=await fetch(next,{headers,credentials:"omit",redirect:"error",signal:signal?AbortSignal.any([signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)});
  if(!r.ok)throw Error("Catalog HTTP "+r.status);
  const raw:any=await r.json();
  const page=catalogFrom(raw,host,url);
  for(const m of page.models)models.set(m.id,m);
  next=null;
  if(raw.nextPageToken&&host==="generativelanguage.googleapis.com"){const u=new URL(url);u.searchParams.set("pageToken",raw.nextPageToken);next=u.href;}
  else if(raw.has_more&&host==="api.anthropic.com"&&raw.last_id){const u=new URL(url);u.searchParams.set("after_id",raw.last_id);next=u.href;}
  else if(typeof raw.links?.next==="string"){next=new URL(raw.links.next,url).href;}
  else if(typeof raw.total_count==="number"&&raw.total_count>models.size)complete=false;
  else if(raw.has_more||raw.nextPageToken)complete=false;
  if(i===99&&next)complete=false;
 }
 if(!models.size)throw Error("No models returned.");
 return {models:[...models.values()],fetchedAt:new Date().toISOString(),source:url,complete};
}
export function priceLabel(m:CatalogModel){return m.kind==="free"?"Free tokens":m.kind==="paid"?"Paid":m.kind==="developer"?"Dev access / limits":"Price unknown";}
export function estimateCost(m:CatalogModel,input:number,output:number){return m.input===null||m.output===null?null:(m.input*input+m.output*output)/1e6}
export function catalogSnapshotName(base:string){try{const h=new URL(base).hostname;return h==="openrouter.ai"?"openrouter":h==="api.nano-gpt.com"||h==="nano-gpt.com"?"nanogpt":h==="integrate.api.nvidia.com"?"nvidia":null}catch{return null}}
