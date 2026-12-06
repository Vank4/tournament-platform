export interface QualificationPolicy {version:string;passingScore:number;expiryDays:number|null;}
export function assessQualification(score:number,policy:QualificationPolicy,now:Date) {
  if(!policy.version||!Number.isInteger(score)||score<0||score>10000||!Number.isInteger(policy.passingScore)||policy.passingScore<0||policy.passingScore>10000||
    (policy.expiryDays!==null&&(!Number.isInteger(policy.expiryDays)||policy.expiryDays<1||policy.expiryDays>3650))||!Number.isFinite(now.getTime()))throw new Error('Invalid reviewed qualification policy/assessment');
  const passed=score>=policy.passingScore;
  return {passed,assessedAt:now,expiresAt:passed&&policy.expiryDays!==null?new Date(now.getTime()+policy.expiryDays*86400000):null};
}
