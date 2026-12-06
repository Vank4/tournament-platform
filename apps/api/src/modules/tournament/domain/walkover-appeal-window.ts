export type WalkoverFinalityPolicy={policy_version:string;appeal_window_seconds:86400;starts_at:'DECISION_NOTIFICATION_DELIVERED'};
export function walkoverFinalityPolicy(value:unknown):WalkoverFinalityPolicy{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new RangeError('Explicit original finality policy required');const p=value as WalkoverFinalityPolicy;
 if(Object.keys(p).sort().join()!=='appeal_window_seconds,policy_version,starts_at'||typeof p.policy_version!=='string'||!p.policy_version.trim()||p.policy_version.length>128||p.policy_version!==p.policy_version.normalize('NFC')||/[\p{Cc}\p{Cs}]/u.test(p.policy_version)||p.appeal_window_seconds!==86400||p.starts_at!=='DECISION_NOTIFICATION_DELIVERED')throw new RangeError('Original reviewed 24-hour appeal policy required');return p;
}
export type WalkoverAppealClock={policy:WalkoverFinalityPolicy;decision_notice_id:string;decision_at:string;delivered_at:string;server_now:string;blocking_appeal_count:number};
/** All times must come from owner/server evidence, never a client clock or requested/failed notification. */
export function walkoverAppealWindow(value:WalkoverAppealClock){
 const p=walkoverFinalityPolicy(value.policy),iso=(s:string)=>{if(typeof s!=='string')throw new RangeError('Server evidence timestamp required');const n=Date.parse(s);if(!Number.isSafeInteger(n)||new Date(n).toISOString()!==s)throw new RangeError('Canonical UTC timestamp required');return n;};
 const decision=iso(value.decision_at),delivered=iso(value.delivered_at),now=iso(value.server_now);
 if(typeof value.decision_notice_id!=='string'||!value.decision_notice_id.trim()||delivered<decision||now<delivered||!Number.isSafeInteger(value.blocking_appeal_count)||value.blocking_appeal_count<0)throw new RangeError('Delivered decision notice evidence required');
 const closes=delivered+p.appeal_window_seconds*1000;if(!Number.isSafeInteger(closes)||closes>8640000000000000)throw new RangeError('Appeal deadline overflow');
 return {policy_version:p.policy_version,decision_notice_id:value.decision_notice_id,closes_at:new Date(closes).toISOString(),ready:now>=closes&&value.blocking_appeal_count===0};
}
