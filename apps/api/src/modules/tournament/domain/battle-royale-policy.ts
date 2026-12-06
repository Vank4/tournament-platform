import {RegistrationContractError} from './registration-contract.js';
export type BrPolicy={policy_version:string;entry_count:number;scoring:'PLACEMENT_ONLY'|'POINTS';rank_points:number[];kill_points:number;max_kills:number;penalty_rules:{code:string;points:number;max_count:number}[];tie_break:('TOTAL_POINTS_DESC'|'KILLS_DESC'|'PLACEMENT_ASC')[];dispute_seconds:number;review_required:true};
export type BrPlacement={entry_id:string;placement:number;kills:number;penalties:{code:string;count:number}[]};
export type BrScore=BrPlacement&{rankPoints:number;killPoints:number;penaltyPoints:number;totalPoints:number;rank:number};
function invalid():never{throw new RegistrationContractError();}
function fields(v:unknown,keys:string[]):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join()!==[...keys].sort().join())invalid();return v as Record<string,unknown>;}
function integer(v:unknown,min:number,max:number):number{if(!Number.isSafeInteger(v)||Number(v)<min||Number(v)>max)invalid();return Number(v);}
export function battleRoyalePolicy(v:unknown):BrPolicy{
 const p=fields(v,['policy_version','entry_count','scoring','rank_points','kill_points','max_kills','penalty_rules','tie_break','dispute_seconds','review_required']);
 if(typeof p.policy_version!=='string'||!/^[A-Za-z0-9_.:-]{1,128}$/.test(p.policy_version)||!['PLACEMENT_ONLY','POINTS'].includes(String(p.scoring))||p.review_required!==true)invalid();
 const n=integer(p.entry_count,2,128);integer(p.kill_points,0,10000);integer(p.max_kills,0,10000);integer(p.dispute_seconds,1,604800);
 if(!Array.isArray(p.rank_points)||p.rank_points.length!==n)invalid();p.rank_points.forEach(v=>integer(v,0,1000000));
 if(!Array.isArray(p.penalty_rules)||p.penalty_rules.length>32)invalid();const codes=new Set<string>();
 for(const v of p.penalty_rules){const r=fields(v,['code','points','max_count']);if(typeof r.code!=='string'||!/^[A-Z][A-Z0-9_]{0,47}$/.test(r.code)||codes.has(r.code))invalid();codes.add(r.code);integer(r.points,1,100000);integer(r.max_count,1,100);}
 if(!Array.isArray(p.tie_break)||p.tie_break.length<1||p.tie_break.length>3||new Set(p.tie_break).size!==p.tie_break.length||p.tie_break.at(-1)!=='PLACEMENT_ASC'||p.tie_break.some(v=>!['TOTAL_POINTS_DESC','KILLS_DESC','PLACEMENT_ASC'].includes(v)))invalid();
 if(p.scoring==='PLACEMENT_ONLY'&&(p.kill_points!==0||p.max_kills!==0||p.rank_points.some(v=>v!==0)||p.penalty_rules.length||p.tie_break.join()!=='PLACEMENT_ASC'))invalid();
 if(p.scoring==='POINTS'&&p.tie_break[0]!=='TOTAL_POINTS_DESC')invalid();return v as BrPolicy;
}
export function scoreBattleRoyale(policy:BrPolicy,entries:readonly string[],input:unknown):BrScore[]{
 const p=battleRoyalePolicy(policy);if(entries.length!==p.entry_count||new Set(entries).size!==entries.length||!Array.isArray(input)||input.length!==entries.length)invalid();
 const seen=new Set<string>(),places=new Set<number>();const scores=input.map(v=>{const r=fields(v,['entry_id','placement','kills','penalties']);
  if(typeof r.entry_id!=='string'||!entries.includes(r.entry_id)||seen.has(r.entry_id))invalid();seen.add(r.entry_id);const placement=integer(r.placement,1,p.entry_count);if(places.has(placement))invalid();places.add(placement);const kills=integer(r.kills,0,p.max_kills);
  if(!Array.isArray(r.penalties)||r.penalties.length>p.penalty_rules.length)invalid();const penalties:{code:string;count:number}[]=[],used=new Set<string>();let penaltyPoints=0;
  for(const value of r.penalties){const d=fields(value,['code','count']),rule=p.penalty_rules.find(c=>c.code===d.code);if(!rule||used.has(rule.code))invalid();used.add(rule.code);const count=integer(d.count,1,rule.max_count);penalties.push({code:rule.code,count});penaltyPoints+=rule.points*count;}
  penalties.sort((a,b)=>a.code.localeCompare(b.code));const rankPoints=p.rank_points[placement-1]!,killPoints=kills*p.kill_points;
  return {entry_id:r.entry_id,placement,kills,penalties,rankPoints,killPoints,penaltyPoints,totalPoints:rankPoints+killPoints-penaltyPoints,rank:0};
 });
 scores.sort((a,b)=>{for(const key of p.tie_break){const difference=key==='TOTAL_POINTS_DESC'?b.totalPoints-a.totalPoints:key==='KILLS_DESC'?b.kills-a.kills:a.placement-b.placement;if(difference)return difference;}return 0;});
 return scores.map((r,i)=>({...r,rank:i+1}));
}
