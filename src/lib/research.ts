import {extractUrls,openPage,searchWeb} from "./sources.ts";
type SearchHit={title:string;url:string;snippet:string};
export type SearchReport={text:string;sources:string[]};
async function json(url:string,init?:RequestInit){const r=await fetch(url,{...init,credentials:"omit",redirect:"error",signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error("HTTP "+r.status);return r.json()}
const clean=(x:unknown)=>String(x??"").replace(/<[^>]*>/g," ").replace(/\s+/g," ").slice(0,700);
function safeUrl(x:unknown):string{try{const u=new URL(String(x));return u.protocol==="https:"&&!u.username&&!u.password?u.href:""}catch{return ""}}
async function crossref(q:string):Promise<SearchHit[]>{const d=await json("https://api.crossref.org/works?rows=4&query="+encodeURIComponent(q));return (d.message?.items??[]).map((x:any)=>({title:clean(x.title?.[0]),url:safeUrl(x.URL),snippet:clean([x["container-title"]?.[0],x.published?.["date-parts"]?.[0]?.[0],x.abstract].filter(Boolean).join(" · "))}))}
async function openalex(q:string):Promise<SearchHit[]>{const d=await json("https://api.openalex.org/works?per_page=4&search="+encodeURIComponent(q));return (d.results??[]).map((x:any)=>({title:clean(x.display_name),url:safeUrl(x.doi||x.id),snippet:clean([x.publication_year,x.primary_location?.source?.display_name].filter(Boolean).join(" · "))}))}
async function github(q:string):Promise<SearchHit[]>{const d=await json("https://api.github.com/search/repositories?per_page=4&q="+encodeURIComponent(q));return (d.items??[]).map((x:any)=>({title:clean(x.full_name),url:safeUrl(x.html_url),snippet:clean(x.description)}))}
async function tavily(q:string,key:string):Promise<SearchHit[]>{const d=await json("https://api.tavily.com/search",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},body:JSON.stringify({query:q,max_results:6,search_depth:"basic",include_answer:false})});return (d.results??[]).map((x:any)=>({title:clean(x.title),url:safeUrl(x.url),snippet:clean(x.content)}))}
export async function research(text:string,enabled:boolean,webKey:string):Promise<SearchReport>{
 const urls=extractUrls(text);
 const pages=await Promise.all(urls.map(openPage));
 const q=text.replace(/https?:\/\/\S+/gi," ").replace(/\s+/g," ").trim().slice(0,300);
 const blocks=[...pages];const sources=[...urls];
 if(enabled&&q){
  const tasks:{name:string;run:()=>Promise<SearchHit[]|string>}[]=[{name:"Wikipedia",run:()=>searchWeb(q)},{name:"Crossref",run:()=>crossref(q)},{name:"OpenAlex",run:()=>openalex(q)},{name:"GitHub",run:()=>github(q)}];
  if(webKey.trim())tasks.push({name:"Tavily web",run:()=>tavily(q,webKey)});
  const outputs=await Promise.all(tasks.map(async t=>{try{const hits=await t.run();if(typeof hits==="string")return t.name+": "+hits;
   const valid=hits.filter(h=>h.url).slice(0,6);sources.push(...valid.map(h=>h.url));
   return t.name+" search metadata/snippets:\n"+(valid.map(h=>h.title+"\n"+h.url+"\n"+h.snippet).join("\n\n")||"No results.");
  }catch{return t.name+": unavailable (CORS, API limit or network)."}}));
  blocks.push(...outputs);
 }
 return {text:blocks.join("\n\n").slice(0,30000),sources:[...new Set(sources)]};
}
