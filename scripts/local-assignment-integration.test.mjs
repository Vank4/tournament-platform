import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {readFile,unlink} from 'node:fs/promises';
import pg from 'pg';
import * as argon2 from 'argon2';
import * as OTPAuth from 'otpauth';
import request from 'supertest';
import {Test} from '@nestjs/testing';
import {AppModule} from '../apps/api/src/app.module.ts';
import {HttpExceptionFilter} from '../apps/api/src/shared/errors/http-exception.filter.ts';
import {LocalAuthService,hashToken} from '../apps/api/src/modules/identity/infrastructure/local-auth-service.ts';
import {LocalRulesService} from '../apps/api/src/modules/identity/infrastructure/local-rules-service.ts';
import {encryptAdminSecret} from '../apps/api/src/modules/identity/infrastructure/local-admin-secret.ts';
import {FoundationStore} from '../apps/api/src/infrastructure/persistence/foundation-store.ts';
import {OperatorReviewService} from '../apps/api/src/modules/operation/infrastructure/operator-review.service.ts';

test('Assignment hardening v2.5: authorized staff, real eligibility, races and rollback',{
  skip:process.env.RUN_LOCAL_ASSIGNMENT_INTEGRATION!=='1',timeout:120000,
},async context=>{
  for(const value of [process.env.DATABASE_URL,process.env.MIGRATION_DATABASE_URL]){
    assert.ok(value);const url=new URL(value);
    assert.ok(['127.0.0.1','localhost'].includes(url.hostname)&&url.pathname.endsWith('_test'),'Loopback *_test only');
  }
  process.env.NODE_ENV='test';process.env.AUTH_LOCAL_ENABLED='true';
  process.env.AUTH_LOCAL_SIGNING_KEY=randomBytes(32).toString('hex');process.env.REDIS_URL='redis://127.0.0.1:6379';
  const owner=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL});await owner.connect();context.after(()=>owner.end());
  const module=await Test.createTestingModule({imports:[AppModule]}).compile(),app=module.createNestApplication({logger:false});
  app.setGlobalPrefix('api/v1');app.useGlobalFilters(new HttpExceptionFilter());await app.init();context.after(()=>app.close());
  const auth=app.get(LocalAuthService),rules=app.get(LocalRulesService),http=request(app.getHttpServer());
  const limit=auth.limit.bind(auth),namespace=randomUUID();let bucket='setup';
  auth.limit=(action,ip)=>limit(action,`${namespace}:${bucket}:${ip}`);
  const run=(name,work)=>context.test(name,async()=>{bucket=randomUUID();await work();});
  async function actor(){
    const id=randomUUID(),email=`assign-${id}@example.com`,password=randomBytes(24).toString('hex');
    await owner.query(`INSERT INTO identity.user_account(id,canonical_email,email,username,status,email_verified_at)
      VALUES ($1,$2,$2,'assignment_fixture','ACTIVE',clock_timestamp())`,[id,email]);
    await owner.query('INSERT INTO identity.credential(user_id,password_hash) VALUES ($1,$2)',[id,await argon2.hash(password,{type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1})]);
    const response=await http.post('/api/v1/auth/login').send({email,password});assert.equal(response.status,200);
    return {id,email,password,authorization:`Bearer ${response.body.data.access_token}`};
  }
  const staff=await actor(),candidate=await actor(),second=await actor(),outsider=await actor(),reviewer=await actor();
  const post=(path,body,who=staff,key=randomUUID())=>http.post(`/api/v1/${path}`).set('Authorization',who.authorization).set('Idempotency-Key',key).send(body);
  const secret=new OTPAuth.Secret({size:20}),otp=new OTPAuth.TOTP({algorithm:'SHA1',digits:6,period:30,secret});
  await owner.query('INSERT INTO identity.local_staff(user_id,secret_cipher,capabilities) VALUES ($1,$2,$3)',[staff.id,encryptAdminSecret(secret.base32,staff.id),['OPERATOR_ASSIGNMENT']]);
  await owner.query('INSERT INTO identity.local_operator_reviewer(user_id,secret_cipher) VALUES ($1,$2)',[reviewer.id,encryptAdminSecret(secret.base32,reviewer.id)]);
  await owner.query('INSERT INTO identity.local_rules_admin(user_id,secret_cipher) VALUES ($1,$2)',[reviewer.id,encryptAdminSecret(secret.base32,reviewer.id)]);
  for(const type of ['COMMUNITY_RULES','OPERATOR_CODE_OF_CONDUCT']){
    const version=randomUUID(),content=`TEST ONLY ${type} ${version}`,hash=hashToken(content);
    await owner.query(`INSERT INTO identity.rule_document(rule_type,version,effective_from,content_ref,content_hash,required)
      VALUES ($1,$2,clock_timestamp(),'test-only://assignment',$3,true)`,[type,version,hash]);
    await owner.query('INSERT INTO identity.rule_document_content(rule_type,rule_version,content_hash,content) VALUES ($1,$2,$3,$4)',[type,version,hash,content]);
    for(const who of [candidate,second])await rules.accept(who.authorization,{ruleType:type,ruleVersion:version,contentHash:hash},randomUUID());
  }
  const game=randomUUID(),mode=randomUUID(),onboarding=randomUUID(),qualification=randomUUID(),policy=randomUUID();
  const starts=new Date(Date.now()+86400000),busyStart=new Date(starts.getTime()-10800000),busyEnd=new Date(starts.getTime()+10800000);
  await owner.query("INSERT INTO game.game(id,code,name,enabled) VALUES ($1,$2,'Assignment fixture',true)",[game,`A_${randomUUID().replaceAll('-','').toUpperCase()}`]);
  await owner.query("INSERT INTO game.game_mode(id,game_id,code,name,team_size,participant_type) VALUES ($1,$2,'ASSIGN','Assignment fixture',1,'SOLO')",[mode,game]);
  await owner.query("INSERT INTO game.operator_mode_rule(mode_id,game_id,rule_version) VALUES ($1,$2,'fixture-rule')",[mode,game]);
  await owner.query(`INSERT INTO operation.operator_onboarding_policy(version,mode,effective_from,require_identity,require_age,require_payout,allow_reapply_rejected,allow_reapply_withdrawn)
    VALUES ($1,'SANDBOX',clock_timestamp(),false,false,false,false,false)`,[onboarding]);
  await owner.query(`INSERT INTO operation.operator_qualification_policy(version,game_id,mode_id,rule_version,passing_score,expiry_days)
    VALUES ($1,$2,$3,'fixture-rule',8000,30)`,[qualification,game,mode]);
  await owner.query(`INSERT INTO operation.assignment_policy VALUES ($1,'QUALIFIED',8000,'fixture-reliability',false,false,false,false)`,[policy]);
  for(const who of [candidate,second]){
    const application=randomUUID(),attempt=randomUUID();
    await owner.query(`INSERT INTO operation.operator_application(id,user_id,state,onboarding_state,policy_version)
      VALUES ($1,$2,'APPROVED','QUALIFICATION_REQUIRED',$3)`,[application,who.id,onboarding]);
    await owner.query("INSERT INTO operation.operator_profile(user_id,status,trust_tier) VALUES ($1,'ACTIVE','QUALIFIED')",[who.id]);
    await owner.query(`INSERT INTO operation.operator_qualification_attempt(id,user_id,application_id,assessor_id,game_id,mode_id,rule_version,policy_version,score_bp,passed,source,reason,assessed_at,expires_at)
      VALUES ($1,$2,$3,$4,$5,$6,'fixture-rule',$7,9000,true,'STAFF_ASSESSMENT','TEST ONLY',statement_timestamp(),statement_timestamp()+interval '30 days')`,[attempt,who.id,application,staff.id,game,mode,qualification]);
    await owner.query('INSERT INTO operation.operator_game_qualification VALUES ($1,$2,$3,$4)',[who.id,game,mode,attempt]);
    await owner.query("INSERT INTO operation.operator_reputation_snapshot(operator_user_id,reputation_score,policy_version) VALUES ($1,90,'fixture-reliability')",[who.id]);
    await owner.query('INSERT INTO operation.operator_availability(id,user_id,starts_at,ends_at) VALUES ($1,$2,$3,$4)',[randomUUID(),who.id,busyStart,busyEnd]);
  }
  async function instance({status='APPROVED',scope=true,policyVersion=policy,rule='fixture-rule'}={}){
    const id=randomUUID(),template=randomUUID(),pricing=randomUUID(),slot=randomUUID(),queue=randomUUID();
    await owner.query(`INSERT INTO tournament.tournament_template(id,game_mode_id,code,name,format,participant_type,required_entries,players_per_entry)
      VALUES ($1,$2,$3,'Assignment fixture','SINGLE_ELIMINATION','SOLO',2,1)`,[template,mode,`T_${template.toUpperCase()}`]);
    await owner.query(`INSERT INTO tournament.pricing_plan(id,template_id,code,fee_per_player_v,expected_gross_v,platform_fee_v,operator_commission_v,prize_total_v)
      VALUES ($1,$2,$3,10,20,2,2,16)`,[pricing,template,`P_${pricing.toUpperCase()}`]);
    await owner.query(`INSERT INTO tournament.schedule_slot(id,template_id,pricing_plan_id,slot_code,opens_at,final_lock_at,starts_at)
      VALUES ($1,$2,$3,$4,$5::timestamptz-interval '2 days',$5::timestamptz-interval '3 hours',$5)`,[slot,template,pricing,slot,starts]);
    await owner.query('INSERT INTO tournament.tournament_instance(id,schedule_slot_id,status) VALUES ($1,$2,$3)',[id,slot,status]);
    await owner.query('INSERT INTO tournament.queue(id,instance_id,max_entries) VALUES ($1,$2,2)',[queue,id]);
    if(scope)await owner.query('INSERT INTO operation.assignment_scope VALUES ($1,$2,$3,$4,$5,false)',[id,policyVersion,rule,busyStart,busyEnd]);
    return {id,queue};
  }
  const assign=(t,who=candidate,key=randomUUID(),actor=staff,extra={})=>post('admin/operators/assignments',{tournamentInstanceId:t.id,operatorUserId:who.id,...extra},actor,key);
  const complete=(id,key=randomUUID(),actor=staff,body={})=>post(`admin/operators/assignments/${id}/complete`,body,actor,key);
  async function assertNoEffects(t,key){
    assert.equal((await owner.query('SELECT 1 FROM operation.operator_assignment WHERE tournament_instance_id=$1',[t.id])).rowCount,0);
    assert.equal((await owner.query('SELECT 1 FROM operation.schedule_commitment WHERE instance_id=$1',[t.id])).rowCount,0);
    if(key)assert.equal((await owner.query('SELECT 1 FROM infra.idempotency_record WHERE actor_id=$1 AND key=$2',[staff.id,key])).rowCount,0);
  }
  await run('staff capability alone is insufficient without MFA',async()=>{
    const t=await instance();assert.equal((await assign(t)).status,403);await assertNoEffects(t);
  });
  await run('reviewer and Rules Admin do not imply assignment authority',async()=>{
    assert.equal((await assign(await instance(),candidate,randomUUID(),reviewer)).status,403);
    assert.equal((await assign(await instance(),candidate,randomUUID(),outsider)).status,403);
  });
  await run('staff MFA is independent, session-bound and OTP cannot replay',async()=>{
    const code=otp.generate();assert.equal((await post('admin/staff/auth/step-up',{code})).status,200);
    assert.equal((await post('admin/staff/auth/step-up',{code})).status,403);
    assert.equal((await post('admin/staff/auth/step-up',{code,capabilities:['FINANCE']})).status,400);
    const session=await http.post('/api/v1/auth/login').send({email:staff.email,password:staff.password});assert.equal(session.status,200);
    assert.equal((await assign(await instance(),candidate,randomUUID(),{...staff,authorization:`Bearer ${session.body.data.access_token}`})).status,403);
  });
  await run('staff cannot self-assign or inject owner/policy/verified flags',async()=>{
    const t=await instance();assert.equal((await assign(t,staff)).status,403);
    for(const extra of [{verified:true},{policy_version:policy},{source:'AUTO_ASSIGNED'},{trust_tier:'TRUSTED'}])assert.equal((await assign(t,candidate,randomUUID(),staff,extra)).status,400);
    await assertNoEffects(t);
  });
  await run('staff with unrelated capability cannot assign',async()=>{
    await owner.query("UPDATE identity.local_staff SET capabilities=ARRAY['FINANCE'] WHERE user_id=$1",[staff.id]);
    try{assert.equal((await assign(await instance())).status,403);}finally{await owner.query("UPDATE identity.local_staff SET capabilities=ARRAY['OPERATOR_ASSIGNMENT'] WHERE user_id=$1",[staff.id]);}
  });
  await run('missing reviewed scope and nonassignable status fail closed',async()=>{
    assert.equal((await assign(await instance({scope:false}))).status,422);
    assert.equal((await assign(await instance({status:'OPEN'}))).status,409);
  });
  for(const status of ['SUSPENDED','REVOKED'])await run(`${status} Operator cannot be assigned even by valid staff`,async()=>{
    await owner.query('UPDATE operation.operator_profile SET status=$2 WHERE user_id=$1',[candidate.id,status]);
    try{const t=await instance();assert.equal((await assign(t)).status,422);await assertNoEffects(t);}finally{await owner.query("UPDATE operation.operator_profile SET status='ACTIVE' WHERE user_id=$1",[candidate.id]);}
  });
  await run('banned, restricted and unverified candidate cannot be assigned by valid staff',async()=>{
    for(const status of ['PERMANENTLY_BANNED','RESTRICTED']){
      await owner.query('UPDATE identity.user_account SET status=$2 WHERE id=$1',[candidate.id,status]);
      try{assert.equal((await assign(await instance())).status,403);}finally{await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[candidate.id]);}
    }
    await owner.query('UPDATE identity.user_account SET email_verified_at=NULL WHERE id=$1',[candidate.id]);
    try{assert.equal((await assign(await instance())).status,422);}finally{await owner.query('UPDATE identity.user_account SET email_verified_at=clock_timestamp() WHERE id=$1',[candidate.id]);}
  });
  await run('unconfigured provider never satisfies required verification',async()=>{
    const verifiedPolicy=randomUUID();await owner.query("INSERT INTO operation.assignment_policy VALUES ($1,'QUALIFIED',8000,'fixture-reliability',true,true,true,false)",[verifiedPolicy]);
    const t=await instance({policyVersion:verifiedPolicy}),key=randomUUID();assert.equal((await assign(t,candidate,key)).status,422);await assertNoEffects(t,key);
  });
  await run('active Operator sanction blocks assignment independently of profile status',async()=>{
    const caseId=randomUUID(),violation=randomUUID(),sanction=randomUUID();
    await owner.query("INSERT INTO moderation.moderation_case(id,case_number,subject_user_id,summary) VALUES ($1,$2,$3,'TEST fixture')",[caseId,randomUUID(),candidate.id]);
    await owner.query("INSERT INTO moderation.violation(id,case_id,subject_user_id,violation_type,severity,decision_actor_id) VALUES ($1,$2,$3,'RULE_INFRACTION','HIGH',$4)",[violation,caseId,candidate.id,staff.id]);
    await owner.query(`INSERT INTO moderation.sanction(id,case_id,violation_id,subject_user_id,sanction_type,reason,appeal_deadline,issued_by_id)
      VALUES ($1,$2,$3,$4,'OPERATOR_SUSPENSION','TEST fixture',clock_timestamp()+interval '1 day',$5)`,[sanction,caseId,violation,candidate.id,staff.id]);
    try{const t=await instance();assert.equal((await assign(t)).status,422);await assertNoEffects(t);}finally{await owner.query("UPDATE moderation.sanction SET state='REVOKED' WHERE id=$1",[sanction]);}
  });
  await run('wrong rule, trust tier, reliability policy/score and unavailable hours fail closed',async()=>{
    assert.equal((await assign(await instance({rule:'wrong-rule'}))).status,422);
    await owner.query("UPDATE operation.operator_profile SET trust_tier='PROBATION' WHERE user_id=$1",[candidate.id]);
    try{assert.equal((await assign(await instance())).status,422);}finally{await owner.query("UPDATE operation.operator_profile SET trust_tier='QUALIFIED' WHERE user_id=$1",[candidate.id]);}
    for(const [version,score] of [['unreviewed',90],['fixture-reliability',1]]){
      await owner.query('UPDATE operation.operator_reputation_snapshot SET policy_version=$2,reputation_score=$3 WHERE operator_user_id=$1',[candidate.id,version,score]);
      try{assert.equal((await assign(await instance())).status,422);}finally{await owner.query("UPDATE operation.operator_reputation_snapshot SET policy_version='fixture-reliability',reputation_score=90 WHERE operator_user_id=$1",[candidate.id]);}
    }
    await owner.query("UPDATE operation.operator_availability SET ends_at=ends_at-interval '1 minute' WHERE user_id=$1",[candidate.id]);
    try{assert.equal((await assign(await instance())).status,422);}finally{await owner.query('UPDATE operation.operator_availability SET ends_at=$2 WHERE user_id=$1',[candidate.id,busyEnd]);}
  });
  await run('historical hardcoded v1 score is not reviewed eligibility evidence even with matching tag',async()=>{
    const legacyPolicy=randomUUID();await owner.query("INSERT INTO operation.assignment_policy VALUES ($1,'QUALIFIED',0,'v1',false,false,false,false)",[legacyPolicy]);
    await owner.query("UPDATE operation.operator_reputation_snapshot SET policy_version='v1',reputation_score=100 WHERE operator_user_id=$1",[candidate.id]);
    try{assert.equal((await assign(await instance({policyVersion:legacyPolicy}))).status,422);}finally{await owner.query("UPDATE operation.operator_reputation_snapshot SET policy_version='fixture-reliability',reputation_score=90 WHERE operator_user_id=$1",[candidate.id]);}
  });
  await run('missing and expired scoped qualification cannot be replaced by an ACTIVE profile',async()=>{
    const original=(await owner.query('SELECT attempt_id FROM operation.operator_game_qualification WHERE user_id=$1 AND mode_id=$2',[candidate.id,mode])).rows[0].attempt_id;
    await owner.query('DELETE FROM operation.operator_game_qualification WHERE user_id=$1 AND mode_id=$2',[candidate.id,mode]);
    try{assert.equal((await assign(await instance())).status,422);}finally{await owner.query('INSERT INTO operation.operator_game_qualification VALUES ($1,$2,$3,$4)',[candidate.id,game,mode,original]);}
    const application=(await owner.query('SELECT id FROM operation.operator_application WHERE user_id=$1',[candidate.id])).rows[0].id,expired=randomUUID();
    await owner.query(`INSERT INTO operation.operator_qualification_attempt(id,user_id,application_id,assessor_id,game_id,mode_id,rule_version,policy_version,score_bp,passed,source,reason,assessed_at,expires_at)
      VALUES ($1,$2,$3,$4,$5,$6,'fixture-rule',$7,9000,true,'STAFF_ASSESSMENT','TEST expired',statement_timestamp()-interval '31 days',statement_timestamp()-interval '1 day')`,[expired,candidate.id,application,staff.id,game,mode,qualification]);
    await owner.query('UPDATE operation.operator_game_qualification SET attempt_id=$2 WHERE user_id=$1 AND mode_id=$3',[candidate.id,expired,mode]);
    try{assert.equal((await assign(await instance())).status,422);}finally{await owner.query('UPDATE operation.operator_game_qualification SET attempt_id=$2 WHERE user_id=$1 AND mode_id=$3',[candidate.id,original,mode]);}
  });
  await run('own roster and own formation membership forbid assignment',async()=>{
    const t=await instance(),entry=randomUUID();
    await owner.query("INSERT INTO tournament.competition_entry(id,tournament_instance_id,entry_number,participant_type,team_name,captain_user_id) VALUES ($1,$2,1,'SOLO','TEST',$3)",[entry,t.id,candidate.id]);
    await owner.query("INSERT INTO tournament.tournament_roster_member(id,competition_entry_id,user_id,role,game_account_uid) VALUES ($1,$2,$3,'CAPTAIN','TEST')",[randomUUID(),entry,candidate.id]);
    assert.ok([409,422].includes((await assign(t)).status));await assertNoEffects(t);
    const other=await instance();assert.equal((await assign(other)).status,409,'Legacy roster without unified commitment is not assumed available');await assertNoEffects(other);
    await owner.query("UPDATE tournament.tournament_instance SET status='COMPLETED' WHERE id=$1",[t.id]);
    const formation=await instance(),team=randomUUID();
    await owner.query("INSERT INTO team.tournament_team(id,queue_id,name,access_type,captain_user_id,status,member_count,max_members) VALUES ($1,$2,'TEST','OPEN',$3,'FORMING',1,1)",[team,formation.queue,candidate.id]);
    await owner.query("INSERT INTO team.tournament_team_member(id,team_id,queue_id,user_id,role,state) VALUES ($1,$2,$3,$4,'CAPTAIN','ACTIVE')",[randomUUID(),team,formation.queue,candidate.id]);
    assert.equal((await assign(formation)).status,422);await assertNoEffects(formation);
  });
  await run('injected audit failure rolls back assignment, commitment and idempotency key',async()=>{
    const t=await instance(),key=randomUUID(),original=FoundationStore.prototype.appendAudit;
    FoundationStore.prototype.appendAudit=async function(tx,event){if(event.action==='LOCAL_OPERATOR_ASSIGNED')throw new Error('TEST rollback');return original.call(this,tx,event);};
    try{assert.equal((await assign(t,candidate,key)).status,500);}finally{FoundationStore.prototype.appendAudit=original;}
    await assertNoEffects(t,key);
  });
  let firstAssignment;
  await run('authorized happy path + concurrent same-key retries create exactly one assignment',async()=>{
    const t=await instance(),key=randomUUID(),responses=await Promise.all([assign(t,candidate,key),assign(t,candidate,key)]);
    assert.deepEqual(responses.map(r=>r.status),[201,201]);assert.deepEqual(responses[0].body.data,responses[1].body.data);
    firstAssignment={t,key,receipt:responses[0].body.data};assert.deepEqual(Object.keys(firstAssignment.receipt).sort(),['id','revision','state']);
    assert.equal((await owner.query('SELECT 1 FROM operation.schedule_commitment WHERE assignment_id=$1',[firstAssignment.receipt.id])).rowCount,1);
    assert.equal((await assign(t,second,key)).body.error.code,'IDEMPOTENCY_KEY_REUSED');
    assert.equal((await assign(t,second)).status,409,'one primary reservation');
  });
  await run('same Operator cannot overlap assignments or player commitments',async()=>{
    const t=await instance();assert.equal((await assign(t)).status,422);await assertNoEffects(t);
    const playerTournament=await instance(),otherTournament=await instance();
    await owner.query("INSERT INTO operation.schedule_commitment(id,user_id,instance_id,kind,starts_at,ends_at) VALUES ($1,$2,$3,'PLAYER_TOURNAMENT',$4,$5)",[randomUUID(),second.id,playerTournament.id,busyStart,busyEnd]);
    try{assert.equal((await assign(otherTournament,second)).status,422);}finally{await owner.query("UPDATE operation.schedule_commitment SET state='RELEASED' WHERE user_id=$1",[second.id]);}
  });
  await run('completion requires ACTIVE assignment and COMPLETED tournament; body cannot set effects',async()=>{
    const id=firstAssignment.receipt.id;assert.equal((await complete(id)).status,409);
    assert.equal((await complete(id,randomUUID(),staff,{reputation_score:100})).status,400);
    await owner.query("UPDATE operation.operator_assignment SET state='ACTIVE' WHERE id=$1",[id]);
    assert.equal((await complete(id)).status,409);
    await owner.query("UPDATE tournament.tournament_instance SET status='COMPLETED' WHERE id=$1",[firstAssignment.t.id]);
  });
  await run('completion audit failure rolls back state, event, commitment release and key',async()=>{
    const id=firstAssignment.receipt.id,key=randomUUID(),original=FoundationStore.prototype.appendAudit;
    FoundationStore.prototype.appendAudit=async function(tx,event){if(event.action==='LOCAL_OPERATOR_ASSIGNMENT_COMPLETED')throw new Error('TEST rollback');return original.call(this,tx,event);};
    try{assert.equal((await complete(id,key)).status,500);}finally{FoundationStore.prototype.appendAudit=original;}
    assert.equal((await owner.query('SELECT state FROM operation.operator_assignment WHERE id=$1',[id])).rows[0].state,'ACTIVE');
    assert.equal((await owner.query('SELECT state FROM operation.schedule_commitment WHERE assignment_id=$1',[id])).rows[0].state,'ACTIVE');
    assert.equal((await owner.query('SELECT 1 FROM operation.operator_reliability_event WHERE source_id=$1',[id])).rowCount,0);
    assert.equal((await owner.query('SELECT 1 FROM infra.idempotency_record WHERE actor_id=$1 AND key=$2',[staff.id,key])).rowCount,0);
  });
  await run('concurrent completion is retry-safe and does not promote trust or hard-code score',async()=>{
    const id=firstAssignment.receipt.id,key=randomUUID(),responses=await Promise.all([complete(id,key),complete(id,key),complete(id)]);
    assert.deepEqual(responses.map(r=>r.status),[200,200,200]);assert.deepEqual(responses[0].body.data,responses[1].body.data);
    assert.equal(responses[0].body.data.state,'COMPLETED');assert.equal(responses[0].body.data.revision,2);
    assert.equal((await owner.query("SELECT 1 FROM operation.operator_reliability_event WHERE source_id=$1 AND event_type='ASSIGNMENT_COMPLETED'",[id])).rowCount,1);
    assert.equal((await owner.query("SELECT 1 FROM audit.audit_log WHERE resource_id=$1 AND action='LOCAL_OPERATOR_ASSIGNMENT_COMPLETED'",[id])).rowCount,1);
    assert.equal((await owner.query('SELECT state FROM operation.schedule_commitment WHERE assignment_id=$1',[id])).rows[0].state,'RELEASED');
    assert.equal((await owner.query('SELECT reputation_score FROM operation.operator_reputation_snapshot WHERE operator_user_id=$1',[candidate.id])).rows[0].reputation_score,90);
  });
  await run('legacy player-review recalculation cannot overwrite reviewed assignment reliability facts',async()=>{
    await auth.withSystemTransaction(tx=>app.get(OperatorReviewService).recalculateReputation(tx,candidate.id));
    assert.deepEqual((await owner.query('SELECT reputation_score,policy_version FROM operation.operator_reputation_snapshot WHERE operator_user_id=$1',[candidate.id])).rows[0],{reputation_score:90,policy_version:'fixture-reliability'});
  });
  await run('same Operator race across instances admits only one reservation',async()=>{
    const a=await instance(),b=await instance(),responses=await Promise.all([assign(a),assign(b)]);
    assert.deepEqual(responses.map(r=>r.status).sort(),[201,422]);
  });
  await run('independent staff racing for one instance cannot reserve two primary Operators',async()=>{
    const otherSecret=new OTPAuth.Secret({size:20});
    await owner.query('INSERT INTO identity.local_staff(user_id,secret_cipher,capabilities) VALUES ($1,$2,$3)',[reviewer.id,encryptAdminSecret(otherSecret.base32,reviewer.id),['OPERATOR_ASSIGNMENT']]);
    const code=new OTPAuth.TOTP({algorithm:'SHA1',digits:6,period:30,secret:otherSecret}).generate();
    assert.equal((await post('admin/staff/auth/step-up',{code},reviewer)).status,200);
    // Candidate already has a commitment from the preceding race, so use two
    // independent staff to race the same still-free second Operator/instance.
    const t=await instance(),responses=await Promise.all([assign(t,second),assign(t,second,randomUUID(),reviewer)]);
    assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);
    assert.equal((await owner.query('SELECT 1 FROM operation.operator_assignment WHERE tournament_instance_id=$1',[t.id])).rowCount,1);
  });
  await run('new effective qualification policy and rule acceptance invalidate old facts',async()=>{
    await owner.query(`INSERT INTO operation.operator_qualification_policy(version,game_id,mode_id,rule_version,passing_score,expiry_days)
      VALUES ($1,$2,$3,'fixture-rule',9500,30)`,[randomUUID(),game,mode]);
    assert.equal((await assign(await instance(),second)).status,422);
    const version=randomUUID(),content='TEST new Operator rule',hash=hashToken(content);
    await owner.query(`INSERT INTO identity.rule_document(rule_type,version,effective_from,content_ref,content_hash,required)
      VALUES ('OPERATOR_CODE_OF_CONDUCT',$1,clock_timestamp(),'test-only://assignment',$2,true)`,[version,hash]);
    await owner.query("INSERT INTO identity.rule_document_content(rule_type,rule_version,content_hash,content) VALUES ('OPERATOR_CODE_OF_CONDUCT',$1,$2,$3)",[version,hash,content]);
    assert.equal((await assign(await instance(),second)).body.error.code,'REQUIRED_RULE_NOT_ACCEPTED');
  });
  await run('replay still requires current staff capability and unexpired MFA',async()=>{
    await owner.query("UPDATE identity.local_staff_session SET verified_until=clock_timestamp()-interval '1 minute' WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)",[staff.id]);
    assert.equal((await assign(firstAssignment.t,candidate,firstAssignment.key)).status,403);
    await owner.query("UPDATE identity.local_staff_session SET verified_until=clock_timestamp()+interval '15 minutes' WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)",[staff.id]);
    await owner.query('UPDATE identity.local_staff SET revoked_at=clock_timestamp() WHERE user_id=$1',[staff.id]);
    assert.equal((await complete(firstAssignment.receipt.id)).status,403);
  });
  await run('runtime cannot grant staff, activate profiles or rewrite reviewed policy',async()=>{
    const runtime=new pg.Client({connectionString:process.env.DATABASE_URL});await runtime.connect();
    try{
      await assert.rejects(runtime.query("UPDATE identity.local_staff SET capabilities=ARRAY['FINANCE'] WHERE user_id=$1",[staff.id]),{code:'42501'});
      await assert.rejects(runtime.query("UPDATE operation.operator_profile SET status='ACTIVE' WHERE user_id=$1",[candidate.id]),{code:'42501'});
      await assert.rejects(runtime.query('UPDATE operation.assignment_policy SET require_identity=false'),{code:'42501'});
      await assert.rejects(owner.query('UPDATE operation.assignment_policy SET require_identity=false'),/immutable/);
      await assert.rejects(owner.query('UPDATE operation.assignment_scope SET high_risk=true'),/immutable/);
    }finally{await runtime.end();}
  });
  await run('interactive staff CLI requires confirmation, replaces exact capabilities and revokes without restoring',async()=>{
    async function cli(flags,confirmation='CONFIRM'){
      const child=spawn(process.execPath,['--import','tsx','scripts/manage-local-staff.mts',...flags],{env:{...process.env,TSX_TSCONFIG_PATH:'apps/api/tsconfig.json'},windowsHide:true,stdio:['pipe','pipe','pipe']});
      let output='',stage=0,enrollmentPath;
      const prompts=['Existing account email (no account will be created): ','Reason for this explicit staff permission change (no personal data): ','Type CONFIRM to continue: ','Current six-digit code to prove enrollment: '];
      child.stdin.on('error',()=>{});child.stderr.on('data',()=>{});const timer=setTimeout(()=>child.kill(),15000);
      try{return await new Promise((resolve,reject)=>{
        child.on('error',reject);child.on('close',code=>resolve(code));
        child.stdout.on('data',async chunk=>{
          output+=chunk.toString();if(stage>=prompts.length||!output.includes(prompts[stage]))return;const current=stage++;
          try{
            if(current===0)child.stdin.write(outsider.email+'\n');
            if(current===1)child.stdin.write('TEST explicit local capability decision\n');
            if(current===2)child.stdin.write(confirmation+'\n');
            if(current===3){
              enrollmentPath=output.match(/\.cache\/staff-enrollment-[a-f0-9-]{36}\.txt/)?.[0];assert.ok(enrollmentPath);
              const value=(await readFile(enrollmentPath,'utf8')).match(/^Secret: ([A-Z2-7]+)$/m)?.[1];assert.ok(value);
              child.stdin.write(new OTPAuth.TOTP({algorithm:'SHA1',digits:6,period:30,secret:OTPAuth.Secret.fromBase32(value)}).generate()+'\n');
            }
          }catch{child.kill();reject(new Error('Staff CLI test interaction failed'));}
        });
      });}finally{clearTimeout(timer);if(enrollmentPath)await unlink(enrollmentPath);}
    }
    assert.equal(await cli(['--capabilities=OPERATOR_ASSIGNMENT'],'CANCEL'),1);
    assert.equal((await owner.query('SELECT 1 FROM identity.local_staff WHERE user_id=$1',[outsider.id])).rowCount,0);
    assert.equal(await cli(['--capabilities=OPERATOR_ASSIGNMENT']),0);
    assert.deepEqual((await owner.query('SELECT capabilities FROM identity.local_staff WHERE user_id=$1',[outsider.id])).rows[0].capabilities,['OPERATOR_ASSIGNMENT']);
    await owner.query("INSERT INTO identity.local_staff_session SELECT id,clock_timestamp()+interval '15 minutes' FROM identity.session WHERE user_id=$1",[outsider.id]);
    assert.equal(await cli(['--set-capabilities','--capabilities=FINANCE']),0);
    assert.deepEqual((await owner.query('SELECT capabilities FROM identity.local_staff WHERE user_id=$1',[outsider.id])).rows[0].capabilities,['FINANCE']);
    assert.equal((await owner.query('SELECT 1 FROM identity.local_staff_session p JOIN identity.session s ON s.id=p.session_id WHERE s.user_id=$1',[outsider.id])).rowCount,0);
    assert.equal(await cli(['--revoke']),0);
    assert.equal(await cli(['--set-capabilities','--capabilities=OPERATOR_ASSIGNMENT']),1);
  });
});
