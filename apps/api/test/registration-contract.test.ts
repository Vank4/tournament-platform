import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {amountV,assertPricingContract,disclosedNoShowAmounts,assertSchedulingContract,registrationSelection,registrationCommand,evaluateRegistrationContract,registrationIdentitySnapshot,scheduleConflict,type RegistrationFacts,type RegistrationSelection} from '../src/modules/tournament/domain/registration-contract.js';
import {canonicalTermsPayload,registrationTermsHash} from '../src/modules/tournament/application/registration-terms-hash.js';

function fixture(){
  const actor=randomUUID(),queue=randomUUID(),game=randomUUID(),account=randomUUID(),snapshot=randomUUID(),now=1800000000000;
  const selected:RegistrationSelection={game_account_id:account,game_account_revision:1,terms_snapshot_id:snapshot,terms_hash:'a'.repeat(64)};
  const facts:RegistrationFacts={actor_id:actor,now,action:'CREATE',account_active:true,email_verified:true,global_rules_current:true,no_restriction:true,all_active_members_valid:true,legacy_schedule_reconciled:true,
    scope:{queue_id:queue,game_id:game,server:'VN',mode:'SANDBOX',currency:'FAKE_V',template_active:true,game_available:true,required_verification:'NONE',verification_policy_version:null,phase:'FORMATION_OPEN',opens_at:now-10000,final_lock_at:now+10000,busy:{from:now+100000,until:now+200000},fee_v:'10'},
    terms:{id:snapshot,queue_id:queue,hash:selected.terms_hash,published_complete:true,published_at:now-10000,acceptance:{user_id:actor,queue_id:queue,snapshot_id:snapshot,hash:selected.terms_hash,accepted_at:now-1}},
    game_account:{id:account,user_id:actor,game_id:game,server:'VN',uid:'00123',ign:'TEST fixture',revision:1,identifier_policy_version:'test',verification_level:'UNVERIFIED',verification_evidence:null},available_v:'100',active_commitments:[]};
  return {selected,facts};
}
test('CCR-015 selection rejects missing/foreign authority fields and never chooses an account implicitly',()=>{
  const {selected}=fixture();assert.deepEqual(registrationSelection(selected),selected);
  for(const body of [{},{...selected,game_account_revision:0},{...selected,terms_hash:'bad'},{...selected,user_id:randomUUID()},{...selected,uid:'forge'},{...selected,eligible:true},{...selected,fee_v:'0'},{...selected,busy_from:1}])assert.throws(()=>registrationSelection(body));
});
test('CCR-015 create/join bodies reject unknown claims and password is never account authorization',()=>{
  const {selected}=fixture();const created=registrationCommand({...selected,name:'TEST Team',access_type:'OPEN'},'CREATE');assert.equal('name' in created?created.name:undefined,'TEST Team');
  assert.equal(registrationCommand(selected,'JOIN').game_account_id,selected.game_account_id);
  for(const body of [{...selected,name:'TEST',access_type:'OPEN',password:'1234'},{...selected,name:'TEST',access_type:'PASSWORD_PROTECTED'},{...selected,name:'TEST',access_type:'OPEN',verified:true}])assert.throws(()=>registrationCommand(body,'CREATE'));
  assert.throws(()=>registrationCommand({...selected,name:'cannot-set-name'},'JOIN'));
});
test('CCR-015 valid sandbox contract permits only a decision, not reservation, provider proof or money',()=>{
  const {selected,facts}=fixture();const before=structuredClone(facts);
  assert.deepEqual(evaluateRegistrationContract(selected,facts),{allowed:true,reason:null});assert.deepEqual(facts,before);
});
const mutations:Array<[string,(f:RegistrationFacts)=>void,string]>=[
  ['inactive account',f=>{f.account_active=false;},'ACTIVE_ACCOUNT_REQUIRED'],
  ['email not verified',f=>{f.email_verified=false;},'EMAIL_NOT_VERIFIED'],
  ['stale global rules',f=>{f.global_rules_current=false;},'REQUIRED_RULE_NOT_ACCEPTED'],
  ['restriction',f=>{f.no_restriction=false;},'TOURNAMENT_RESTRICTED'],
  ['disabled game',f=>{f.scope.game_available=false;},'GAME_CONFIGURATION_UNAVAILABLE'],
  ['disabled template',f=>{f.scope.template_active=false;},'GAME_CONFIGURATION_UNAVAILABLE'],
  ['incomplete terms',f=>{f.terms.published_complete=false;},'TERMS_SNAPSHOT_CONFLICT'],
  ['future terms publication',f=>{f.terms.published_at=f.now+1;},'TERMS_SNAPSHOT_CONFLICT'],
  ['cross queue terms',f=>{f.terms.queue_id=randomUUID();},'TERMS_SNAPSHOT_CONFLICT'],
  ['changed terms hash',f=>{f.terms.hash='b'.repeat(64);},'TERMS_SNAPSHOT_CONFLICT'],
  ['terms not accepted',f=>{f.terms.acceptance=null;},'TERMS_NOT_ACCEPTED'],
  ['acceptance belongs to another user',f=>{f.terms.acceptance!.user_id=randomUUID();},'TERMS_NOT_ACCEPTED'],
  ['acceptance from future',f=>{f.terms.acceptance!.accepted_at=f.now+1;},'TERMS_NOT_ACCEPTED'],
  ['acceptance before publication',f=>{f.terms.acceptance!.accepted_at=f.terms.published_at-1;},'TERMS_NOT_ACCEPTED'],
  ['missing selected account',f=>{f.game_account=null;},'GAME_ACCOUNT_NOT_FOUND'],
  ['foreign selected account',f=>{f.game_account!.user_id=randomUUID();},'GAME_ACCOUNT_NOT_FOUND'],
  ['wrong game',f=>{f.game_account!.game_id=randomUUID();},'GAME_ACCOUNT_REQUIRED'],
  ['wrong server',f=>{f.game_account!.server='other';},'GAME_ACCOUNT_REQUIRED'],
  ['revision changed',f=>{f.game_account!.revision++;},'GAME_ACCOUNT_REVISION_CONFLICT'],
  ['verification without provider',f=>{f.scope.required_verification='PROVIDER_VERIFIED';},'GAME_VERIFICATION_REQUIRED'],
  ['unvalidated teammate',f=>{f.all_active_members_valid=false;},'ROSTER_VALIDATION_REQUIRED'],
  ['legacy schedule unknown',f=>{f.legacy_schedule_reconciled=false;},'SCHEDULE_CONFLICT'],
  ['Player/Operator overlap',f=>{f.active_commitments=[{from:f.scope.busy.from+1,until:f.scope.busy.until+1}];},'SCHEDULE_CONFLICT'],
  ['malformed commitment',f=>{f.active_commitments=[{from:NaN,until:f.scope.busy.until}];},'SCHEDULE_CONFLICT'],
  ['insufficient funds',f=>{f.available_v='9';},'INSUFFICIENT_V'],
  ['wallet missing for paid entry',f=>{f.available_v=null;},'WALLET_NOT_INITIALIZED'],
  ['real currency attempt',f=>{(f.scope as any).currency='VND';},'REAL_MONEY_CAPABILITY_DISABLED'],
  ['at final lock even scheduler phase stale',f=>{f.now=f.scope.final_lock_at;},'REGISTRATION_LOCKED'],
  ['not open yet',f=>{f.now=f.scope.opens_at-1;},'REGISTRATION_LOCKED'],
  ['create in consolidation',f=>{f.scope.phase='CONSOLIDATION';},'REGISTRATION_LOCKED'],
];
for(const[name,mutate,reason]of mutations)test(`CCR-015 denies ${name}`,()=>{
  const {selected,facts}=fixture();mutate(facts);assert.deepEqual(evaluateRegistrationContract(selected,facts),{allowed:false,reason});
});
test('CCR-015 cannot treat a verification label or expired/wrong-policy provider evidence as proof',()=>{
  const {selected,facts}=fixture();facts.scope.required_verification='PROVIDER_VERIFIED';facts.scope.verification_policy_version='required';facts.game_account!.verification_level='PROVIDER_VERIFIED';
  assert.equal(evaluateRegistrationContract(selected,facts).reason,'GAME_VERIFICATION_REQUIRED');
  facts.game_account!.verification_evidence={provider_ref:'TEST-only',policy_version:'required',valid_until:facts.now};
  assert.equal(evaluateRegistrationContract(selected,facts).reason,'GAME_VERIFICATION_REQUIRED');
  facts.game_account!.verification_evidence={provider_ref:'TEST-only',policy_version:'wrong',valid_until:facts.now+1};
  assert.equal(evaluateRegistrationContract(selected,facts).reason,'GAME_VERIFICATION_REQUIRED');
});
test('CCR-015 half-open windows allow adjacency, not overlap, including cross-game/capability callers',()=>{
  assert.equal(scheduleConflict({from:10,until:20},{from:20,until:30}),false);
  assert.equal(scheduleConflict({from:10,until:20},{from:19,until:30}),true);
  assert.throws(()=>scheduleConflict({from:20,until:10},{from:30,until:40}));
  const {selected,facts}=fixture();facts.active_commitments=[{from:facts.scope.busy.until,until:facts.scope.busy.until+1}];assert.equal(evaluateRegistrationContract(selected,facts).allowed,true);
});
test('CCR-015 free-entry and join-in-consolidation semantics are distinct from paid holds',()=>{
  const {selected,facts}=fixture();facts.scope.fee_v='0';facts.available_v=null;facts.action='JOIN';facts.scope.phase='CONSOLIDATION';assert.equal(evaluateRegistrationContract(selected,facts).allowed,true);
  assert.equal(amountV('9223372036854775807'),9223372036854775807n);
  for(const value of ['01','-1','1.1','1e3','9223372036854775808',1])assert.throws(()=>amountV(value));
});
test('CCR-015 copied identity stays immutable after current IGN edit and does not expose provider payload',()=>{
  const {selected,facts}=fixture(),snapshot=registrationIdentitySnapshot(facts.game_account!,facts.actor_id,selected,facts.now);
  facts.game_account!.ign='changed';facts.game_account!.revision++;
  assert.equal(snapshot.ign,'TEST fixture');assert.equal(snapshot.revision,1);assert.equal(Object.isFrozen(snapshot),true);assert.equal('verification_evidence' in snapshot,false);
  assert.throws(()=>registrationIdentitySnapshot(facts.game_account!,facts.actor_id,selected,facts.now));
});
test('CCR-015 terms hash is stable for key order/NFC, preserves array order and binds material changes',()=>{
  assert.equal(registrationTermsHash({b:'e\u0301',a:'10'}),registrationTermsHash({a:'10',b:'é'}));
  assert.notEqual(registrationTermsHash({queue:'A',fee:'10'}),registrationTermsHash({queue:'A',fee:'11'}));
  assert.notEqual(registrationTermsHash([1,2]),registrationTermsHash([2,1]));
  assert.equal(canonicalTermsPayload({'2':'b','10':'a'}),'{"10":"a","2":"b"}');
  for(const value of [{bad:undefined},{fee:1.5},new Date(),JSON.parse('{"__proto__":{}}')])assert.throws(()=>canonicalTermsPayload(value));
  assert.throws(()=>canonicalTermsPayload({oversized:'a'.repeat(65537)}));
});
test('CCR-015 pricing conservation uses exact bigint and rejects hidden/overflow/negative allocations',()=>{
  const pricing={required_entries:16,roster_size:5,fee_v:'10',expected_gross_v:'800',prize_v:'700',platform_v:'60',operator_v:'40'};
  assertPricingContract(pricing);
  assert.deepEqual(disclosedNoShowAmounts('10',5),{team_entry_fee_v:'50',additional_penalty_per_responsible_player_v:'40'});
  assert.deepEqual(disclosedNoShowAmounts('0',5),{team_entry_fee_v:'0',additional_penalty_per_responsible_player_v:'0'});
  assert.throws(()=>disclosedNoShowAmounts('9223372036854775807',5));
  for(const invalid of [{...pricing,fee_v:'11'},{...pricing,operator_v:'50'},{...pricing,prize_v:'-1'},{...pricing,roster_size:0},{...pricing,expected_gross_v:'9223372036854775808'}])assert.throws(()=>assertPricingContract(invalid));
});
test('CCR-015 busy window is not the T-3h registration lock, and must contain tournament start',()=>{
  const schedule={opens_at:10,final_lock_at:20,starts_at:100,busy:{from:90,until:200}};assertSchedulingContract(schedule);
  assert.throws(()=>assertSchedulingContract({...schedule,busy:{from:101,until:200}}));
  assert.throws(()=>assertSchedulingContract({...schedule,final_lock_at:101}));
});
