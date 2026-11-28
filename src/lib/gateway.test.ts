import {test} from "node:test";
import assert from "node:assert/strict";
import {freshProfile,parallelProfiles,profileUrl,requestProfile,type Profile} from "./gateway.ts";
import type {ChatMessage} from "./chat-proxy.ts";
const mk=(x:Partial<Profile>):Profile=>({...freshProfile(),...x});
test("parallel requests use isolated keys and preserve partial failures",async()=>{
 const old=globalThis.fetch;let active=0,max=0;const seen:string[]=[];
 globalThis.fetch=async(url,init)=>{active++;max=Math.max(active,max);seen.push(String(url)+" "+new Headers(init?.headers).get("authorization"));await new Promise(r=>setTimeout(r,20));active--;return new Response(JSON.stringify({choices:[{message:{content:'{"say":"ok"}'}}]}),{status:200})};
 try{
  const messages:ChatMessage[]=[{role:"user",content:"hello"}];
  const result=await parallelProfiles([{profile:mk({name:"one",baseUrl:"https://a.example/v1"}),key:"first"},{profile:mk({name:"two",baseUrl:"https://b.example/v1"}),key:"second"},{profile:mk({name:"missing",baseUrl:"https://c.example/v1"}),key:""}],messages,.5);
  assert.equal(max,2);assert.deepEqual(result.map(x=>x.result.ok),[true,true,false]);assert.deepEqual(seen,["https://a.example/v1/chat/completions Bearer first","https://b.example/v1/chat/completions Bearer second"]);
 }finally{globalThis.fetch=old}
});
test("native Anthropic and Gemini receive inline images only for vision profiles",async()=>{
 const old=globalThis.fetch;const seen:string[]=[];
 globalThis.fetch=async(url,init)=>{const headers=new Headers(init?.headers);const data=JSON.parse(String(init?.body));seen.push(String(url));
  if(String(url).includes("anthropic")){assert.equal(headers.get("x-api-key"),"secret-a");assert.equal(data.messages[0].content[1].source.data,"YWJj");return Response.json({content:[{type:"text",text:"hello"}]})}
  assert.equal(headers.get("x-goog-api-key"),"secret-g");assert.equal(data.contents[0].parts[1].inline_data.data,"YWJj");return Response.json({candidates:[{content:{parts:[{text:"hello"}]}}]});
 };
 try{
  const msg:ChatMessage[]=[{role:"system",content:"system"},{role:"user",content:[{type:"text",text:"read"},{type:"image_url",image_url:{url:"data:image/jpeg;base64,YWJj"}}]}];
  assert.equal((await requestProfile(mk({format:"anthropic",baseUrl:"https://api.anthropic.com/v1",vision:true}),"secret-a",msg,.5)).ok,true);
  assert.equal((await requestProfile(mk({format:"gemini",baseUrl:"https://generativelanguage.googleapis.com/v1beta",model:"gemini-2.5-flash",vision:true}),"secret-g",msg,.5)).ok,true);
  assert.equal((await requestProfile(mk({vision:false}),"secret",msg,.5)).ok,false);
  assert.equal(seen.length,2);
 }finally{globalThis.fetch=old}
});
test("native protocols cannot leak credentials to arbitrary endpoint hosts",()=>{
 assert.equal(profileUrl(mk({format:"anthropic",baseUrl:"https://evil.example/v1"})),null);
 assert.equal(profileUrl(mk({format:"gemini",baseUrl:"https://evil.example/v1"})),null);
 assert.equal(profileUrl(mk({baseUrl:"http://127.0.0.1:11434/v1"})),"http://127.0.0.1:11434/v1/chat/completions");
});
