import type {Turn,LedgerItem} from "./portable.ts";
export type MemoryHit={id:string;kind:string;text:string;score:number};
const tokens=(text:string)=>new Set((text.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu)??[]).filter(t=>!["the","and","with","what","this","that","from","have","برای","این","های","است"].includes(t)));
export function recallMemory(query:string,history:Turn[],ledger:LedgerItem[],recent=12):MemoryHit[]{
 const q=tokens(query);if(!q.size)return [];
 const old=history.slice(0,Math.max(0,history.length-recent));
 const candidates=[...old.map(t=>({id:t.id,kind:t.role,text:t.text,weight:t.role==="user"?1:.8})),...ledger.map(t=>({id:t.id,kind:t.kind,text:t.text,weight:t.kind==="decision"?1.2:1}))];
 const hits:MemoryHit[]=[];
 for(const x of candidates){const words=tokens(x.text);let overlap=0;for(const t of q)if(words.has(t))overlap++;
  if(!overlap)continue;
  hits.push({id:x.id,kind:x.kind,text:x.text.slice(0,1200),score:Number((overlap/Math.sqrt(q.size*Math.max(1,words.size))*x.weight).toFixed(5))});}
 return hits.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,5);
}
