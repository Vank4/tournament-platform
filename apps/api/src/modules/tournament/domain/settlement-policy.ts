export interface SettlementPolicy {
 policy_version:string;pricing_plan_id:string;split:'EQUAL_USER_ID_ASC';
 prize_positions:Array<{position_from:number;position_to:number;amount_v:string}>;
}
export function settlementPolicy(value:unknown,capacity:number,prize:string):SettlementPolicy{
 if(typeof (value as SettlementPolicy)?.policy_version==='string'&&(value as SettlementPolicy).policy_version!==(value as SettlementPolicy).policy_version.normalize('NFC'))throw new Error('Settlement policy must be NFC');
 const p=value as SettlementPolicy;if(!p||typeof p!=='object'||Object.keys(p).sort().join()!=='policy_version,pricing_plan_id,prize_positions,split'||typeof p.policy_version!=='string'||!p.policy_version.trim()||p.policy_version.length>128||p.split!=='EQUAL_USER_ID_ASC'||!/^([a-f0-9]{8}-){1}[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(p.pricing_plan_id)||!Array.isArray(p.prize_positions)||p.prize_positions.length>128)throw new Error('Invalid settlement policy');
 const seen=new Set<number>();let total=0n;
 for(const row of p.prize_positions){if(!row||Object.keys(row).sort().join()!=='amount_v,position_from,position_to'||!Number.isSafeInteger(row.position_from)||!Number.isSafeInteger(row.position_to)||row.position_from<1||row.position_to<row.position_from||row.position_to>capacity||typeof row.amount_v!=='string'||!/^[1-9][0-9]{0,18}$/.test(row.amount_v)||BigInt(row.amount_v)>9223372036854775807n)throw new Error('Invalid fixed prize');
  for(let i=row.position_from;i<=row.position_to;i++){if(seen.has(i))throw new Error('Overlapping prize');seen.add(i);total+=BigInt(row.amount_v);}}
 if(total!==BigInt(prize))throw new Error('Prize sum mismatch');return p;
}
