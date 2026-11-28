import {execFileSync} from "node:child_process";
import {writeFileSync,mkdirSync} from "node:fs";
import {catalogFrom} from "../src/lib/catalog.ts";
const sources={openrouter:"https://openrouter.ai/api/v1/models",nanogpt:"https://api.nano-gpt.com/api/v1/models?detailed=true",nvidia:"https://integrate.api.nvidia.com/v1/models"};
mkdirSync("public/catalogs",{recursive:true});
for(const [name,url] of Object.entries(sources)){
 try{
 const raw=JSON.parse(execFileSync("curl",["-fsS","--max-time","30",url],{maxBuffer:16*1024*1024,encoding:"utf8"}));
 const catalog=catalogFrom(raw,new URL(url).hostname,url);
 if(!catalog.models.length)throw Error("empty catalog");
 writeFileSync("public/catalogs/"+name+".json",JSON.stringify(catalog));
 console.log(name,catalog.models.length,catalog.complete,catalog.fetchedAt);
 }catch(e){console.error(name,"snapshot unavailable:",e.message);process.exitCode=1;}
}
