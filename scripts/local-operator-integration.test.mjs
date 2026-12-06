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

test('Operator real PG/HTTP: session ownership, distinct reviewer MFA, CAS, policy gates and atomic outcomes',{
  skip:process.env.RUN_LOCAL_OPERATOR_INTEGRATION!=='1',
},async context=>{
  for(const url of [process.env.DATABASE_URL,process.env.MIGRATION_DATABASE_URL])assert.ok(url&&new URL(url).pathname.endsWith('_test'),'Isolated *_test database required');
  process.env.NODE_ENV='test';process.env.AUTH_LOCAL_ENABLED='true';process.env.AUTH_LOCAL_SIGNING_KEY=randomBytes(32).toString('hex');process.env.REDIS_URL='redis://127.0.0.1:6379';
  const owner=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL});await owner.connect();context.after(()=>owner.end());
  const module=await Test.createTestingModule({imports:[AppModule]}).compile(),app=module.createNestApplication({logger:false});
  app.setGlobalPrefix('api/v1');app.useGlobalFilters(new HttpExceptionFilter());await app.init();context.after(()=>app.close());
  const auth=app.get(LocalAuthService),rules=app.get(LocalRulesService),namespace=randomUUID(),limit=auth.limit.bind(auth);
  auth.limit=(action,ip)=>limit(action,`${namespace}:${ip}`);
  const http=request(app.getHttpServer()),correlation=randomUUID();
  async function actor(){
    const id=randomUUID(),email=`ops-${id}@example.com`,password=randomBytes(24).toString('hex');
    await owner.query(`INSERT INTO identity.user_account(id,canonical_email,email,username,status,email_verified_at) VALUES ($1,$2,$2,'ops_fixture','ACTIVE',clock_timestamp())`,[id,email]);
    await owner.query('INSERT INTO identity.credential(user_id,password_hash) VALUES ($1,$2)',[id,await argon2.hash(password,{type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1})]);
    const response=await http.post('/api/v1/auth/login').send({email,password});assert.equal(response.status,200);
    return {id,email,authorization:`Bearer ${response.body.data.access_token}`};
  }
  const a=await actor(),b=await actor(),staff=await actor(),rulesAdmin=await actor();
  const terms=[];
  async function term(type){
    const version=`ops-${randomUUID()}`,content=`TEST ONLY ${type} ${version}`,hash=hashToken(content);
    await owner.query(`INSERT INTO identity.rule_document(rule_type,version,effective_from,content_ref,content_hash,required) VALUES ($1,$2,clock_timestamp(),'test-only://ops',$3,true)`,[type,version,hash]);
    await owner.query('INSERT INTO identity.rule_document_content(rule_type,rule_version,content_hash,content) VALUES ($1,$2,$3,$4)',[type,version,hash,content]);
    return {ruleType:type,ruleVersion:version,contentHash:hash};
  }
  terms.push(await term('COMMUNITY_RULES'),await term('OPERATOR_CODE_OF_CONDUCT'));
  const submit=(who,key=randomUUID(),body={})=>http.post('/api/v1/operator/applications').set('Authorization',who.authorization).set('Idempotency-Key',key).send(body);
  const mine=who=>http.get('/api/v1/operator/me/application').set('Authorization',who.authorization);
  const review=(who,id,action,revision,key=randomUUID(),reason='Test review only')=>http.post(`/api/v1/admin/operator/applications/${id}/review`).set('Authorization',who.authorization).set('Idempotency-Key',key).send({action,reason,expected_revision:revision});
  const withdraw=(who,revision,key=randomUUID())=>http.post('/api/v1/operator/me/application/withdraw').set('Authorization',who.authorization).set('Idempotency-Key',key).send({expected_revision:revision});
  assert.equal((await http.get('/api/v1/operator/me/profile')).status,401);
  assert.equal((await submit(a,randomUUID(),{user_id:b.id,verified:true})).status,400);
  assert.equal((await submit(a)).body.error.code,'REQUIRED_RULE_NOT_ACCEPTED');
  await rules.accept(a.authorization,terms[0],correlation);
  assert.equal((await submit(a)).body.error.code,'REQUIRED_RULE_NOT_ACCEPTED','Community alone cannot replace Operator rules');
  await rules.accept(a.authorization,terms[1],correlation);
  for(const t of terms)await rules.accept(b.authorization,t,correlation);
  const key=randomUUID(),race=await Promise.all([submit(a,key),submit(a,key),submit(a)]);
  assert.deepEqual(race.map(r=>r.status),[200,200,200]);assert.deepEqual(race[0].body.data,race[1].body.data);assert.deepEqual(race[0].body.data,race[2].body.data);
  const application=race[0].body.data;assert.equal(application.state,'SUBMITTED');assert.equal(application.can_receive_assignments,false);
  assert.equal((await owner.query('SELECT count(*)::int n FROM operation.operator_application WHERE user_id=$1',[a.id])).rows[0].n,1);
  assert.equal((await mine(b)).body.data,null);
  assert.equal((await http.get('/api/v1/operator/me/application').set('Authorization',a.authorization).query({user_id:b.id})).status,400);
  assert.equal((await review(a,application.id,'START_REVIEW',1)).status,403);
  const secret=new OTPAuth.Secret({size:20});
  await owner.query('INSERT INTO identity.local_rules_admin(user_id,secret_cipher) VALUES ($1,$2)',[rulesAdmin.id,encryptAdminSecret(secret.base32,rulesAdmin.id)]);
  assert.equal((await http.get('/api/v1/admin/operator/applications').set('Authorization',rulesAdmin.authorization)).status,403,'Rules Admin is not an Operator reviewer');
  await owner.query('INSERT INTO identity.local_operator_reviewer(user_id,secret_cipher) VALUES ($1,$2)',[staff.id,encryptAdminSecret(secret.base32,staff.id)]);
  assert.equal((await review(staff,application.id,'START_REVIEW',1)).status,403,'Separate fresh MFA required');
  const totp=new OTPAuth.TOTP({algorithm:'SHA1',digits:6,period:30,secret}),code=totp.generate();
  assert.equal((await http.post('/api/v1/admin/operator/auth/step-up').set('Authorization',staff.authorization).send({code})).status,200);
  assert.equal((await http.post('/api/v1/admin/operator/auth/step-up').set('Authorization',staff.authorization).send({code})).status,403,'OTP cannot replay');
  assert.equal((await review(staff,application.id,'APPROVE',1)).body.error.code,'OPERATOR_ONBOARDING_POLICY_REQUIRED');
  const startKey=randomUUID(),started=await review(staff,application.id,'START_REVIEW',1,startKey);
  assert.equal(started.status,200);assert.equal(started.body.data.revision,2);
  assert.deepEqual((await review(staff,application.id,'START_REVIEW',1,startKey)).body.data,started.body.data);
  assert.equal((await review(staff,application.id,'REJECT',1,startKey)).body.error.code,'IDEMPOTENCY_KEY_REUSED');
  assert.equal((await review(staff,application.id,'REJECT',1)).status,409);
  async function policy(requireIdentity,allowReapply=false){
    await owner.query(`INSERT INTO operation.operator_onboarding_policy VALUES ($1,'SANDBOX',clock_timestamp(),$2,false,false,$3,$3)`,[`test-${randomUUID()}`,requireIdentity,allowReapply]);
  }
  await policy(true);
  await owner.query("INSERT INTO operation.operator_profile(user_id,status) VALUES ($1,'SUSPENDED')",[a.id]);
  assert.equal((await review(staff,application.id,'APPROVE',2)).body.error.code,'OPERATOR_APPLICATION_NOT_ELIGIBLE');
  assert.equal((await submit(a)).body.error.code,'OPERATOR_APPLICATION_NOT_ELIGIBLE');
  await owner.query('DELETE FROM operation.operator_profile WHERE user_id=$1',[a.id]);
  await owner.query("UPDATE identity.user_account SET status='RESTRICTED' WHERE id=$1",[a.id]);
  assert.equal((await review(staff,application.id,'APPROVE',2)).body.error.code,'ACTIVE_ACCOUNT_REQUIRED');
  await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[a.id]);
  const newer=await term('OPERATOR_CODE_OF_CONDUCT');
  assert.equal((await review(staff,application.id,'APPROVE',2)).body.error.code,'REQUIRED_RULE_NOT_ACCEPTED');
  for(const who of [a,b,staff])await rules.accept(who.authorization,newer,correlation);
  const approveKey=randomUUID(),originalOutbox=FoundationStore.prototype.appendOutbox;
  FoundationStore.prototype.appendOutbox=async function(tx,event){if(event.eventType==='OPERATOR_APPLICATION_APPROVED')throw new Error('Injected outcome failure');return originalOutbox.call(this,tx,event);};
  try{assert.equal((await review(staff,application.id,'APPROVE',2,approveKey)).status,500);}finally{FoundationStore.prototype.appendOutbox=originalOutbox;}
  assert.equal((await mine(a)).body.data.revision,2);
  assert.equal((await owner.query('SELECT count(*)::int n FROM operation.operator_application_decision WHERE application_id=$1',[application.id])).rows[0].n,1,'Decision and audit roll back with outbox');
  const approved=await review(staff,application.id,'APPROVE',2,approveKey);
  assert.equal(approved.status,200);assert.equal(approved.body.data.state,'APPROVED');assert.equal(approved.body.data.onboarding_state,'VERIFICATION_REQUIRED');assert.equal(approved.body.data.can_receive_assignments,false);
  assert.deepEqual((await review(staff,application.id,'APPROVE',2,approveKey)).body.data,approved.body.data);
  assert.equal((await owner.query('SELECT 1 FROM operation.operator_profile WHERE user_id=$1',[a.id])).rowCount,0,'Approval cannot mint active profile/trust');
  assert.equal((await owner.query('SELECT count(*)::int n FROM operation.operator_application_decision WHERE application_id=$1',[application.id])).rows[0].n,2);
  const profile=(await http.get('/api/v1/operator/me/profile').set('Authorization',a.authorization)).body.data;
  assert.equal(profile.profile_status,null);assert.equal(profile.verification_integration_ready,false);assert.equal(profile.can_receive_assignments,false);
  for(const t of [terms[0],newer])await rules.accept(staff.authorization,t,correlation);
  const self=(await submit(staff)).body.data;assert.equal((await review(staff,self.id,'START_REVIEW',1)).status,403,'Cannot self-review');
  const bApp=(await submit(b)).body.data;assert.equal((await review(staff,bApp.id,'START_REVIEW',1)).status,200);
  const rejected=await review(staff,bApp.id,'REJECT',2,randomUUID(),'Test missing evidence');assert.equal(rejected.status,200);
  assert.equal((await mine(b)).body.data.rejection_reason,'Test missing evidence');
  assert.equal((await submit(b)).body.error.code,'OPERATOR_APPLICATION_NOT_ELIGIBLE');
  await policy(false,true);
  const bRetry=(await submit(b)).body.data;assert.notEqual(bRetry.id,bApp.id);
  assert.equal((await review(staff,bRetry.id,'START_REVIEW',1)).status,200);
  assert.equal((await review(staff,bRetry.id,'APPROVE',2)).body.data.onboarding_state,'QUALIFICATION_REQUIRED');
  // CCR-012 qualification/governance endpoints: fixtures remain isolated, no auto staff promotion.
  const onboarding={version:`api-${randomUUID()}`,require_identity:true,require_age:true,require_payout:false,allow_reapply_rejected:false,allow_reapply_withdrawn:false,reason:'TEST governance decision'};
  const publishOnboarding=(body=onboarding,key=randomUUID())=>http.post('/api/v1/admin/operator/policies').set('Authorization',staff.authorization).set('Idempotency-Key',key).send(body);
  assert.equal((await publishOnboarding()).status,403,'Application reviewer alone cannot manage policy');
  await owner.query('UPDATE identity.local_operator_reviewer SET can_manage_policy=true WHERE user_id=$1',[staff.id]);
  const policyKey=randomUUID(),publishedPolicy=await publishOnboarding(onboarding,policyKey);assert.equal(publishedPolicy.status,200);assert.equal(publishedPolicy.body.data.mode,'SANDBOX');
  assert.deepEqual((await publishOnboarding(onboarding,policyKey)).body.data,publishedPolicy.body.data);
  assert.equal((await publishOnboarding()).status,409,'Cannot overwrite immutable policy version');
  assert.equal((await publishOnboarding({...onboarding,version:randomUUID(),effective_from:'2020-01-01'})).status,400);
  const gameId=randomUUID(),otherGameId=randomUUID();
  await owner.query("INSERT INTO game.game(id,code,name,enabled) VALUES ($1,$2,'Test qualification game',true),($3,$4,'Other test game',true)",[gameId,`Q_${randomUUID().replaceAll('-','').toUpperCase()}`,otherGameId,`Q_${randomUUID().replaceAll('-','').toUpperCase()}`]);
  const createMode=(code,key=randomUUID())=>http.post(`/api/v1/admin/games/${gameId}/modes`).set('Authorization',staff.authorization).set('Idempotency-Key',key).send({code,name:'Test only mode',team_size:5,participant_type:'TEAM',rule_version:'test-rule-1',reason:'Test scope authoring'});
  const modeKey=randomUUID(),modeRace=await Promise.all([createMode('M1',modeKey),createMode('M1',modeKey)]);assert.deepEqual(modeRace.map(r=>r.status),[200,200]);assert.deepEqual(modeRace[0].body.data,modeRace[1].body.data);
  const modeId=modeRace[0].body.data.id,secondMode=(await createMode('M2')).body.data.id;
  assert.equal((await http.get(`/api/v1/games/${gameId}/modes`).set('Authorization',a.authorization)).body.data.length,2);
  const qPolicy={version:`qual-${randomUUID()}`,game_id:gameId,mode_id:modeId,rule_version:'test-rule-1',passing_score:8000,expiry_days:30,reason:'Test assessment policy'};
  const publishQualification=(body=qPolicy,key=randomUUID())=>http.post('/api/v1/admin/operator/qualification-policies').set('Authorization',staff.authorization).set('Idempotency-Key',key).send(body);
  assert.equal((await publishQualification({...qPolicy,game_id:otherGameId})).body.error.code,'GAME_CONFIGURATION_UNAVAILABLE');
  assert.equal((await publishQualification()).status,200);
  const assess=(body,key=randomUUID(),who=staff,id=application.id)=>http.post(`/api/v1/admin/operator/applications/${id}/qualification-attempts`).set('Authorization',who.authorization).set('Idempotency-Key',key).send(body);
  const assessment={game_id:gameId,mode_id:modeId,rule_version:'test-rule-1',score_bp:9000,reason:'TEST actual staff assessment fixture'};
  assert.equal((await assess(assessment)).status,403,'Policy manager is not implicitly assessor');
  await owner.query('UPDATE identity.local_operator_reviewer SET can_assess_qualification=true WHERE user_id=$1',[staff.id]);
  assert.equal((await assess(assessment,randomUUID(),staff,self.id)).status,403,'Assessor cannot assess their own application');
  assert.equal((await assess(assessment,randomUUID(),a)).status,403,'Applicant cannot self-report score');
  assert.equal((await assess({...assessment,passed:true})).status,400);
  assert.equal((await assess({...assessment,mode_id:secondMode})).body.error.code,'OPERATOR_ONBOARDING_POLICY_REQUIRED');
  const failed=await assess({...assessment,score_bp:7999});assert.equal(failed.status,200);assert.equal(failed.body.data.passed,false);
  const readQualifications=who=>http.get('/api/v1/operator/me/qualifications').set('Authorization',who.authorization);
  assert.deepEqual((await readQualifications(a)).body.data,[]);
  const assessKey=randomUUID(),passRace=await Promise.all([assess(assessment,assessKey),assess(assessment,assessKey)]);
  assert.deepEqual(passRace.map(r=>r.status),[200,200]);assert.deepEqual(passRace[0].body.data,passRace[1].body.data);assert.equal(passRace[0].body.data.can_receive_assignments,false);
  assert.equal((await assess({...assessment,score_bp:8000},assessKey)).body.error.code,'IDEMPOTENCY_KEY_REUSED');
  const qualifications=(await readQualifications(a)).body.data;assert.equal(qualifications.length,1);assert.equal(qualifications[0].effective,true);assert.equal(qualifications[0].mode_id,modeId);
  assert.deepEqual((await readQualifications(b)).body.data,[],'Qualifications never cross subject');
  assert.equal((await owner.query('SELECT 1 FROM operation.operator_profile WHERE user_id=$1',[a.id])).rowCount,0,'Qualification cannot activate or bypass required verification');
  const changedQPolicy={...qPolicy,version:`qual-${randomUUID()}`,passing_score:9500};assert.equal((await publishQualification(changedQPolicy)).status,200);
  assert.equal((await readQualifications(a)).body.data[0].effective,false,'New effective qualification policy invalidates old evidence');
  const originalQualificationAudit=FoundationStore.prototype.appendAudit,assessmentRollbackKey=randomUUID();
  FoundationStore.prototype.appendAudit=async function(tx,event){if(event.action==='LOCAL_QUALIFICATION_ASSESSED')throw new Error('Injected qualification audit failure');return originalQualificationAudit.call(this,tx,event);};
  try{assert.equal((await assess({...assessment,score_bp:9500},assessmentRollbackKey)).status,500);}finally{FoundationStore.prototype.appendAudit=originalQualificationAudit;}
  assert.equal((await readQualifications(a)).body.data[0].id,qualifications[0].id);
  assert.equal((await owner.query('SELECT 1 FROM infra.idempotency_record WHERE actor_id=$1 AND key=$2',[staff.id,assessmentRollbackKey])).rowCount,0);
  assert.equal((await assess({...assessment,score_bp:9500},assessmentRollbackKey)).status,200);
  const qAudit=(await owner.query("SELECT metadata FROM audit.audit_log WHERE action='LOCAL_QUALIFICATION_ASSESSED' AND actor_id=$1 ORDER BY occurred_at DESC LIMIT 1",[staff.id])).rows[0];
  assert.equal(qAudit.metadata.policy_version_hash,hashToken(changedQPolicy.version));assert.equal(JSON.stringify(qAudit).includes(assessment.reason),false);
  await owner.query('UPDATE game.game SET enabled=false WHERE id=$1',[gameId]);assert.equal((await readQualifications(a)).body.data[0].effective,false);
  assert.equal((await assess({...assessment,score_bp:9500})).body.error.code,'GAME_CONFIGURATION_UNAVAILABLE');
  await owner.query('UPDATE game.game SET enabled=true WHERE id=$1',[gameId]);
  await assert.rejects(owner.query("UPDATE game.operator_mode_rule SET rule_version='rewritten' WHERE mode_id=$1",[modeId]),/immutable/);
  await assert.rejects(owner.query('UPDATE operation.operator_qualification_policy SET passing_score=0'),/immutable/);
  await assert.rejects(owner.query('UPDATE operation.operator_qualification_attempt SET score_bp=10000'),/immutable/);
  // Existing pending actor can recover/withdraw even when new actions are restricted.
  await owner.query("UPDATE identity.user_account SET status='RESTRICTED' WHERE id=$1",[staff.id]);
  assert.equal((await submit(staff)).body.error.code,'ACTIVE_ACCOUNT_REQUIRED');
  const withdrawn=await withdraw(staff,1);assert.equal(withdrawn.status,200);assert.equal(withdrawn.body.data.onboarding_state,'NOT_APPLIED');
  await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[staff.id]);
  // Isolate a new route bucket while retaining real Redis limiting.
  auth.limit=(action,ip)=>limit(action,`${namespace}:rollback:${ip}`);
  await policy(false,true); // Explicit reapply policy; API policy above intentionally denied reapplication.
  const originalAudit=FoundationStore.prototype.appendAudit,failedKey=randomUUID();
  FoundationStore.prototype.appendAudit=async function(tx,event){if(event.action==='OPERATOR_APPLICATION_SUBMITTED')throw new Error('Injected audit failure');return originalAudit.call(this,tx,event);};
  try{assert.equal((await submit(staff,failedKey)).status,500);}finally{FoundationStore.prototype.appendAudit=originalAudit;}
  assert.equal((await owner.query('SELECT 1 FROM infra.idempotency_record WHERE actor_id=$1 AND key=$2',[staff.id,failedKey])).rowCount,0);
  assert.equal((await owner.query("SELECT 1 FROM operation.operator_application WHERE user_id=$1 AND state='SUBMITTED'",[staff.id])).rowCount,0);
  const restarted=(await submit(staff,failedKey)).body.data;
  const withdrawalRace=await Promise.all([withdraw(staff,1),withdraw(staff,1)]);assert.deepEqual(withdrawalRace.map(r=>r.status).sort(),[200,409]);
  assert.equal((await mine(staff)).body.data.id,restarted.id);
  // Exercise actual local CLI rather than simulating trusted enrollment/revocation with SQL.
  async function reviewerCLI(who,flags,confirm='CONFIRM'){
    let output='',stage=0,enrollmentPath;
    const prompts=['Existing account email (no account will be created): ','Reason for this explicit staff permission change (no personal data): ','Type CONFIRM to continue: ','Current six-digit code to prove enrollment: '];
    const child=spawn(process.execPath,['--import','tsx','scripts/manage-local-operator-reviewer.mts',...flags],{env:{...process.env,TSX_TSCONFIG_PATH:'apps/api/tsconfig.json'},windowsHide:true,stdio:['pipe','pipe','pipe']});
    child.stdin.on('error',()=>{});child.stderr.on('data',()=>{});
    const timer=setTimeout(()=>child.kill(),15000);
    try{return await new Promise((resolve,reject)=>{
      child.on('error',reject);child.on('close',code=>resolve(code));
      child.stdout.on('data',async chunk=>{
        output+=chunk.toString();
        if(stage>=prompts.length||!output.includes(prompts[stage]))return;
        const current=stage++;
        try{
          if(current===0)child.stdin.write(who.email+'\n');
          if(current===1)child.stdin.write('TEST CLI governance fixture\n');
          if(current===2)child.stdin.write(confirm+'\n');
          if(current===3){
            const path=output.match(/\.cache\/operator-reviewer-enrollment-[a-f0-9-]{36}\.txt/)?.[0];assert.ok(path);enrollmentPath=path;
            const secret=(await readFile(path,'utf8')).match(/^Secret: ([A-Z2-7]+)$/m)?.[1];assert.ok(secret);
            child.stdin.write(new OTPAuth.TOTP({algorithm:'SHA1',digits:6,period:30,secret:OTPAuth.Secret.fromBase32(secret)}).generate()+'\n');
          }
        }catch{child.kill();reject(new Error('Reviewer CLI fixture interaction failed'));}
      });
    });}finally{clearTimeout(timer);if(enrollmentPath)await unlink(enrollmentPath);}
  }
  const enrolled=await actor();assert.equal(await reviewerCLI(enrolled,['--assessor']),0);
  const enrolledGrant=(await owner.query('SELECT can_manage_policy,can_assess_qualification,last_step FROM identity.local_operator_reviewer WHERE user_id=$1',[enrolled.id])).rows[0];
  assert.equal(enrolledGrant.can_manage_policy,false);assert.equal(enrolledGrant.can_assess_qualification,true);assert.ok(Number(enrolledGrant.last_step)>0);
  assert.equal(await reviewerCLI(staff,['--set-permissions'],'CANCEL'),1);
  assert.equal((await owner.query('SELECT can_manage_policy FROM identity.local_operator_reviewer WHERE user_id=$1',[staff.id])).rows[0].can_manage_policy,true);
  assert.equal(await reviewerCLI(staff,['--set-permissions','--assessor']),0);
  const replaced=(await owner.query('SELECT can_manage_policy,can_assess_qualification FROM identity.local_operator_reviewer WHERE user_id=$1',[staff.id])).rows[0];
  assert.deepEqual(replaced,{can_manage_policy:false,can_assess_qualification:true});
  assert.equal((await owner.query('SELECT 1 FROM identity.local_operator_reviewer_session p JOIN identity.session s ON s.id=p.session_id WHERE s.user_id=$1',[staff.id])).rowCount,0);
  assert.equal((await http.get('/api/v1/admin/operator/applications').set('Authorization',staff.authorization)).status,403);
  assert.equal(await reviewerCLI(enrolled,['--revoke']),0);
  assert.equal((await http.post('/api/v1/admin/operator/auth/step-up').set('Authorization',enrolled.authorization).send({code:'000000'})).status,403);
  assert.equal(await reviewerCLI(enrolled,['--set-permissions','--policy-manager']),1,'Permission replacement cannot restore a revoked grant');
  await owner.query("UPDATE identity.local_operator_reviewer_session SET verified_until=clock_timestamp()-interval '1 minute'");
  assert.equal((await http.get('/api/v1/admin/operator/applications').set('Authorization',staff.authorization)).status,403);
  const runtime=new pg.Client({connectionString:process.env.DATABASE_URL});await runtime.connect();context.after(()=>runtime.end());
  await assert.rejects(runtime.query('INSERT INTO operation.operator_profile(user_id,status) VALUES ($1,\'ACTIVE\')',[a.id]),{code:'42501'});
  await assert.rejects(runtime.query('UPDATE operation.operator_onboarding_policy SET require_identity=false'),{code:'42501'});
  await assert.rejects(runtime.query('UPDATE identity.local_operator_reviewer SET can_manage_policy=true WHERE user_id=$1',[a.id]),{code:'42501'});
  await assert.rejects(runtime.query('INSERT INTO identity.local_operator_reviewer(user_id,secret_cipher) VALUES ($1,\'not-a-secret\')',[a.id]),{code:'42501'});
  await assert.rejects(owner.query('UPDATE operation.operator_application_decision SET reason=\'changed\''),/immutable/);
  await assert.rejects(owner.query("UPDATE operation.operator_application SET state='UNDER_REVIEW',onboarding_state='UNDER_REVIEW',revision=revision+1 WHERE id=$1",[application.id]),/Invalid application transition/);
  const audit=await owner.query("SELECT metadata FROM audit.audit_log WHERE resource_id=$1",[bApp.id]);assert.equal(JSON.stringify(audit.rows).includes('Test missing evidence'),false,'Audit stores reason hash, not private reason');
  assert.equal((await http.post('/api/v1/auth/logout').set('Authorization',b.authorization)).status,200);assert.equal((await mine(b)).status,401);
});
