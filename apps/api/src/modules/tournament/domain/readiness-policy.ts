export type ReadinessPolicy={policy_version:string;reminder_minutes_before_start:number[]};
export function readinessPolicy(value:unknown):ReadinessPolicy{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new RangeError('Invalid readiness policy');
 const v=value as Record<string,unknown>;
 if(Object.keys(v).length!==2||typeof v.policy_version!=='string'||!v.policy_version.trim()||v.policy_version.length>128||/[\p{Cc}\p{Cs}]/u.test(v.policy_version)||v.policy_version!==v.policy_version.normalize('NFC')||!Array.isArray(v.reminder_minutes_before_start)||v.reminder_minutes_before_start.length>8)throw new RangeError('Invalid readiness policy');
 const offsets=v.reminder_minutes_before_start as number[];
 if(offsets.some((n,i)=>!Number.isInteger(n)||n<1||n>10080||i>0&&n>=offsets[i-1]!))throw new RangeError('Invalid readiness offsets');
 return value as ReadinessPolicy;
}
export type ReadinessState='PENDING'|'READY_CONFIRMED'|'ISSUE_REPORTED'|'NO_RESPONSE';
export function readinessState(response:{state:'READY_CONFIRMED'|'ISSUE_REPORTED'}|undefined,now:number,closes:number):ReadinessState{return response?.state??(now>=closes?'NO_RESPONSE':'PENDING');}
export function latestDueReminder(policy:ReadinessPolicy,opened:number,closes:number,now:number):number|undefined{
 if(now>=closes)return undefined;
 return policy.reminder_minutes_before_start.filter(n=>closes-n*60000>=opened&&closes-n*60000<=now).at(-1);
}
