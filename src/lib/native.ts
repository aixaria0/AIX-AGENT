export type NativeCapability={id:string;name:string;scope:string;revision:string};
export type NativeReceipt={schema:string;capability:string;engine:string;revision:string;scope:string;input_sha256:string;output_sha256:string;receipt_sha256:string;elapsed_ms:number;result:unknown};
export const nativeOrigin=()=>typeof location!=="undefined"&&location.origin==="http://127.0.0.1:8765";
export const nativeExamples:Record<string,unknown>={plan:{objective:"Review evidence integrity"},typed:{task:{id:"integer-test",kind:"integer-expression",inputs:{a:7,b:8,c:3}},candidate:"59"},redteam:{},omega:{},omega_v2:{fixture:"match"},vqe:{problem:"h2",qubits:2,layers:3,optimizer:"Adam",learningRate:.08,iterations:100,seed:42},memory:{operation:"recall",text:"evidence"},ritual:{control:true},council:{prompt:"What is deterministic replay?"},chat:{prompt:"What is deterministic replay?"}};
async function nativeRequest<T>(path:string,key:string,body?:unknown):Promise<T>{
 if(!nativeOrigin())throw Error("Native runtime is only available at the private loopback workspace.");
 const r=await fetch(path,{method:body===undefined?"GET":"POST",headers:{Authorization:"Bearer "+key,...(body===undefined?{}:{"Content-Type":"application/json"})},credentials:"omit",redirect:"error",signal:AbortSignal.timeout(160000),...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await r.json();if(!r.ok)throw Error(typeof data.error==="string"?data.error:"Native runtime rejected the request.");return data as T;
}
export const nativeCatalog=(key:string)=>nativeRequest<NativeCapability[]>("/v1/capabilities",key);
export const nativeRun=(key:string,capability:string,input:unknown)=>nativeRequest<NativeReceipt>("/v1/run",key,{capability,input});
