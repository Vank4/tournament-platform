import test from 'node:test';
import assert from 'node:assert/strict';
import {assessQualification} from '../src/modules/operation/domain/qualification.js';
import {assessmentFields,onboardingPolicyFields,qualificationPolicyFields} from '../src/modules/operation/infrastructure/local-qualification-service.js';
import {UnconfiguredIdentityVerification,satisfiesVerification} from '../src/modules/identity/application/identity-verification-port.js';
test('Qualification score, passing boundary and expiry are versioned server facts',()=>{
  const now=new Date('2026-10-14T00:00:00Z'),p={version:'v1',passingScore:8000,expiryDays:30};
  assert.equal(assessQualification(7999,p,now).passed,false);assert.equal(assessQualification(7999,p,now).expiresAt,null);
  assert.equal(assessQualification(8000,p,now).expiresAt?.toISOString(),'2026-11-13T00:00:00.000Z');
  assert.equal(assessQualification(8000,{...p,expiryDays:null},now).expiresAt,null);
  for(const score of [-1,10001,1.5,NaN])assert.throws(()=>assessQualification(score,p,now));
  assert.throws(()=>assessQualification(9000,{...p,passingScore:10001},now));
});
test('Policy and assessment reject client identity, passed, verification, effective time and expiry injection',()=>{
  const id='11111111-1111-1111-1111-111111111111',input={game_id:id,mode_id:id,rule_version:'r1',score_bp:9000,reason:'Training reviewed'};
  assert.equal(assessmentFields(input).score_bp,9000);
  for(const extra of [{user_id:id},{passed:true},{verified:true},{expires_at:'2099-01-01'},{score_bp:'9000'}])assert.throws(()=>assessmentFields({...input,...extra}));
  const policy={version:'p1',game_id:id,mode_id:id,rule_version:'r1',passing_score:8000,expiry_days:null,reason:'Policy approved'};
  assert.equal(qualificationPolicyFields(policy).expiry_days,null);assert.throws(()=>qualificationPolicyFields({...policy,effective_from:'2020-01-01'}));
  assert.throws(()=>onboardingPolicyFields({version:'x',require_identity:1,require_age:false,require_payout:false,allow_reapply_rejected:false,allow_reapply_withdrawn:false,reason:'Policy'}));
});
test('Unconfigured verification fails closed; evidence is bound to subject/policy/expiry and flags',async()=>{
  assert.equal(await new UnconfiguredIdentityVerification().getEvidence('a','p1'),null);
  const now=new Date(),required={identity:true,age:true,payout:true};
  assert.equal(satisfiesVerification(null,'a','p1',required,now),false);
  const e={userId:'a',policyVersion:'p1',provider:'test-adapter',opaqueReference:'test-ref',identityVerified:true,ageVerified:true,payoutVerified:true,validUntil:new Date(now.getTime()+1000)};
  assert.equal(satisfiesVerification(e,'a','p1',required,now),true);
  for(const bad of [{userId:'b'},{policyVersion:'p2'},{provider:''},{payoutVerified:false},{validUntil:now}])assert.equal(satisfiesVerification({...e,...bad},'a','p1',required,now),false);
});
