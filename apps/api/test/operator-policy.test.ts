import assert from 'node:assert/strict';
import test from 'node:test';
import {reviewTransition} from '../src/modules/operation/domain/operator-application.js';
import {assignmentEligibility,operatorReviewEligibility,reputationProjection,type AssignmentFacts,type AssignmentPolicy} from '../src/modules/operation/domain/operator-policy.js';
import {emptyApplicationBody,reviewFields,applicationRevision} from '../src/modules/operation/infrastructure/local-operator-service.js';
const policy:AssignmentPolicy={version:'test-only-v1',minimumTier:'QUALIFIED',minimumReliabilityBp:8000,requireIdentity:true,requireAge:true,requirePayout:false,allowProbationManualLowRisk:true,allowProbationAutoLowRisk:false};
const facts:AssignmentFacts={accountActive:true,emailVerified:true,currentRules:true,blockingSanction:false,profileStatus:'ACTIVE',onboarding:'ACTIVE',tier:'QUALIFIED',identityVerified:true,ageVerified:true,payoutVerified:false,
  gameId:'game-a',modeId:'mode-a',ruleVersion:'rule-v1',now:10,qualification:{gameId:'game-a',modeId:'mode-a',ruleVersion:'rule-v1',expiresAt:100},source:'AUTO_ASSIGNED',highRisk:false,reliabilityBp:9000,busy:{start:20,end:40},availability:[{start:0,end:30},{start:30,end:50}],commitments:[{start:0,end:20}],participantInTournament:false};
test('Operator DTOs reject identity/provider/tier/status injection and non-revision commands',()=>{
  emptyApplicationBody({});for(const v of [{verified:true},{tier:'TRUSTED'},{user_id:'other'},{kyc_payload:{}},{profile_status:'ACTIVE'}])assert.throws(()=>emptyApplicationBody(v));
  assert.throws(()=>applicationRevision({expected_revision:'1'}));assert.throws(()=>reviewFields({action:'APPROVE',reason:'ok',expected_revision:1,identity_verified:true}));
  assert.throws(()=>reviewFields({action:'GRANT_TRUSTED',reason:'ok',expected_revision:1}));
});
test('Operator application approval only enters required gates, never ACTIVE/trust/qualification',()=>{
  const p={version:'test-policy',requireIdentity:true,requireAge:false,requirePayout:false,allowReapplyRejected:false,allowReapplyWithdrawn:false};
  assert.equal(reviewTransition('SUBMITTED','START_REVIEW').state,'UNDER_REVIEW');
  assert.equal(reviewTransition('UNDER_REVIEW','APPROVE',p).onboardingState,'VERIFICATION_REQUIRED');
  assert.equal(reviewTransition('UNDER_REVIEW','APPROVE',{...p,requireIdentity:false}).onboardingState,'QUALIFICATION_REQUIRED');
  assert.throws(()=>reviewTransition('SUBMITTED','APPROVE',p));assert.throws(()=>reviewTransition('APPROVED','REJECT',p));assert.throws(()=>reviewTransition('UNDER_REVIEW','APPROVE'));
});
test('Assignment guard checks scoped qualification, hard status, verification and self-participation even for Admin',()=>{
  assert.equal(assignmentEligibility(facts,policy).allowed,true);
  for(const change of [{profileStatus:'SUSPENDED' as const},{accountActive:false},{identityVerified:false},{qualification:{...facts.qualification!,modeId:'other'}},{qualification:{...facts.qualification!,expiresAt:10}},{participantInTournament:true},{currentRules:false}])assert.equal(assignmentEligibility({...facts,...change,source:'ADMIN_ASSIGNED'},policy).allowed,false);
});
test('Probation and full busy-window conflicts are enforced separately from reputation stars',()=>{
  const probation={...facts,tier:'PROBATION' as const,onboarding:'PROBATION' as const};const p={...policy,minimumTier:'PROBATION' as const};
  assert.equal(assignmentEligibility(probation,p).reason,'OPERATOR_PROBATION_RESTRICTED');
  assert.equal(assignmentEligibility({...probation,source:'SELF_REGISTERED'},p).allowed,true);
  assert.equal(assignmentEligibility({...probation,source:'ADMIN_ASSIGNED',highRisk:true},p).allowed,false);
  assert.equal(assignmentEligibility({...facts,commitments:[{start:39,end:50}]},policy).reason,'OPERATOR_SCHEDULE_CONFLICT');
  assert.equal(assignmentEligibility({...facts,availability:[{start:0,end:29},{start:30,end:50}]},policy).allowed,false);
});
test('Review guards deny outsiders, uncompleted assignments, duplicates and expired edits',()=>{
  const f={tournamentCompleted:true,assignmentCompleted:true,eligibleRosterMember:true,actualCompletedOperator:true,existingReview:false,rating:1,now:10,editDeadline:20};
  assert.equal(operatorReviewEligibility(f),null);
  for(const key of ['tournamentCompleted','assignmentCompleted','eligibleRosterMember','actualCompletedOperator'] as const)assert.equal(operatorReviewEligibility({...f,[key]:false}),'OPERATOR_REVIEW_NOT_ELIGIBLE');
  assert.equal(operatorReviewEligibility({...f,existingReview:true}),'OPERATOR_REVIEW_ALREADY_EXISTS');
  assert.equal(operatorReviewEligibility({...f,existingReview:true,now:20},true),'OPERATOR_REVIEW_WINDOW_CLOSED');
  assert.throws(()=>operatorReviewEligibility({...f,rating:0}));
});
test('Versioned reputation caps rating weight, separates stars/reliability and never emits a sanction',()=>{
  const p={version:'TEST PROPOSAL ONLY',weights:{completion:35,cancel:20,onTime:15,quality:15,rating:10,experience:5},minimumReviewCount:2,lowConfidenceRatingBp:5000,star1Bp:0,star5Bp:10000};
  const scores={completion:10000,cancel:10000,onTime:10000,quality:10000,experience:10000};
  const low=reputationProjection(scores,[1,1],p),high=reputationProjection(scores,[5,5],p);
  assert.equal(low.reliability_bp,9000);assert.equal(high.reliability_bp,10000);assert.equal(low.player_rating_average_bp,10000);assert.equal(low.review_count,2);
  assert.equal(Object.hasOwn(low,'sanction'),false);assert.equal(Object.hasOwn(low,'profile_status'),false);
  assert.equal(reputationProjection(scores,[],p).player_rating_average_bp,null);assert.equal(reputationProjection(scores,[5],p).rating_confident,false);
  assert.throws(()=>reputationProjection(scores,[5],{...p,weights:{...p.weights,completion:30,rating:15}}));
});
