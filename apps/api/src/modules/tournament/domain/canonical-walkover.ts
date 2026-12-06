import {fullRosterWalkoverCandidate,type Responsibility} from './no-show-review.js';
export type NoShowOutcomePolicy={policy_version:string;scope:'TWO_ENTRY_FINAL';required_players:'FULL_ROSTER'};
export function noShowOutcomePolicy(value:unknown):NoShowOutcomePolicy{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new RangeError('Invalid outcome policy');const p=value as NoShowOutcomePolicy;
 if(Object.keys(p).length!==3||typeof p.policy_version!=='string'||!p.policy_version.trim()||p.policy_version.length>128||p.policy_version!==p.policy_version.normalize('NFC')||/[\p{Cc}\p{Cs}]/u.test(p.policy_version)||p.scope!=='TWO_ENTRY_FINAL'||p.required_players!=='FULL_ROSTER')throw new RangeError('Invalid outcome policy');return p;
}
export interface WalkoverMember {roster_id:string;user_id:string;snapshot_id:string;hold_id:string|null;checked_in:boolean;review_id:string|null;classification:Responsibility|null;confirmed:boolean;proof_valid:boolean;}
export interface WalkoverEntry {entry_id:string;team_id:string;members:WalkoverMember[];}
/** Derived proposal from already authenticated/source-validated facts. Never itself a write capability. */
export function canonicalWalkoverPlan(entries:WalkoverEntry[],size:number){
 if(!Number.isInteger(size)||size<1||size>10||entries.length!==2||new Set(entries.map(e=>e.entry_id)).size!==2||new Set(entries.map(e=>e.team_id)).size!==2||entries.some(e=>e.members.length!==size))throw new RangeError('Exact two-entry roster required');
 const members=entries.flatMap(e=>e.members);for(const key of ['roster_id','user_id','snapshot_id'] as const)if(new Set(members.map(m=>m[key])).size!==members.length||members.some(m=>!m[key]))throw new RangeError('Unique canonical identity required');
 const winner=entries.find(e=>e.members.every(m=>m.checked_in)),loser=entries.find(e=>e.members.some(m=>!m.checked_in));
 if(!winner||!loser||winner.entry_id===loser.entry_id)throw new RangeError('Exactly one eligible full opponent required');
 const absent=loser.members.filter(m=>!m.checked_in);
 if(absent.some(m=>!m.proof_valid||!m.review_id)||new Set(absent.map(m=>m.review_id)).size!==absent.length||!fullRosterWalkoverCandidate({format:'SINGLE_ELIMINATION',members:loser.members.map(m=>({checkedIn:m.checked_in,classification:m.classification,confirmed:m.confirmed})),opponentCheckedIn:winner.members.map(m=>m.checked_in)}))throw new RangeError('Confirmed original evidence required');
 return {winner_entry_id:winner.entry_id,loser_entry_id:loser.entry_id,placements:[{entry_id:winner.entry_id,position:1},{entry_id:loser.entry_id,position:2}],responsible:absent.map(m=>({roster_id:m.roster_id,review_id:m.review_id!})).sort((a,b)=>a.roster_id.localeCompare(b.roster_id)),played_match:false,add_match_win:false,add_win_streak:false};
}
