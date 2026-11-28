import {test} from "node:test";
import assert from "node:assert/strict";
import {checkTask,verificationCommand} from "./assurance.ts";
import {recallMemory} from "./recall.ts";
import {routePolicy} from "./route-policy.ts";
import {freshProfile} from "./gateway.ts";
import {auditReceipt,sealReceipt,hashText} from "./receipt.ts";
test("bounded local predicates reject wrong candidate and malformed input",()=>{
 assert.equal(checkTask({kind:"integer",a:7,b:8,c:3},"59").status,"SUPPORTED_WITHIN_SCOPE");
 assert.equal(checkTask({kind:"integer",a:7,b:8,c:3},"58").status,"CONTRADICTED");
 assert.equal(checkTask({kind:"state",initial:2,operations:[["add",3],["multiply",4]]},"20").negativeControl,true);
 assert.equal(checkTask({kind:"reachability",edges:[[0,1],[1,2]],start:0,target:2},"YES").status,"SUPPORTED_WITHIN_SCOPE");
 assert.equal(checkTask({kind:"reachability",edges:[[0,1]],start:1,target:0},"NO").status,"SUPPORTED_WITHIN_SCOPE");
 assert.equal(checkTask({kind:"integer",a:100,b:8,c:3},"803").status,"INVALID");
 assert.match(verificationCommand('verify: {"task":{"kind":"integer","a":2,"b":3,"c":1},"candidate":"7"}')!,/SUPPORTED_WITHIN_SCOPE/);
});
test("recall ranks relevant older user turns and avoids irrelevant memory",()=>{
 const history=[{id:"old",role:"user" as const,text:"deterministic evidence provenance"},...Array.from({length:12},(_,i)=>({id:String(i),role:"agent" as const,text:"unrelated conversation"}))];
 assert.equal(recallMemory("evidence provenance",history,[{id:"l",kind:"note",text:"flowers"}])[0].id,"old");
 assert.equal(recallMemory("flowers",history,[]).length,0);
});
test("zero-token policy fails closed on paid, missing, or unavailable pricing",async()=>{
 const base={...freshProfile(),baseUrl:"https://openrouter.ai/api/v1",vision:true};
 const e=(model:string)=>({profile:{...base,id:model,model},key:"fixture"});
 const old=globalThis.fetch;globalThis.fetch=async()=>Response.json({data:[{id:"ok:free",pricing:{prompt:"0",completion:"0"}},{id:"bad:free",pricing:{prompt:"0",completion:"1"}}]});
 try{
  const result=await routePolicy([e("ok:free"),e("bad:free"),e("unknown:free"),e("paid")],true,9,false);
  assert.deepEqual(result.entries.map(x=>x.profile.model),["ok:free"]);assert.equal(result.excluded.length,3);
  const cap=await routePolicy([e("a"),e("b")],false,1,false);assert.equal(cap.entries.length,1);
 }finally{globalThis.fetch=old}
});
test("receipt audit rejects invalid schema, mutated trace and external pin mismatch",async()=>{
 const hash=await hashText("test");const r=await sealReceipt({schema:"aix-run-v1",id:"test",at:"2026-11-28",mode:"fast",elapsedMs:1,inputSha256:hash,sourceSha256:hash,sourceCount:0,candidates:[],review:"not-requested"});
 assert.equal((await auditReceipt(r)).status,"INTEGRITY_MATCH");
 assert.equal((await auditReceipt({...r,elapsedMs:2})).status,"DIGEST_MISMATCH");
 assert.equal((await auditReceipt(r,"wrong")).status,"PIN_MISMATCH");
 assert.equal((await auditReceipt({schema:"aix-run-v1"})).status,"INVALID_SCHEMA");
});

import {InvocationBudget} from "./invocation-budget.ts";
import {parallelProfiles} from "./gateway.ts";
test("HTTP attempt budget bounds concurrent candidates and retries",async()=>{
 const old=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;return new Response('max_tokens unsupported',{status:400})};
 const budget=new InvocationBudget(2);
 const entries=Array.from({length:3},(_,i)=>({profile:{...freshProfile(),id:String(i),model:"m",baseUrl:"https://api.example.com/v1"},key:"fixture"}));
 try{const r=await parallelProfiles(entries,[{role:"user",content:"test"}],.5,budget.reserve);assert.equal(calls,2);assert.equal(budget.count,2);assert(r.every(x=>!x.result.ok));assert(r.some(x=>!x.result.ok&&x.result.error.includes("limit")));}finally{globalThis.fetch=old}
});
