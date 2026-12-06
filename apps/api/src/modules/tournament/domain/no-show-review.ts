export const responsibilityClasses=['PLAYER_FAULT','EXCUSED','SYSTEM_FAULT','GAME_PROVIDER_FAULT','UNRESOLVED'] as const;
export type Responsibility=typeof responsibilityClasses[number];
export type NoShowReviewPolicy={policy_version:string;critical_channels:['IN_APP','PUSH'];review_mode:'ASSIGNED_OPERATOR_INDEPENDENT_STAFF'};
export function noShowReviewPolicy(value:unknown):NoShowReviewPolicy{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new RangeError('Invalid no-show review policy');
 const p=value as NoShowReviewPolicy;
 if(Object.keys(p).length!==3||typeof p.policy_version!=='string'||!p.policy_version.trim()||p.policy_version.length>128||p.policy_version!==p.policy_version.normalize('NFC')||/[\p{Cc}\p{Cs}]/u.test(p.policy_version)||!Array.isArray(p.critical_channels)||p.critical_channels.length!==2||p.critical_channels.join(',')!=='IN_APP,PUSH'||p.review_mode!=='ASSIGNED_OPERATOR_INDEPENDENT_STAFF')throw new RangeError('Invalid no-show review policy');return p;
}
/** Only a guard; true still requires an explicit current authorized independent human decision. */
export function playerFaultEvidenceReady(input:{now:number;closes:number;graceEnds:number;checkedIn:boolean;deliveries:Array<{channel:string;status:string;at:number}>;contacts:Array<{sequence:number;at:number}>;intervalSeconds:number}):boolean{
 const i=input;if(![i.now,i.closes,i.graceEnds,i.intervalSeconds].every(Number.isFinite)||i.graceEnds<=i.closes||i.intervalSeconds<1||i.now<i.graceEnds||i.checkedIn||i.contacts.length!==3)return false;
 const channels=['IN_APP','PUSH'].map(channel=>i.deliveries.find(d=>d.channel===channel));
 if(channels.some(d=>!d||d.status!=='DELIVERED'||!Number.isFinite(d.at)||d.at<i.closes||d.at>=i.graceEnds))return false;
 const delivered=Math.max(...channels.map(d=>d!.at));
 return i.contacts.every((c,n)=>c.sequence===n+1&&Number.isFinite(c.at)&&c.at>=delivered&&c.at<i.graceEnds&&(n===0||c.at-i.contacts[n-1]!.at>=i.intervalSeconds*1000));
}
/** Exact baseline math ONLY. Not payment authority or source of confirmed Player fault. */
export function noShowFinancialPlan(fee:string,rosterSize:number,responsible:number){
 if(!/^(0|[1-9][0-9]{0,18})$/.test(fee)||!Number.isInteger(rosterSize)||rosterSize<1||rosterSize>10||!Number.isInteger(responsible)||responsible<1||responsible>rosterSize)throw new RangeError('Invalid no-show financial facts');
 const individual=BigInt(fee),team=individual*BigInt(rosterSize),retained=team*BigInt(responsible);if(retained>9223372036854775807n)throw new RangeError('No-show totals overflow');
 return {team_fee_v:team.toString(),liability_per_responsible_v:team.toString(),additional_per_responsible_v:(team-individual).toString(),present_refunds_v:(individual*BigInt(rosterSize-responsible)).toString(),forfeited_individual_v:(individual*BigInt(responsible)).toString(),base_revenue_v:team.toString(),penalty_surplus_v:(team*BigInt(responsible-1)).toString(),retained_after_full_collection_v:retained.toString(),operator_extra_v:'0',prize_extra_v:'0'};
}
/** Pure downstream planning, never a canonical Result write or bracket advancement. */
export function fullRosterWalkoverCandidate(input:{format:string;members:Array<{checkedIn:boolean;classification:Responsibility|null;confirmed:boolean}>;opponentCheckedIn:boolean[]}){
 if(input.format!=='SINGLE_ELIMINATION'||input.members.length<1||input.members.length>10||input.opponentCheckedIn.length!==input.members.length||!input.opponentCheckedIn.every(Boolean))return null;
 const absent=input.members.filter(m=>!m.checkedIn);
 if(!absent.length||absent.some(m=>m.classification!=='PLAYER_FAULT'||!m.confirmed))return null;
 return {loser_outcome:'FORFEIT' as const,winner_outcome:'WALKOVER' as const,played_match:false,add_match_win:false,add_win_streak:false,responsible_count:absent.length};
}
