import assert from "node:assert/strict";
import {test} from "node:test";
import {catalogFrom,parseModel,fetchCatalog,estimateCost} from "./catalog.ts";
import {freshProfile} from "./gateway.ts";
test("provider-specific units normalize without guessing free prices",()=>{
 const a=parseModel({id:"paid",pricing:{prompt:"0.000001",completion:"0.000004"}}, "openrouter.ai")!;
 assert.equal(a.input,1);assert.equal(a.output,4);assert.equal(a.kind,"paid");assert.equal(estimateCost(a,1000,500),.003);
 const b=parseModel({id:"nano",pricing:{prompt:.25,completion:1,currency:"USD",unit:"per_million_tokens"},subscription:{included:true}},"api.nano-gpt.com")!;
 assert.equal(b.input,.25);assert.equal(b.output,1);assert.equal(b.subscription,true);
 assert.equal(parseModel({id:"missing"},"openrouter.ai")!.kind,"unknown");
 assert.equal(parseModel({id:"credit"},"integrate.api.nvidia.com")!.kind,"developer");
 assert.equal(parseModel({id:"free",pricing:{prompt:"0",completion:"0"}},"openrouter.ai")!.kind,"free");
 assert.equal(parseModel({id:"extra",pricing:{prompt:"0",completion:"0",request:"0.1"}},"openrouter.ai")!.kind,"paid");
});
test("catalog preserves all rows and identifies nonchat endpoints",()=>{
 const rows=Array.from({length:620},(_,i)=>({id:"model-"+i,pricing:{prompt:"0",completion:"0"},endpoints:[i===2?"/api/v1/images":"/api/v1/chat/completions"]}));
 const x=catalogFrom({data:rows,total_count:620},"openrouter.ai","https://openrouter.ai/api/v1/models");
 assert.equal(x.models.length,620);assert.equal(x.models[2].chat,false);assert.equal(x.complete,true);
});
test("live catalog uses NanoGPT detailed pricing and key without redirects",async()=>{
 const old=globalThis.fetch;
 globalThis.fetch=async(url,init)=>{assert.equal(String(url),"https://api.nano-gpt.com/api/v1/models?detailed=true");assert.equal(new Headers(init?.headers).get("Authorization"),"Bearer fixture-key");assert.equal(init?.redirect,"error");return Response.json({data:[{id:"m",pricing:{prompt:1,completion:3,currency:"USD",unit:"per_million_tokens"}}]})};
 try{const c=await fetchCatalog({...freshProfile(),baseUrl:"https://api.nano-gpt.com/api/v1"},"fixture-key");assert.equal(c.models[0].input,1)}finally{globalThis.fetch=old}
});
test("pagination keeps all models and refuses cross-origin next link",async()=>{
 const old=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;return Response.json(calls===1?{data:[{id:"a"}],links:{next:"?page=2"}}:{data:[{id:"b"}],links:{next:"https://evil.example/api/v1/models"}})};
 try{const c=await fetchCatalog({...freshProfile(),baseUrl:"https://openrouter.ai/api/v1"},"fixture-key");assert.deepEqual(c.models.map(m=>m.id),["a","b"]);assert.equal(c.complete,false);assert.equal(calls,2)}finally{globalThis.fetch=old}
});
