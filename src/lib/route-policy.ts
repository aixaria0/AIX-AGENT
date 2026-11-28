import {fetchCatalog} from "./catalog.ts";
import {isDirectBase} from "./portable.ts";
import type {Profile} from "./gateway.ts";
export type Entry={profile:Profile;key:string};
export type RouteDecision={entries:Entry[];excluded:{id:string;model:string;reason:string}[]};
/** No paid fallback. Only explicit fresh OpenRouter free slots and loopback endpoints. */
export async function routePolicy(entries:Entry[],freeOnly:boolean,max:number,hasImage:boolean):Promise<RouteDecision>{
 const selected:Entry[]=[];const excluded:RouteDecision["excluded"]=[];
 const decisions=await Promise.all(entries.map(async entry=>{
  const p=entry.profile;
  if(hasImage&&!p.vision)return "Vision not enabled";
  if(!entry.key.trim()&&!isDirectBase(p.baseUrl))return "Missing API key";
  if(!freeOnly||isDirectBase(p.baseUrl))return "";
  try{
   const u=new URL(p.baseUrl);
   if(u.origin!=="https://openrouter.ai"||u.pathname.replace(/\/+$/,"")!=="/api/v1")return "No certified zero-token route";
   if(!(p.model.endsWith(":free")||p.model==="openrouter/free"))return "Not an explicit free model ID";
   const catalog=await fetchCatalog(p,entry.key);
   const row=catalog.models.find(m=>m.id===p.model);
   return row?.kind==="free"&&!row.extra&&row.chat?"":"Live zero-token price not established";
  }catch{return "Live price unavailable; blocked"}
 }));
 for(let i=0;i<entries.length;i++){
  const e=entries[i];const why=decisions[i]||(selected.length>=max?"Candidate limit reached":"");
  if(why)excluded.push({id:e.profile.id,model:e.profile.model,reason:why});else selected.push(e);
 }
 return {entries:selected,excluded};
}
