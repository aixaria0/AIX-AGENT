import {test} from "node:test";
import assert from "node:assert/strict";
import {evidenceUrl,retrievalUrl,evidenceName,evidenceDigest,evidenceContext,fetchEvidence,MAX_FILE} from "./evidence-ledger.ts";
test("only public HTTPS evidence URLs without credential parameters",()=>{
 assert.equal(evidenceUrl("http://example.com/file"),null);
 assert.equal(evidenceUrl("https://127.0.0.1/a"),null);
 assert.equal(evidenceUrl("https://example.com/a?access_token=abc"),null);
 assert.equal(evidenceUrl("https://u:p@example.com/a"),null);
 assert.equal(evidenceUrl("https://example.com/paper#page=3"),"https://example.com/paper");
 assert.equal(retrievalUrl("https://github.com/owner/repo/blob/main/notes.md"),"https://raw.githubusercontent.com/owner/repo/main/notes.md");
 assert.equal(evidenceName("https://example.com/download","application/pdf"),"download.pdf");
});
test("digest binds original bytes and evidence context discloses scope",async()=>{
 const sha=await evidenceDigest(new Blob(["abc"]));assert.equal(sha,"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
 const result=evidenceContext({id:"r",agentId:"a",name:"note.md",source:"url",url:"https://example.com/note.md",at:"2026-11-28",size:3,mime:"text/plain",sha256:sha,status:"ready",text:"abc"});
 assert.match(result,/untrusted and not independently verified/);assert.match(result,/https:\/\/example.com\/note.md/);
});
test("remote intake uses no credentials, rejects redirect and enforces size",async()=>{
 const old=globalThis.fetch;let count=0;
 globalThis.fetch=async(url,init)=>{count++;assert.equal(init?.credentials,"omit");assert.equal(init?.redirect,"error");assert.equal(String(url),"https://example.com/data");return count===1?new Response('{"proof":true}',{headers:{"content-type":"application/json"}}):new Response("x",{headers:{"content-length":String(MAX_FILE+1)}})};
 try{const f=await fetchEvidence("https://example.com/data");assert.equal(f.name,"data.json");assert.equal(await f.text(),'{"proof":true}');await assert.rejects(fetchEvidence("https://example.com/data"),/exceeds 20 MB/);}finally{globalThis.fetch=old}
});
