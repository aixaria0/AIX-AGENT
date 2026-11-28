import type {ReserveInvocation} from "./invocation-budget.ts";
import {postChat, type ChatMessage} from "./chat-proxy.ts";
import {chatCompletionsUrl,isDirectBase,parseReply} from "./portable.ts";
import {runNeeds} from "./tools.ts";
export type Profile={id:string;name:string;format:"compatible"|"anthropic"|"gemini";baseUrl:string;model:string;vision:boolean;enabled:boolean};
export type Result={ok:true;content:string}|{ok:false;error:string};
export const MAX_PROFILES=8;
export function freshProfile():Profile{return {id:crypto.randomUUID(),name:"New model",format:"compatible",baseUrl:"https://api.openai.com/v1",model:"gpt-4.1-mini",vision:false,enabled:false}}
export const PROVIDERS=[
 {name:"OpenAI",baseUrl:"https://api.openai.com/v1",model:"gpt-4.1-mini",format:"compatible",vision:true},
 {name:"DeepSeek",baseUrl:"https://api.deepseek.com/v1",model:"deepseek-chat",format:"compatible",vision:false},
 {name:"Gemini",baseUrl:"https://generativelanguage.googleapis.com/v1beta",model:"gemini-2.5-flash",format:"gemini",vision:true},
 {name:"Anthropic",baseUrl:"https://api.anthropic.com/v1",model:"claude-sonnet-4-5",format:"anthropic",vision:true},
 {name:"NVIDIA NIM",baseUrl:"https://integrate.api.nvidia.com/v1",model:"meta/llama-3.1-8b-instruct",format:"compatible",vision:false},
 {name:"NanoGPT",baseUrl:"https://api.nano-gpt.com/api/v1",model:"auto-model",format:"compatible",vision:false},
 {name:"OpenRouter",baseUrl:"https://openrouter.ai/api/v1",model:"openai/gpt-4.1-mini",format:"compatible",vision:true},
 {name:"Groq",baseUrl:"https://api.groq.com/openai/v1",model:"llama-3.3-70b-versatile",format:"compatible",vision:false},
 {name:"Mistral",baseUrl:"https://api.mistral.ai/v1",model:"mistral-small-latest",format:"compatible",vision:false},
 {name:"Together",baseUrl:"https://api.together.xyz/v1",model:"meta-llama/Llama-3.3-70B-Instruct-Turbo",format:"compatible",vision:false},
 {name:"Ollama",baseUrl:"http://127.0.0.1:11434/v1",model:"llama3.2",format:"compatible",vision:false},
 {name:"LM Studio",baseUrl:"http://127.0.0.1:1234/v1",model:"local-model",format:"compatible",vision:false},
 {name:"Custom",baseUrl:"",model:"",format:"compatible",vision:false},
] as const;
export function loadProfiles(raw:unknown):Profile[]{
 if(!Array.isArray(raw))return [];
 return raw.slice(0,MAX_PROFILES).flatMap(p=>p&&typeof p.id==="string"&&typeof p.baseUrl==="string"&&typeof p.model==="string"?[{id:p.id.slice(0,80),name:String(p.name||"Model").slice(0,60),format:p.format==="anthropic"?"anthropic":p.format==="gemini"?"gemini":"compatible",baseUrl:p.baseUrl.slice(0,300),model:p.model.slice(0,160),vision:p.vision===true,enabled:p.enabled===true}]:[]);
}
export function profileUrl(p:Profile):string|null{
 if(p.format==="gemini"){try{const u=new URL(p.baseUrl);if(u.protocol!=="https:"||u.hostname!=="generativelanguage.googleapis.com"||u.username||u.password||u.port||u.search||u.hash||!/^([A-Za-z0-9._-]+)$/.test(p.model))return null;return "https://generativelanguage.googleapis.com/v1beta/models/"+p.model+":generateContent"}catch{return null}}
 if(p.format==="anthropic"){try{const u=new URL(p.baseUrl);if(u.protocol!=="https:"||u.hostname!=="api.anthropic.com"||u.username||u.password||u.port||u.search||u.hash)return null;return "https://api.anthropic.com/v1/messages"}catch{return null}}
 if(isDirectBase(p.baseUrl)){const u=new URL(p.baseUrl);u.hash="";u.search="";u.pathname=u.pathname.replace(/\/+$/,"").replace(/(?:\/chat\/completions)?$/,"/chat/completions");return u.toString()}
 return chatCompletionsUrl(p.baseUrl);
}
export async function requestProfile(p:Profile,key:string,messages:ChatMessage[],temperature:number,reserve?:ReserveInvocation):Promise<Result>{
 const url=profileUrl(p);
 if(!url||!p.model.trim())return {ok:false,error:"Invalid endpoint or model ID."};
 if(!key.trim()&&!isDirectBase(p.baseUrl))return {ok:false,error:"API key required."};
 if(!p.vision&&messages.some(m=>Array.isArray(m.content)&&m.content.some(c=>c.type==="image_url")))return {ok:false,error:"Vision is disabled for this model; image was not sent."};
 if(p.format==="compatible"&&!isDirectBase(p.baseUrl))return postChat({baseUrl:p.baseUrl,apiKey:key,model:p.model,temperature,messages,maxTokens:2400,reserve});
 try{
  const headers:Record<string,string>={"Content-Type":"application/json"};
  let body:unknown;
  if(p.format==="gemini"){
   headers["x-goog-api-key"]=key;
   const system=messages.filter(m=>m.role==="system").map(m=>m.content).join("\n");
   body={system_instruction:{parts:[{text:system}]},generationConfig:{maxOutputTokens:4096,temperature:Math.min(1,temperature)},contents:messages.filter(m=>m.role!=="system").map(m=>({role:m.role==="assistant"?"model":"user",parts:typeof m.content==="string"?[{text:m.content}]:m.content.map(c=>c.type==="text"?{text:c.text}:{inline_data:{mime_type:c.image_url.url.split(";")[0].slice(5),data:c.image_url.url.split(",")[1]}})}))};
  }else if(p.format==="anthropic"){
   headers["x-api-key"]=key;headers["anthropic-version"]="2023-06-01";headers["anthropic-dangerous-direct-browser-access"]="true";
   const system=messages.filter(m=>m.role==="system").map(m=>m.content).join("\n");
   body={model:p.model,system,max_tokens:2400,temperature:Math.min(1,temperature),messages:messages.filter(m=>m.role!=="system").map(m=>({role:m.role,content:typeof m.content==="string"?m.content:m.content.map(c=>c.type==="text"?{type:"text",text:c.text}:{type:"image",source:{type:"base64",media_type:c.image_url.url.split(";")[0].slice(5),data:c.image_url.url.split(",")[1]}})}))};
  }else{if(key)headers.Authorization="Bearer "+key;body={model:p.model,temperature,max_tokens:2400,messages}}
  if(reserve&&!reserve())return {ok:false,error:"Model HTTP attempt limit reached."};
  const response=await fetch(url,{method:"POST",headers,body:JSON.stringify(body),credentials:"omit",redirect:"error",signal:AbortSignal.timeout(60000)});
  if(!response.ok)return {ok:false,error:"Provider HTTP "+response.status};
  const data=await response.json();
  const content=p.format==="gemini"?data.candidates?.[0]?.content?.parts?.map((c:{text?:string;thought?:boolean})=>c.thought?"":c.text||"").join(""):p.format==="anthropic"?data.content?.map((c:{type:string;text?:string})=>c.type==="text"?c.text:"").join(""):data.choices?.[0]?.message?.content;
  return typeof content==="string"&&content.trim()?{ok:true,content}:{ok:false,error:"Empty model response."};
 }catch{return {ok:false,error:"Endpoint unreachable. Check CORS, network and credentials."}}
}
export async function runProfile(p:Profile,key:string,messages:ChatMessage[],temperature:number,reserve?:ReserveInvocation):Promise<Result>{
 const first=await requestProfile(p,key,messages,temperature,reserve);
 if(!first.ok)return first;
 const parsed=parseReply(first.content);
 if(!parsed.need.length)return first;
 const tools=runNeeds(parsed.need);
 const second=await requestProfile(p,key,[...messages,{role:"assistant",content:first.content.slice(0,8000)},{role:"user",content:"Computed tool results. Use these, need must be empty.\n"+tools}],temperature,reserve);
 return second.ok?second:{ok:true,content:JSON.stringify({say:tools})};
}
export async function parallelProfiles(entries:{profile:Profile;key:string}[],messages:ChatMessage[],temperature:number,reserve?:ReserveInvocation){
 return Promise.all(entries.slice(0,MAX_PROFILES+1).map(async({profile,key})=>{const start=performance.now();try{const result=await runProfile(profile,key,messages,temperature,reserve);return {profile,result,elapsedMs:Math.round(performance.now()-start)}}catch{return {profile,result:{ok:false as const,error:"Model request failed."},elapsedMs:Math.round(performance.now()-start)}}}));
}

export async function discoverModels(p:Profile,key:string):Promise<{models:string[]}|{error:string}>{
 const url=profileUrl(p);
 if(!url)return {error:"Enter a valid endpoint and model ID first."};
 if(!key.trim()&&!isDirectBase(p.baseUrl))return {error:"Enter the API key first."};
 const headers:Record<string,string>={};
 let endpoint:string;
 if(p.format==="anthropic"){endpoint="https://api.anthropic.com/v1/models?limit=100";headers["x-api-key"]=key;headers["anthropic-version"]="2023-06-01";headers["anthropic-dangerous-direct-browser-access"]="true"}
 else if(p.format==="gemini"){endpoint="https://generativelanguage.googleapis.com/v1beta/models?pageSize=100";headers["x-goog-api-key"]=key}
 else{endpoint=url.replace(/\/chat\/completions$/,"/models");if(key)headers.Authorization="Bearer "+key}
 try{
  const r=await fetch(endpoint,{headers,credentials:"omit",redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!r.ok)return {error:"Model discovery returned HTTP "+r.status+". You can enter the ID manually."};
  const data=await r.json();
  const list=p.format==="gemini"?(data.models??[]).filter((m:any)=>m.supportedGenerationMethods?.includes("generateContent")).map((m:any)=>String(m.name||"").replace(/^models\//,"")):(data.data??[]).map((m:any)=>m.id);
  const models=[...new Set<string>(list.filter((m:unknown):m is string=>typeof m==="string"&&m.length>0&&m.length<=160))].sort().slice(0,250);
  return models.length?{models}:{error:"No model IDs returned. Enter the ID manually."};
 }catch{return {error:"Discovery unavailable (CORS or network). Enter the model ID manually."}}
}
