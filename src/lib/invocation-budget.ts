/** Synchronous reservation before each model HTTP attempt (including retries). */
export class InvocationBudget {
 readonly limit:number;
 private used=0;
 constructor(limit:number){if(!Number.isInteger(limit)||limit<1||limit>40)throw Error("Invalid request limit");this.limit=limit}
 reserve=():boolean=>{if(this.used>=this.limit)return false;this.used++;return true}
 get count(){return this.used}
}
export type ReserveInvocation=()=>boolean;
