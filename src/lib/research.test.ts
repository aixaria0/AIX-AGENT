import {test} from "node:test";
import assert from "node:assert/strict";
import {research} from "./research.ts";
test("search aggregates independent indexes, optional web search, and failures",async()=>{
 const old=globalThis.fetch;let calls=0;
 globalThis.fetch=async(url,init)=>{calls++;const u=String(url);
  if(u.includes("wikipedia"))return Response.json({query:{search:[{title:"Evidence",snippet:"Wiki snippet"}]}});
  if(u.includes("crossref"))return Response.json({message:{items:[{title:["Paper"],URL:"https://doi.org/10.0/test"}]}});
  if(u.includes("openalex"))return new Response("",{status:429});
  if(u.includes("github"))return Response.json({items:[{full_name:"a/b",html_url:"https://github.com/a/b",description:"repo"}]});
  assert.equal(new Headers(init?.headers).get("authorization"),"Bearer web-key");
  return Response.json({results:[{title:"Web result",url:"https://example.com/result",content:"snippet"}]});
 };
 try{assert.equal((await research("test",false,"")).text,"");assert.equal(calls,0);
 const report=await research("test",true,"web-key");assert.equal(calls,5);assert.match(report.text,/OpenAlex: unavailable/);assert.match(report.text,/Wiki snippet/);assert(report.sources.includes("https://doi.org/10.0/test"));assert(report.sources.includes("https://example.com/result"))}
 finally{globalThis.fetch=old}
});
