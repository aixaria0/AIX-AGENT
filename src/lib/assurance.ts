/** Bounded local assurance: deterministic predicates, never model consensus. */
type Task = {kind:"integer";a:number;b:number;c:number}|{kind:"state";initial:number;operations:["add"|"multiply"|"set",number][]}|{kind:"reachability";edges:[number,number][];start:number;target:number};
export type Verdict={status:"SUPPORTED_WITHIN_SCOPE"|"CONTRADICTED"|"INVALID";expected?:string;reason:string;negativeControl?:boolean};
function record(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==="object"&&!Array.isArray(v)}
function exact(v:Record<string,unknown>,keys:string[]){return Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))}
function bounded(v:unknown,max:number):v is number{return typeof v==="number"&&Number.isInteger(v)&&v>=0&&v<=max}
export function parseTask(raw:unknown):Task{
 if(!record(raw))throw Error("Expected a task object");
 if(raw.kind==="integer"&&exact(raw,["kind","a","b","c"])&&bounded(raw.a,99)&&bounded(raw.b,99)&&bounded(raw.c,99))return raw as Task;
 if(raw.kind==="state"&&exact(raw,["kind","initial","operations"])&&bounded(raw.initial,99)&&Array.isArray(raw.operations)&&raw.operations.length>=1&&raw.operations.length<=4&&raw.operations.every(x=>Array.isArray(x)&&x.length===2&&["add","multiply","set"].includes(x[0])&&bounded(x[1],20)))return raw as Task;
 if(raw.kind==="reachability"&&exact(raw,["kind","edges","start","target"])&&bounded(raw.start,9)&&bounded(raw.target,9)&&Array.isArray(raw.edges)&&raw.edges.length<=12&&raw.edges.every(x=>Array.isArray(x)&&x.length===2&&bounded(x[0],9)&&bounded(x[1],9))&&new Set(raw.edges.map(e=>e.join(":"))).size===raw.edges.length)return raw as Task;
 throw Error("Unsupported or out-of-bounds typed task");
}
function expected(t:Task):string{
 if(t.kind==="integer"){let result=t.c;for(let i=0;i<t.b;i++)result+=t.a;return String(result)}
 if(t.kind==="state"){let value=t.initial;for(const [op,n] of t.operations)value=op==="set"?n:op==="add"?value+n:value*n;return String(value)}
 const reachable=Array.from({length:10},(_,i)=>Array.from({length:10},(_,j)=>i===j));
 for(const [a,b] of t.edges)reachable[a][b]=true;
 for(let k=0;k<10;k++)for(let i=0;i<10;i++)for(let j=0;j<10;j++)reachable[i][j] ||= reachable[i][k]&&reachable[k][j];
 return reachable[t.start][t.target]?"YES":"NO";
}
export function checkTask(task:unknown,candidate:unknown):Verdict{
 try{
  const reference=expected(parseTask(task));
  if(typeof candidate!=="string"||candidate.length>1024)return {status:"INVALID",reason:"Candidate must be a bounded text value."};
  const matches=(answer:string)=>answer.trim().toUpperCase()===reference;
  const mutated=reference==="YES"?"NO":reference==="NO"?"YES":String(Number(reference)+1);
  return {status:matches(candidate)?"SUPPORTED_WITHIN_SCOPE":"CONTRADICTED",expected:reference,negativeControl:!matches(mutated),reason:"Deterministic comparison for the declared task only; no general claim of truth or model correctness."};
 }catch(e){return {status:"INVALID",reason:e instanceof Error?e.message:"Invalid task"}}
}
export function verificationCommand(text:string):string|null{
 if(!/^verify:\s*/i.test(text.trim()))return null;
 try{const raw=JSON.parse(text.trim().replace(/^verify:\s*/i,""));if(!record(raw)||!exact(raw,["task","candidate"]))throw Error("Use a JSON object with task and candidate.");return JSON.stringify(checkTask(raw.task,raw.candidate),null,2)}
 catch(e){return "Verification rejected: "+(e instanceof Error?e.message:"Invalid JSON")}
}
