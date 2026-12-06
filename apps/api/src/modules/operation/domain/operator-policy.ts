import type {OnboardingState} from './operator-application.js';
export type TrustTier='PROBATION'|'QUALIFIED'|'TRUSTED';
type Window={start:number;end:number};
export interface AssignmentPolicy {
  version:string;minimumTier:TrustTier;minimumReliabilityBp:number;
  requireIdentity:boolean;requireAge:boolean;requirePayout:boolean;
  allowProbationManualLowRisk:boolean;allowProbationAutoLowRisk:boolean;
}
export interface AssignmentFacts {
  accountActive:boolean;emailVerified:boolean;currentRules:boolean;blockingSanction:boolean;
  profileStatus:'ACTIVE'|'SUSPENDED'|'REVOKED'|null;onboarding:OnboardingState;tier:TrustTier|null;
  identityVerified:boolean;ageVerified:boolean;payoutVerified:boolean;
  gameId:string;modeId:string;ruleVersion:string;now:number;
  qualification:{gameId:string;modeId:string;ruleVersion:string;expiresAt:number|null}|null;
  source:'SELF_REGISTERED'|'AUTO_ASSIGNED'|'ADMIN_ASSIGNED';highRisk:boolean;
  reliabilityBp:number;busy:Window;availability:readonly Window[];commitments:readonly Window[];participantInTournament:boolean;
}
const rank:Record<TrustTier,number>={PROBATION:0,QUALIFIED:1,TRUSTED:2};
const bp=(v:number)=>Number.isSafeInteger(v)&&v>=0&&v<=10000;
const validWindow=(w:Window)=>Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.start<w.end;
export function assignmentEligibility(f:AssignmentFacts,p:AssignmentPolicy):{allowed:boolean;reason:string|null} {
  if(!p.version||!Object.hasOwn(rank,p.minimumTier)||!bp(p.minimumReliabilityBp))throw new Error('Reviewed assignment policy required');
  const deny=(reason:string)=>({allowed:false,reason});
  if(!Number.isFinite(f.now)||!['SELF_REGISTERED','AUTO_ASSIGNED','ADMIN_ASSIGNED'].includes(f.source))return deny('OPERATOR_APPLICATION_NOT_ELIGIBLE');
  if(!f.accountActive||!f.emailVerified||!f.currentRules||f.blockingSanction||!f.profileStatus)return deny('OPERATOR_APPLICATION_NOT_ELIGIBLE');
  if(f.profileStatus!=='ACTIVE')return deny('OPERATOR_SUSPENDED');
  if((p.requireIdentity&&!f.identityVerified)||(p.requireAge&&!f.ageVerified)||(p.requirePayout&&!f.payoutVerified)||f.onboarding==='VERIFICATION_REQUIRED')return deny('OPERATOR_VERIFICATION_REQUIRED');
  if(!['PROBATION','ACTIVE'].includes(f.onboarding))return deny('OPERATOR_QUALIFICATION_REQUIRED');
  const q=f.qualification;
  if(!q||q.gameId!==f.gameId||q.modeId!==f.modeId||q.ruleVersion!==f.ruleVersion||(q.expiresAt!==null&&(!Number.isFinite(q.expiresAt)||q.expiresAt<=f.now)))return deny('OPERATOR_QUALIFICATION_REQUIRED');
  if(!f.tier||!Object.hasOwn(rank,f.tier)||rank[f.tier]<rank[p.minimumTier])return deny('OPERATOR_PROBATION_RESTRICTED');
  if(f.tier==='PROBATION'&&(f.highRisk||(f.source==='AUTO_ASSIGNED'?!p.allowProbationAutoLowRisk:!p.allowProbationManualLowRisk)))return deny('OPERATOR_PROBATION_RESTRICTED');
  if(!bp(f.reliabilityBp)||f.reliabilityBp<p.minimumReliabilityBp)return deny('OPERATOR_APPLICATION_NOT_ELIGIBLE');
  if(f.participantInTournament)return deny('FORBIDDEN');
  if(!validWindow(f.busy)||f.availability.some(w=>!validWindow(w))||f.commitments.some(w=>!validWindow(w)))return deny('OPERATOR_SCHEDULE_CONFLICT');
  if(f.commitments.some(w=>w.start<f.busy.end&&f.busy.start<w.end))return deny('OPERATOR_SCHEDULE_CONFLICT');
  let covered=f.busy.start;
  for(const w of [...f.availability].sort((a,b)=>a.start-b.start)){if(w.start<=covered&&w.end>covered)covered=w.end;}
  if(covered<f.busy.end)return deny('OPERATOR_SCHEDULE_CONFLICT');
  return {allowed:true,reason:null};
}
export interface ReviewFacts {tournamentCompleted:boolean;assignmentCompleted:boolean;eligibleRosterMember:boolean;actualCompletedOperator:boolean;existingReview:boolean;rating:number;now:number;editDeadline:number;}
export function operatorReviewEligibility(f:ReviewFacts,editing=false):string|null {
  if(!f.tournamentCompleted||!f.assignmentCompleted||!f.eligibleRosterMember||!f.actualCompletedOperator)return 'OPERATOR_REVIEW_NOT_ELIGIBLE';
  if(!Number.isInteger(f.rating)||f.rating<1||f.rating>5)throw new Error('Rating must be 1..5');
  if(editing&&(!Number.isFinite(f.editDeadline)||!Number.isFinite(f.now)||f.now>=f.editDeadline))return 'OPERATOR_REVIEW_WINDOW_CLOSED';
  if(editing&&!f.existingReview)return 'OPERATOR_REVIEW_NOT_ELIGIBLE';
  if(!editing&&f.existingReview)return 'OPERATOR_REVIEW_ALREADY_EXISTS';
  return null;
}
export const reputationComponents=['completion','cancel','onTime','quality','rating','experience'] as const;
type Component=typeof reputationComponents[number];
export interface ReputationPolicy {version:string;weights:Record<Component,number>;minimumReviewCount:number;lowConfidenceRatingBp:number;star1Bp:number;star5Bp:number;}
export function reputationProjection(scores:Omit<Record<Component,number>,'rating'>,ratings:readonly number[],p:ReputationPolicy) {
  if(!p.version||!Number.isSafeInteger(p.minimumReviewCount)||p.minimumReviewCount<1||!bp(p.lowConfidenceRatingBp)||!bp(p.star1Bp)||!bp(p.star5Bp)||p.star1Bp>p.star5Bp||
    reputationComponents.some(k=>!Number.isInteger(p.weights[k])||p.weights[k]<0||p.weights[k]>100)||reputationComponents.reduce((n,k)=>n+p.weights[k],0)!==100||p.weights.rating>10||
    reputationComponents.some(k=>k!=='rating'&&!bp(scores[k]))||ratings.some(r=>!Number.isInteger(r)||r<1||r>5))throw new Error('Invalid reviewed reputation policy/facts');
  const count=ratings.length,total=ratings.reduce((sum,r)=>sum+BigInt(r),0n),confident=count>=p.minimumReviewCount;
  const ratingBp=confident?p.star1Bp+Number((total-BigInt(count))*BigInt(p.star5Bp-p.star1Bp)/(4n*BigInt(count))):p.lowConfidenceRatingBp;
  const values={...scores,rating:ratingBp};let weighted=0n;
  for(const key of reputationComponents)weighted+=BigInt(values[key])*BigInt(p.weights[key]);
  return {policy_version:p.version,reliability_bp:Number(weighted/100n),player_rating_average_bp:count?Number(total*10000n/BigInt(count)):null,review_count:count,rating_confident:confident};
}
