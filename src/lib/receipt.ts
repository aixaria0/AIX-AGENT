export type CandidateTrace={provider:string;model:string;ok:boolean;elapsedMs:number;answerSha256:string};
export type RunReceipt={schema:"aix-run-v1";id:string;at:string;mode:"parallel"|"fast"|"deliberate";elapsedMs:number;inputSha256:string;sourceSha256:string;sourceCount:number;candidates:CandidateTrace[];review:"not-requested"|"model-review"|"unavailable";digest:string};
export async function hashText(text:string){const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("")}
export async function sealReceipt(input:Omit<RunReceipt,"digest">):Promise<RunReceipt>{return {...input,digest:await hashText(JSON.stringify(input))}}
export async function verifyReceipt(receipt:RunReceipt){const {digest,...body}=receipt;return typeof digest==="string"&&await hashText(JSON.stringify(body))===digest}
