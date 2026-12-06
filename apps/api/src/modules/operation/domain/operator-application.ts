export type ApplicationState='DRAFT'|'SUBMITTED'|'UNDER_REVIEW'|'APPROVED'|'REJECTED'|'WITHDRAWN';
export type OnboardingState='NOT_APPLIED'|'SUBMITTED'|'UNDER_REVIEW'|'VERIFICATION_REQUIRED'|'QUALIFICATION_REQUIRED'|'PROBATION'|'ACTIVE'|'REJECTED';
export type ReviewAction='START_REVIEW'|'APPROVE'|'REJECT';
export interface OnboardingPolicy {version:string;requireIdentity:boolean;requireAge:boolean;requirePayout:boolean;allowReapplyRejected:boolean;allowReapplyWithdrawn:boolean;}
export function reviewTransition(state:ApplicationState,action:ReviewAction,policy?:OnboardingPolicy) {
  if(action==='START_REVIEW'&&state==='SUBMITTED')return {state:'UNDER_REVIEW' as const,onboardingState:'UNDER_REVIEW' as const};
  if(state!=='UNDER_REVIEW')throw new Error('Invalid application transition');
  if(action==='REJECT')return {state:'REJECTED' as const,onboardingState:'REJECTED' as const};
  if(action!=='APPROVE'||!policy)throw new Error('Onboarding policy required');
  // No provider proof or qualification integration: approval cannot activate a role.
  return {state:'APPROVED' as const,onboardingState:policy.requireIdentity||policy.requireAge||policy.requirePayout?'VERIFICATION_REQUIRED' as const:'QUALIFICATION_REQUIRED' as const};
}
