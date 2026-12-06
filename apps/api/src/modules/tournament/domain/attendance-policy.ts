export interface AttendancePolicy {
 policy_version:string; opens_at:string; closes_at:string; grace_seconds:number;
 required_contact_attempts:3; contact_interval_seconds:number;
}
export function attendancePolicy(value:unknown,schedule?:{final_lock_at:string;starts_at:string;player_busy_until:string}):AttendancePolicy {
 if(!value||typeof value!=='object'||Array.isArray(value))throw new RangeError('Invalid attendance policy');
 const p=value as AttendancePolicy;
 const keys=['policy_version','opens_at','closes_at','grace_seconds','required_contact_attempts','contact_interval_seconds'];
 if(Object.keys(p).length!==keys.length||keys.some(k=>!Object.hasOwn(p,k))||typeof p.policy_version!=='string'||!p.policy_version.trim()||p.policy_version.length>128||p.policy_version!==p.policy_version.normalize('NFC')||/[\p{Cc}\p{Cs}]/u.test(p.policy_version))throw new RangeError('Invalid attendance policy');
 const date=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
 if(!date(p.opens_at)||!date(p.closes_at)||Date.parse(p.opens_at)>=Date.parse(p.closes_at)||!Number.isInteger(p.grace_seconds)||p.grace_seconds<1||p.grace_seconds>3600||p.required_contact_attempts!==3||!Number.isInteger(p.contact_interval_seconds)||p.contact_interval_seconds<1||p.contact_interval_seconds>600||p.grace_seconds<2*p.contact_interval_seconds)throw new RangeError('Invalid attendance timing');
 if(schedule&&(Date.parse(p.opens_at)<Date.parse(schedule.final_lock_at)||Date.parse(p.closes_at)>Date.parse(schedule.starts_at)||Date.parse(p.closes_at)+p.grace_seconds*1000>Date.parse(schedule.player_busy_until)))throw new RangeError('Attendance outside original schedule');
 return p;
}
export function attendancePhase(policy:AttendancePolicy,now:number,checkedIn:boolean){
 if(checkedIn)return 'CHECKED_IN' as const;
 if(now<Date.parse(policy.opens_at))return 'NOT_OPEN' as const;
 if(now<Date.parse(policy.closes_at))return 'AWAITING_CHECK_IN' as const;
 return now<Date.parse(policy.closes_at)+policy.grace_seconds*1000?'MISSING' as const:'GRACE_EXPIRED' as const;
}
