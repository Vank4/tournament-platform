import {settlementAmount} from './sandbox-settlement.js';
export type PrizeShare={user_id:string;amount_v:string};
/** Assessment only. A reduction is never authority to debit a recipient. */
export function resultCorrectionImpact(original:PrizeShare[],proposed:PrizeShare[],prizeV:string,paid:boolean){
 const expected=settlementAmount(prizeV);
 const map=(rows:PrizeShare[])=>{if(rows.length>1280)throw new Error('Too many recipients');const m=new Map<string,bigint>();let total=0n;for(const r of rows){if(!r.user_id||m.has(r.user_id))throw new Error('Duplicate recipient');const v=settlementAmount(r.amount_v);m.set(r.user_id,v);total+=v;}if(total!==expected)throw new Error('Prize conservation required');return m;};
 const before=map(original),after=map(proposed);let increases=0n,reductions=0n;
 const recipients=[...new Set([...before.keys(),...after.keys()])].sort().map(user_id=>{const a=before.get(user_id)??0n,b=after.get(user_id)??0n,up=b>a?b-a:0n,down=a>b?a-b:0n;increases+=up;reductions+=down;return {user_id,original_v:a.toString(),proposed_v:b.toString(),increase_v:up.toString(),reduction_v:down.toString()};});
 if(increases!==reductions)throw new Error('Unbalanced redistribution');
 return {recipients,additional_funding_required_v:paid?increases.toString():'0',unrecovered_reductions_v:paid?reductions.toString():'0',execution_allowed:false as const};
}
