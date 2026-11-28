import assert from "node:assert/strict";
import {test} from "node:test";
import {hashText,sealReceipt,verifyReceipt} from "./receipt.ts";
test("receipt binds execution metadata and rejects a changed field",async()=>{
 const r=await sealReceipt({schema:"aix-run-v1",id:"test",at:"2026-11-28",mode:"parallel",elapsedMs:20,inputSha256:await hashText("input"),sourceSha256:await hashText("source"),sourceCount:1,candidates:[{provider:"test",model:"m",ok:true,elapsedMs:10,answerSha256:await hashText("answer")}],review:"not-requested"});
 assert.equal(await verifyReceipt(r),true);assert.equal(await verifyReceipt({...r,elapsedMs:21}),false);
 assert(!JSON.stringify(r).includes("fixture-key"));
});
