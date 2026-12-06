import {validatePrizePositions,type PrizePosition} from './sandbox-settlement.js';
export type ExceptionSettlementPolicy={policy_version:string;eligibility:'PRESENT_ONLY_EXCLUDE_RESPONSIBLE';split:'EQUAL_USER_ID_ASC'};
export function exceptionSettlementPolicy(value:unknown):ExceptionSettlementPolicy{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new RangeError('Explicit exception policy required');const p=value as ExceptionSettlementPolicy;
 if(Object.keys(p).length!==3||typeof p.policy_version!=='string'||!p.policy_version.trim()||p.policy_version.length>128||p.policy_version!==p.policy_version.normalize('NFC')||/[\p{Cc}\p{Cs}]/u.test(p.policy_version)||p.eligibility!=='PRESENT_ONLY_EXCLUDE_RESPONSIBLE'||p.split!=='EQUAL_USER_ID_ASC')throw new RangeError('Invalid exception policy');return p;
}
export interface WalkoverPrizeSource {exception_settlement?:ExceptionSettlementPolicy;settlement?:{prize_positions:PrizePosition[]};pricing:{prize_v:string;roster_size:number;required_entries:number};entries:Array<{entry_id:string;members:Array<{roster_id:string;user_id:string;snapshot_id:string;checked_in:boolean;classification:string|null;confirmed:boolean}>}>;plan:{placements:Array<{entry_id:string;position:number}>}};
export class NoEligiblePrizeRecipient extends Error{}
export function walkoverPrizePlan(source:WalkoverPrizeSource){
 const policy=exceptionSettlementPolicy(source.exception_settlement);if(!source.settlement||source.pricing.required_entries!==2||!Number.isInteger(source.pricing.roster_size)||source.pricing.roster_size<1||source.pricing.roster_size>10||source.entries.length!==2||source.plan.placements.length!==2||new Set(source.entries.map(e=>e.entry_id)).size!==2||new Set(source.plan.placements.map(p=>p.position)).size!==2||source.plan.placements.some(p=>![1,2].includes(p.position)))throw new RangeError('Exact two-entry prize source required');
 validatePrizePositions(source.settlement.prize_positions,2,source.pricing.prize_v);const all=source.entries.flatMap(e=>e.members);for(const key of ['user_id','roster_id','snapshot_id'] as const)if(all.some(m=>!m[key])||new Set(all.map(m=>m[key])).size!==all.length)throw new RangeError('Unique canonical member required');
 const awards:Array<{entry_id:string;user_id:string;roster_id:string;snapshot_id:string;position:number;amount_v:string}>=[];
 for(const e of [...source.entries].sort((a,b)=>a.entry_id<b.entry_id?-1:1)){
  const placement=source.plan.placements.filter(p=>p.entry_id===e.entry_id);if(placement.length!==1||e.members.length!==source.pricing.roster_size)throw new RangeError('Exact placement/roster required');
  const position=placement[0]!.position,prize=source.settlement.prize_positions.filter(p=>position>=p.position_from&&position<=p.position_to).reduce((n,p)=>n+BigInt(p.amount_v),0n);
  if(e.members.some(m=>m.checked_in&&m.classification==='PLAYER_FAULT'&&m.confirmed))throw new RangeError('Contradictory responsibility/attendance');
  const eligible=e.members.filter(m=>m.checked_in&&!(m.classification==='PLAYER_FAULT'&&m.confirmed)).sort((a,b)=>a.user_id<b.user_id?-1:1);if(prize>0n&&!eligible.length)throw new NoEligiblePrizeRecipient('No eligible recipient for original placement');if(!prize)continue;
  const each=prize/BigInt(eligible.length),remainder=prize%BigInt(eligible.length);for(const [index,m] of eligible.entries()){const amount=each+(BigInt(index)<remainder?1n:0n);if(amount>0n)awards.push({entry_id:e.entry_id,user_id:m.user_id,roster_id:m.roster_id,snapshot_id:m.snapshot_id,position,amount_v:amount.toString()});}
 }
 if(awards.reduce((n,a)=>n+BigInt(a.amount_v),0n)!==BigInt(source.pricing.prize_v))throw new RangeError('Original prize conservation required');return {policy,awards,prize_v:source.pricing.prize_v};
}
