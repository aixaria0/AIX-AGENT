export type CandidateTrace={provider:string;model:string;ok:boolean;elapsedMs:number;answerSha256:string};
export type RunReceipt={schema:"aix-run-v1";id:string;at:string;mode:"parallel"|"fast"|"deliberate";elapsedMs:number;inputSha256:string;sourceSha256:string;sourceCount:number;candidates:CandidateTrace[];review:"not-requested"|"model-review"|"unavailable";attempts?:{used:number;limit:number};digest:string};
export async function hashText(text:string){const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("")}
export async function sealReceipt(input:Omit<RunReceipt,"digest">):Promise<RunReceipt>{return {...input,digest:await hashText(JSON.stringify(input))}}
export async function verifyReceipt(receipt:RunReceipt){const {digest,...body}=receipt;return typeof digest==="string"&&await hashText(JSON.stringify(body))===digest}
export function validReceiptShape(x:unknown):x is RunReceipt{
 if(!x||typeof x!=="object"||Array.isArray(x))return false;
 const r=x as RunReceipt;const hash=(s:unknown)=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
 const count=(n:unknown)=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
 return r.schema==="aix-run-v1"&&typeof r.id==="string"&&r.id.length<=100&&typeof r.at==="string"&&Number.isFinite(Date.parse(r.at))&&["parallel","fast","deliberate"].includes(r.mode)&&count(r.elapsedMs)&&count(r.sourceCount)&&hash(r.inputSha256)&&hash(r.sourceSha256)&&hash(r.digest)&&["not-requested","model-review","unavailable"].includes(r.review)&&(r.attempts===undefined||(r.attempts&&count(r.attempts.used)&&count(r.attempts.limit)&&r.attempts.limit>=1&&r.attempts.limit<=40&&r.attempts.used<=r.attempts.limit))&&Array.isArray(r.candidates)&&r.candidates.length<=9&&r.candidates.every(c=>c&&typeof c.provider==="string"&&c.provider.length<=120&&typeof c.model==="string"&&c.model.length<=240&&typeof c.ok==="boolean"&&count(c.elapsedMs)&&hash(c.answerSha256));
}
export async function auditReceipt(x:unknown,expectedDigest?:string){
 if(!validReceiptShape(x))return {status:"INVALID_SCHEMA",negativeControl:false};
 if(expectedDigest&&x.digest!==expectedDigest)return {status:"PIN_MISMATCH",negativeControl:false};
 if(!await verifyReceipt(x))return {status:"DIGEST_MISMATCH",negativeControl:false};
 const negativeControl=!await verifyReceipt({...x,elapsedMs:x.elapsedMs+1});
 return {status:negativeControl?"INTEGRITY_MATCH":"CONTROL_FAILED",negativeControl};
}
