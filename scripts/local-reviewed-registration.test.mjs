import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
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
import {CanonicalRegistrationTransactions} from '../apps/api/src/modules/tournament/infrastructure/canonical-registration-transactions.ts';
import {RegistrationLifecycle} from '../apps/api/src/modules/tournament/infrastructure/registration-lifecycle.ts';
import {FoundationStore} from '../apps/api/src/infrastructure/persistence/foundation-store.ts';
import {SandboxLedgerPort} from '../apps/api/src/modules/wallet/infrastructure/sandbox-ledger-port.ts';
import {LocalWalletService} from '../apps/api/src/modules/wallet/infrastructure/local-wallet-service.ts';
import {participationRestrictionCases} from './participation-restrictions-cases.mjs';
import {readinessCases} from './readiness-cases.mjs';
import {attendanceCases} from './attendance-cases.mjs';
import {absenceReviewCases} from './absence-review-cases.mjs';
import {backofficeQueryCases} from './backoffice-query-cases.mjs';
import {battleRoyaleCases} from './battle-royale-cases.mjs';
import {headResultCases} from './head-result-cases.mjs';
import {deadlineCases} from './deadline-cases.mjs';

test('CCR-016/017/018/019 reviewed registration, lifecycle, settlement and restrictions with real sessions/Redis/PostgreSQL',{
  skip:process.env.RUN_LOCAL_REVIEWED_REGISTRATION!=='1',timeout:180000,
},async context=>{
  for(const value of [process.env.DATABASE_URL,process.env.MIGRATION_DATABASE_URL]){assert.ok(value);const u=new URL(value);assert.ok(['127.0.0.1','localhost'].includes(u.hostname)&&u.pathname.endsWith('_test'),'Loopback *_test only');}
  process.env.NODE_ENV='test';process.env.AUTH_LOCAL_ENABLED='true';process.env.AUTH_LOCAL_SIGNING_KEY=randomBytes(32).toString('hex');process.env.REDIS_URL='redis://127.0.0.1:6379';
  const owner=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL});await owner.connect();context.after(()=>owner.end());
  const module=await Test.createTestingModule({imports:[AppModule]}).compile(),app=module.createNestApplication({logger:false});
  app.setGlobalPrefix('api/v1');app.useGlobalFilters(new HttpExceptionFilter());await app.init();context.after(()=>app.close());
  const auth=app.get(LocalAuthService),rules=app.get(LocalRulesService),wallets=app.get(LocalWalletService),commands=app.get(CanonicalRegistrationTransactions),http=request(app.getHttpServer());
  const namespace=randomUUID(),limit=auth.limit.bind(auth);let bucket='setup',sequence=0;auth.limit=(action,ip)=>limit(action,`${namespace}:${bucket}:${ip}`);
  const run=(name,work)=>context.test(name,async()=>{bucket=randomUUID();await work();});
  const game=randomUUID(),clearing=randomUUID(),globalRules=[];
  await owner.query("INSERT INTO game.game(id,code,name,enabled) VALUES ($1,$2,'TEST CCR016',true)",[game,`G_${randomUUID().replaceAll('-','').toUpperCase()}`]);
  await owner.query("INSERT INTO game.server_identifier_policy(game_id,server,policy_version,identifier_kind,effective_from) VALUES ($1,'TEST','test-v1','ASCII_TOKEN',clock_timestamp()-interval '1 minute')",[game]);
  await owner.query("INSERT INTO wallet.wallet_account(id,account_type) VALUES ($1,'SANDBOX_CLEARING')",[clearing]);
  async function publishRule(type){const version=randomUUID(),content=`TEST ONLY ${type} ${version}`,hash=hashToken(content);await owner.query(`INSERT INTO identity.rule_document(rule_type,version,effective_from,content_ref,content_hash,required) VALUES ($1,$2,clock_timestamp(),'test-only://ccr016',$3,true)`,[type,version,hash]);await owner.query('INSERT INTO identity.rule_document_content(rule_type,rule_version,content_hash,content) VALUES ($1,$2,$3,$4)',[type,version,hash,content]);return {ruleType:type,ruleVersion:version,contentHash:hash};}
  for(const type of ['COMMUNITY_RULES','PLAYER_CODE_OF_CONDUCT'])globalRules.push(await publishRule(type));
  const post=(path,body,who,key=randomUUID())=>http.post('/api/v1/'+path).set('Authorization',who.authorization).set('Idempotency-Key',key).send(body);
  async function actor({staff=false,funds=true}={}){
    bucket=randomUUID();const id=randomUUID(),email=`ccr016-${id}@example.com`,password=randomBytes(24).toString('hex');
    await owner.query(`INSERT INTO identity.user_account(id,canonical_email,email,username,status,email_verified_at) VALUES ($1,$2,$2,'ccr016_fixture','ACTIVE',clock_timestamp())`,[id,email]);
    await owner.query('INSERT INTO identity.credential(user_id,password_hash) VALUES ($1,$2)',[id,await argon2.hash(password,{type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1})]);
    const login=await http.post('/api/v1/auth/login').send({email,password});assert.equal(login.status,200);const who={id,authorization:`Bearer ${login.body.data.access_token}`,account:randomUUID()};
    for(const r of globalRules)await rules.accept(who.authorization,r,randomUUID());
    await owner.query(`INSERT INTO game.game_account(id,user_id,game_id,server,uid,ign,identifier_policy_version,created_at,updated_at) VALUES ($1,$2,$3,'TEST',$4,'TEST captured IGN','test-v1',clock_timestamp(),clock_timestamp())`,[who.account,id,game,`UID_${id.replaceAll('-','')}`]);
    if(funds){who.wallet=(await wallets.initialize(who.authorization,randomUUID(),randomUUID())).body.id;await auth.withSessionActor(who.authorization,(tx,actor,store)=>new SandboxLedgerPort().postWithin(tx,store,actor,randomUUID(),{reference:randomUUID(),purpose:'SANDBOX_TEST_FUNDING',lines:[{accountId:clearing,bucket:'AVAILABLE',direction:'DEBIT',amountV:'100'},{accountId:who.wallet,bucket:'AVAILABLE',direction:'CREDIT',amountV:'100'}]}));}
    if(staff){const otp=new OTPAuth.TOTP({algorithm:'SHA1',digits:6,period:30,secret:new OTPAuth.Secret({size:20})});await owner.query('INSERT INTO identity.local_staff(user_id,secret_cipher,capabilities) VALUES ($1,$2,$3)',[id,encryptAdminSecret(otp.secret.base32,id),['FINANCE','TOURNAMENT_OPERATIONS']]);assert.equal((await post('admin/staff/auth/step-up',{code:otp.generate()},who)).status,200);}
    return who;
  }
  const maker=await actor({staff:true}),reviewer=await actor({staff:true}),a=await actor(),b=await actor(),c=await actor(),d=await actor();
  async function queue({fee='10',size=2,offset=++sequence*86400000,deadlineSeconds=3600,finance=false,startSeconds,prize,platform='0',operator='0',positions,readiness,attendance,noShowReview,noShowOutcome,exceptionSettlement,walkoverFinality}={}){
    const id=randomUUID(),slot=randomUUID(),instance=randomUUID(),template=randomUUID(),pricing=randomUUID(),mode=randomUUID(),starts=startSeconds===undefined?Date.now()+172800000+offset:Date.now()+startSeconds*1000;
    await owner.query("INSERT INTO game.game_mode(id,game_id,code,name,team_size,participant_type) VALUES ($1,$2,$3,'TEST mode',$4,$5)",[mode,game,`M_${mode.replaceAll('-','').slice(0,24).toUpperCase()}`,size,size===1?'SOLO':'TEAM']);
    await owner.query("INSERT INTO game.operator_mode_rule(mode_id,game_id,rule_version) VALUES ($1,$2,'test-rule')",[mode,game]);
    await owner.query(`INSERT INTO tournament.tournament_template(id,game_mode_id,code,name,format,participant_type,required_entries,players_per_entry) VALUES ($1,$2,$3,'TEST template','SINGLE_ELIMINATION',$4,2,$5)`,[template,mode,`T_${template.toUpperCase()}`,size===1?'SOLO':'TEAM',size]);
    const gross=(2n*BigInt(size)*BigInt(fee)).toString(),prizeTotal=prize??gross;await owner.query(`INSERT INTO tournament.pricing_plan(id,template_id,code,fee_per_player_v,expected_gross_v,platform_fee_v,operator_commission_v,prize_total_v) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[pricing,template,`P_${pricing.toUpperCase()}`,fee,gross,platform,operator,prizeTotal]);
    if(finance)for(const p of positions??[{position_from:1,position_to:1,amount_v:prizeTotal}])if(p.amount_v!=='0')await owner.query('INSERT INTO tournament.prize_rule_position(id,pricing_plan_id,position_from,position_to,amount_v) VALUES ($1,$2,$3,$4,$5)',[randomUUID(),pricing,p.position_from,p.position_to,p.amount_v]);
    await owner.query(`INSERT INTO tournament.schedule_slot(id,template_id,pricing_plan_id,slot_code,opens_at,final_lock_at,starts_at) VALUES ($1,$2,$3,$4,clock_timestamp()-interval '1 hour',clock_timestamp()+$6*interval '1 second',$5)`,[slot,template,pricing,slot,new Date(starts),deadlineSeconds]);
    await owner.query('INSERT INTO tournament.tournament_instance(id,schedule_slot_id) VALUES ($1,$2)',[instance,slot]);await owner.query('INSERT INTO tournament.queue(id,instance_id,max_entries) VALUES ($1,$2,2)',[id,instance]);
    for(const n of [1,2])await owner.query('INSERT INTO tournament.queue_team_slot(id,queue_id,slot_number) VALUES ($1,$2,$3)',[randomUUID(),id,n]);
    const source={queue_id:id,legal_document_id:randomUUID(),legal_content:'TEST ONLY\nReviewed fixture, not a real legal policy.',game_mode_rule_version:'test-rule',server:'TEST',required_verification:'NONE',verification_policy_version:null,pricing_policy_version:'test-pricing',scheduling:{policy_version:'test-schedule',duration_mode:'FIXED_SESSION',player_busy_from:new Date(starts-600000).toISOString(),player_busy_until:new Date(starts+3600000).toISOString()},no_show:{policy_version:'test-no-show',disclosure:'TEST forfeit policy',refund_content:'TEST refunds',appeal_content:'TEST appeals',excused_system_game_fault_content:'TEST system faults',unpaid_restriction_content:'TEST unpaid restriction'},rules:[{rule_type:'TEST_QUEUE_RULE',version:'test-v1',content_hash:'a'.repeat(64)}]};
    if(finance)source.settlement_policy={policy_version:'test-finance-v1',split:'EQUAL_USER_ID_ASC'};
    if(readiness)source.readiness_policy=readiness;
    if(attendance){const slotTiming=(await owner.query('SELECT final_lock_at,starts_at FROM tournament.schedule_slot WHERE id=$1',[slot])).rows[0];source.attendance_policy=typeof attendance==='function'?attendance(slotTiming):attendance;}
    if(noShowReview)source.no_show_review_policy=noShowReview;
    if(noShowOutcome)source.no_show_outcome_policy=noShowOutcome;
    if(exceptionSettlement)source.exception_settlement_policy=exceptionSettlement;
    if(walkoverFinality)source.walkover_finality_policy=walkoverFinality;
    return {id,slot,instance,template,pricing,mode,source,fee,size};
  }
  const draft=async q=>{const r=await post('admin/tournaments/registration-policies',q.source,maker);assert.equal(r.status,201,JSON.stringify(r.body));q.candidate=r.body.data;return q;};
  const approve=async q=>{const r=await post(`admin/tournaments/registration-policies/${q.candidate.id}/approve`,{source_hash:q.candidate.source_hash,reason:'TEST independent review'},reviewer);assert.equal(r.status,200,JSON.stringify(r.body));return q;};
  const publishInput=q=>({queue_id:q.id,expected_config_revision:q.candidate.config_revision,legal_document_id:q.source.legal_document_id,legal_content_hash:hashToken(q.source.legal_content.normalize('NFC'))});
  const publish=async q=>{const r=await post('admin/compliance/queue-terms',publishInput(q),maker);assert.equal(r.status,201,JSON.stringify(r.body));q.terms=r.body.data;return q;};
  const ready=async(options={})=>publish(await approve(await draft(await queue(options))));
  async function accept(q,who){const r=await post(`queues/${q.id}/terms/acceptances`,{terms_snapshot_id:q.terms.id,terms_hash:q.terms.terms_hash},who);assert.equal(r.status,200,JSON.stringify(r.body));}
  const selection=(q,who)=>({game_account_id:who.account,game_account_revision:1,terms_snapshot_id:q.terms.id,terms_hash:q.terms.terms_hash});
  const create=(q,who=a,key=randomUUID(),extra={})=>commands.create(who.authorization,q.id,{name:'TEST Team '+who.id.slice(0,8),access_type:'OPEN',...selection(q,who),...extra},key,randomUUID());
  const join=(q,team,who=b,key=randomUUID(),extra={})=>commands.join(who.authorization,team,{...selection(q,who),...extra},key,randomUUID());
  const withdraw=(team,who=a,key=randomUUID())=>commands.withdraw(who.authorization,team,key,randomUUID());
  async function counts(q){const result={};for(const table of ['team.tournament_team','team.tournament_team_member','tournament.registration_identity_snapshot','team.registration_reservation','wallet.participation_hold'])result[table]=(await owner.query(`SELECT count(*)::int n FROM ${table} WHERE queue_id=$1`,[q.id])).rows[0].n;result.commitments=(await owner.query('SELECT count(*)::int n FROM operation.schedule_commitment WHERE instance_id=$1',[q.instance])).rows[0].n;return result;}
  const balances=who=>wallets.read(who.authorization);
  let main,first;
  await run('policy APIs require both capabilities/MFA; Player and self-review cannot approve',async()=>{
    const q=await queue();assert.equal((await post('admin/tournaments/registration-policies',q.source,a)).status,403);
    await draft(q);assert.equal((await post(`admin/tournaments/registration-policies/${q.candidate.id}/approve`,{source_hash:q.candidate.source_hash,reason:'TEST self'},maker)).status,403);
    assert.equal((await post('admin/compliance/queue-terms',publishInput(q),maker)).body.error.code,'CANONICAL_SOURCE_REQUIRED');
    const detail=await http.get(`/api/v1/admin/tournaments/registration-policies/${q.candidate.id}`).set('Authorization',reviewer.authorization);assert.equal(detail.status,200);assert.equal(detail.body.data.document.pricing.fee_v,'10');assert.equal(detail.body.data.approved,false);
  });
  await run('strict policy input rejects arbitrary fees, clock, penalty and actor claims',async()=>{
    const q=await queue();for(const body of [{...q.source,fee_v:'0'},{...q.source,approved:true},{...q.source,no_show:{...q.source.no_show,operator_controls_amount:true}},{...q.source,scheduling:{...q.source.scheduling,opens_at:new Date().toISOString()}}])assert.equal((await post('admin/tournaments/registration-policies',body,maker)).status,400);
  });
  await run('review rejects changed canonical pricing; immutable candidate cannot silently reprice',async()=>{
    const q=await draft(await queue());await owner.query('UPDATE tournament.pricing_plan SET prize_total_v=prize_total_v+4,expected_gross_v=expected_gross_v+4 WHERE id=$1',[q.pricing]);
    assert.equal((await post(`admin/tournaments/registration-policies/${q.candidate.id}/approve`,{source_hash:q.candidate.source_hash,reason:'TEST stale configuration'},reviewer)).body.error.code,'TERMS_SNAPSHOT_CONFLICT');
    await assert.rejects(owner.query("UPDATE tournament.registration_policy_candidate SET source_hash=$1 WHERE id=$2",['b'.repeat(64),q.candidate.id]),/immutable/);
  });
  await run('independent approved source publishes one immutable document under concurrent keys',async()=>{
    main=await approve(await draft(await queue()));const key=randomUUID(),r=await Promise.all([post('admin/compliance/queue-terms',publishInput(main),maker,key),post('admin/compliance/queue-terms',publishInput(main),maker,key)]);
    assert.deepEqual(r.map(v=>v.status),[201,201]);assert.deepEqual(r[0].body.data,r[1].body.data);main.terms=r[0].body.data;
    assert.equal(main.terms.document.pricing.expected_gross_v,'40');assert.equal(main.terms.document.no_show.team_entry_fee_v,'20');assert.equal(main.terms.document.no_show.additional_penalty_per_responsible_player_v,'10');
    assert.equal((await post('admin/compliance/queue-terms',{...publishInput(main),expected_config_revision:2},maker)).status,409);
  });
  await run('publish Audit failure rolls back terms and receipt, then retry works',async()=>{
    const q=await approve(await draft(await queue())),key=randomUUID(),original=FoundationStore.prototype.appendAudit;
    FoundationStore.prototype.appendAudit=async function(tx,audit){if(audit.action==='REGISTRATION_TERMS_PUBLISHED')throw new Error('TEST publish Audit failure');return original.call(this,tx,audit);};
    try{assert.equal((await post('admin/compliance/queue-terms',publishInput(q),maker,key)).status,500);}finally{FoundationStore.prototype.appendAudit=original;}
    assert.equal((await owner.query('SELECT 1 FROM tournament.registration_terms WHERE queue_id=$1',[q.id])).rowCount,0);assert.equal((await post('admin/compliance/queue-terms',publishInput(q),maker,key)).status,201);
  });
  await run('missing acceptance and foreign/stale GameAccount deny with zero transaction effects',async()=>{
    const before=await counts(main);await assert.rejects(create(main),{code:'TERMS_NOT_ACCEPTED'});await accept(main,a);
    await assert.rejects(create(main,a,randomUUID(),{game_account_id:b.account}),{code:'GAME_ACCOUNT_NOT_FOUND'});await assert.rejects(create(main,a,randomUUID(),{game_account_revision:2}),{code:'GAME_ACCOUNT_REVISION_CONFLICT'});assert.deepEqual(await counts(main),before);
  });
  await run('staged paid create retries atomically store one member/snapshot/reservation/commitment/hold',async()=>{
    const key=randomUUID(),before=await balances(a),r=await Promise.all([create(main,a,key),create(main,a,key)]);assert.deepEqual(r[0],r[1]);first=r[0].body;
    assert.equal(first.hold.amount_v,'10');assert.equal(first.team_status,'FORMING');const after=await balances(a);assert.equal(BigInt(before.available_v)-BigInt(after.available_v),10n);assert.equal(BigInt(after.held_v)-BigInt(before.held_v),10n);
    assert.equal((await counts(main))['team.tournament_team_member'],1);assert.equal((await counts(main)).commitments,1);
    await assert.rejects(create(main,a,key,{name:'Changed payload'}),{code:'IDEMPOTENCY_KEY_REUSED'});
  });
  await run('HTTP create/join remain gated even after reviewed publication and acceptance',async()=>{
    const r=await post(`queues/${main.id}/teams`,{name:'TEST HTTP',access_type:'OPEN',...selection(main,a)},a);assert.equal(r.body.error.code,'REGISTRATION_CONTRACT_NOT_READY');
    const j=await post(`teams/${first.team_id}/join`,selection(main,b),b);assert.equal(j.body.error.code,'REGISTRATION_CONTRACT_NOT_READY');
  });
  await run('changed teammate status prevents READY and holds no joining player funds',async()=>{
    await accept(main,b);const before=await balances(b);await owner.query("UPDATE identity.user_account SET status='RESTRICTED' WHERE id=$1",[a.id]);
    try{await assert.rejects(join(main,first.team_id),{code:'ACTIVE_ACCOUNT_REQUIRED'});}finally{await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[a.id]);}
    assert.equal((await balances(b)).available_v,before.available_v);assert.equal((await counts(main))['team.tournament_team_member'],1);
  });
  await run('captured IGN stays immutable after edit; final member race has one winner',async()=>{
    await owner.query("UPDATE game.game_account SET ign='EDITED IGN',revision=revision+1 WHERE id=$1",[a.account]);await accept(main,c);
    const r=await Promise.allSettled([join(main,first.team_id,b),join(main,first.team_id,c)]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);assert.equal(r.find(x=>x.status==='rejected').reason.code,'TEAM_FULL');
    assert.equal((await owner.query('SELECT identity FROM tournament.registration_identity_snapshot WHERE id=$1',[first.game_identity_snapshot_id])).rows[0].identity.ign,'TEST captured IGN');
    assert.equal((await owner.query('SELECT status FROM team.tournament_team WHERE id=$1',[first.team_id])).rows[0].status,'READY');
  });
  await run('outbox failure rolls back ledger, membership, snapshot, commitment, capacity and receipt',async()=>{
    const q=await ready();await accept(q,d);const key=randomUUID(),before=await balances(d),original=FoundationStore.prototype.appendOutbox;
    FoundationStore.prototype.appendOutbox=async function(tx,event){if(event.eventType==='TEAM_CREATED')throw new Error('TEST outbox failure');return original.call(this,tx,event);};
    try{await assert.rejects(create(q,d,key),/TEST outbox failure/);}finally{FoundationStore.prototype.appendOutbox=original;}
    for(const n of Object.values(await counts(q)))assert.equal(n,0);assert.equal((await balances(d)).available_v,before.available_v);assert.equal((await owner.query('SELECT 1 FROM infra.idempotency_record WHERE actor_id=$1 AND key=$2',[d.id,key])).rowCount,0);
    const created=await create(q,d,key);await withdraw(created.body.team_id,d);
  });
  await run('free solo entry requires no wallet or zero journal/hold; withdrawal releases its slot',async()=>{
    const who=await actor({funds:false}),q=await ready({fee:'0',size:1});await accept(q,who);const result=await create(q,who);assert.equal(result.body.hold,null);assert.equal(result.body.team_status,'READY');
    const released=await withdraw(result.body.team_id,who);assert.equal(released.body.hold,null);assert.equal(released.body.team_status,'CANCELLED');assert.equal((await owner.query('SELECT claimed_entries,ready_entries FROM tournament.queue WHERE id=$1',[q.id])).rows[0].claimed_entries,0);
  });
  await run('Player vs existing Operator commitment denies before any membership or money',async()=>{
    const q=await ready(),start=q.terms.document.scheduling.player_busy_from,end=q.terms.document.scheduling.player_busy_until;await accept(q,d);
    await owner.query("INSERT INTO operation.schedule_commitment(id,user_id,instance_id,kind,starts_at,ends_at) VALUES ($1,$2,$3,'OPERATOR_TOURNAMENT',$4,$5)",[randomUUID(),d.id,main.instance,start,end]);
    const before=await counts(q);await assert.rejects(create(q,d),{code:'SCHEDULE_CONFLICT'});assert.deepEqual(await counts(q),before);
  });
  await run('withdraw Audit failure rolls back refund, reservation, commitment and membership',async()=>{
    const q=await ready();await accept(q,d);const created=(await create(q,d)).body,key=randomUUID(),before=await balances(d),original=FoundationStore.prototype.appendAudit;
    FoundationStore.prototype.appendAudit=async function(tx,audit){if(audit.action==='REGISTRATION_WITHDRAWN')throw new Error('TEST withdraw Audit failure');return original.call(this,tx,audit);};
    try{await assert.rejects(withdraw(created.team_id,d,key),/TEST withdraw Audit failure/);}finally{FoundationStore.prototype.appendAudit=original;}
    assert.equal((await balances(d)).held_v,before.held_v);assert.equal((await owner.query('SELECT state FROM team.registration_reservation WHERE snapshot_id=$1',[created.game_identity_snapshot_id])).rows[0].state,'ACTIVE');
    const r=await Promise.all([withdraw(created.team_id,d,key),withdraw(created.team_id,d,key)]);assert.deepEqual(r[0],r[1]);assert.equal(r[0].body.hold.status,'RELEASED');
  });
  await run('staff missing a capability or fresh MFA cannot create/read/publish reviewed terms',async()=>{
    const q=await queue();await owner.query("UPDATE identity.local_staff SET capabilities=ARRAY['FINANCE'] WHERE user_id=$1",[maker.id]);
    try{assert.equal((await post('admin/tournaments/registration-policies',q.source,maker)).status,403);}finally{await owner.query("UPDATE identity.local_staff SET capabilities=ARRAY['FINANCE','TOURNAMENT_OPERATIONS'] WHERE user_id=$1",[maker.id]);}
    await owner.query("UPDATE identity.local_staff_session SET verified_until=clock_timestamp()-interval '1 second' WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)",[maker.id]);
    try{assert.equal((await post('admin/tournaments/registration-policies',q.source,maker)).status,403);}finally{await owner.query("UPDATE identity.local_staff_session SET verified_until=clock_timestamp()+interval '10 minutes' WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)",[maker.id]);}
    assert.equal((await http.post('/api/v1/admin/tournaments/registration-policies').set('Authorization',maker.authorization).send(q.source)).status,400);
    assert.equal((await http.post('/api/v1/admin/tournaments/registration-policies?approved=true').set('Authorization',maker.authorization).set('Idempotency-Key',randomUUID()).send(q.source)).status,400);
  });
  await run('legacy financial commitment without membership still prevents first publication',async()=>{
    const q=await approve(await draft(await queue())),team=randomUUID();
    await owner.query("INSERT INTO team.tournament_team(id,queue_id,name,access_type,captain_user_id,status,member_count,max_members) VALUES ($1,$2,'TEST legacy orphan','OPEN',$3,'FORMING',1,2)",[team,q.id,d.id]);
    const journal=(await owner.query('SELECT transaction_id FROM wallet.ledger_entry WHERE account_id=$1 LIMIT 1',[d.wallet])).rows[0].transaction_id;
    // Deliberately inconsistent TEST ONLY legacy data, never a production migration/backfill.
    await owner.query("INSERT INTO wallet.participation_hold(id,user_id,queue_id,team_id,amount_v,status,ledger_transaction_id) VALUES ($1,$2,$3,$4,1,'HELD',$5)",[randomUUID(),d.id,q.id,team,journal]);
    assert.equal((await post('admin/compliance/queue-terms',publishInput(q),maker)).body.error.code,'TERMS_SNAPSHOT_CONFLICT');assert.equal((await owner.query('SELECT 1 FROM tournament.registration_terms WHERE queue_id=$1',[q.id])).rowCount,0);
  });
  await run('password proof and full-payload idempotency cannot be bypassed; plaintext is never persisted generically',async()=>{
    const q=await ready(),secret='Test-only-team-secret-5167';await accept(q,d);await accept(q,c);
    const created=(await create(q,d,randomUUID(),{access_type:'PASSWORD_PROTECTED',password:secret})).body;
    await assert.rejects(join(q,created.team_id,c,randomUUID(),{password:'incorrect'}),{code:'TEAM_PASSWORD_INVALID'});
    const key=randomUUID(),joined=await join(q,created.team_id,c,key,{password:secret});assert.equal(joined.body.team_status,'READY');
    await assert.rejects(join(q,created.team_id,c,key,{password:'another-password'}),{code:'IDEMPOTENCY_KEY_REUSED'});
    const rows=(await owner.query("SELECT response_body AS data FROM infra.idempotency_record WHERE command LIKE 'CANONICAL_%' UNION ALL SELECT metadata FROM audit.audit_log UNION ALL SELECT payload FROM infra.outbox_event")).rows;assert.equal(JSON.stringify(rows).includes(secret),false);
    await withdraw(created.team_id,c);await withdraw(created.team_id,d);
  });
  await run('last queue slot race admits exactly two solo teams, never an unclaimed team',async()=>{
    const q=await ready({fee:'0',size:1});for(const who of [b,c,d])await accept(q,who);
    const attempts=await Promise.allSettled([b,c,d].map(who=>create(q,who)));assert.equal(attempts.filter(r=>r.status==='fulfilled').length,2);assert.equal(attempts.find(r=>r.status==='rejected').reason.code,'QUEUE_CAPACITY_FULL');
    const state=(await owner.query('SELECT claimed_entries,ready_entries FROM tournament.queue WHERE id=$1',[q.id])).rows[0];assert.deepEqual(state,{claimed_entries:2,ready_entries:2});
    assert.equal((await owner.query("SELECT 1 FROM tournament.queue_team_slot WHERE queue_id=$1 AND status='CLAIMED'",[q.id])).rowCount,2);
    for(const [i,r] of attempts.entries())if(r.status==='fulfilled')await withdraw(r.value.body.team_id,[b,c,d][i]);
  });
  await run('same actor across overlapping queues wins once; losing transaction has no artifacts',async()=>{
    const offset=22000000000,q1=await ready({offset}),q2=await ready({offset});await accept(q1,d);await accept(q2,d);
    const r=await Promise.allSettled([create(q1,d),create(q2,d)]);assert.equal(r.filter(v=>v.status==='fulfilled').length,1);assert.equal(r.find(v=>v.status==='rejected').reason.code,'SCHEDULE_CONFLICT');
    const loser=r[0].status==='rejected'?q1:q2;for(const count of Object.values(await counts(loser)))assert.equal(count,0);
    await withdraw(r.find(v=>v.status==='fulfilled').value.body.team_id,d);
  });
  await run('insufficient sandbox funds and unconfigured required game verification deny atomically',async()=>{
    const expensive=await ready({fee:'1000'});await accept(expensive,d);await assert.rejects(create(expensive,d),{code:'INSUFFICIENT_V'});for(const count of Object.values(await counts(expensive)))assert.equal(count,0);
    const q=await queue();q.source.required_verification='PROVIDER_VERIFIED';q.source.verification_policy_version='test-provider-policy';await publish(await approve(await draft(q)));await accept(q,d);
    await assert.rejects(create(q,d),{code:'GAME_VERIFICATION_REQUIRED'});for(const count of Object.values(await counts(q)))assert.equal(count,0);
  });
  await run('withdraw uses original fee despite changed pricing/disabled game; active current config cannot trap refund',async()=>{
    const q=await ready();await accept(q,d);const created=(await create(q,d)).body,before=await balances(d);
    await owner.query('UPDATE tournament.pricing_plan SET fee_per_player_v=20,expected_gross_v=80,prize_total_v=80 WHERE id=$1',[q.pricing]);
    await owner.query('UPDATE game.game SET enabled=false WHERE id=$1',[game]);
    try{const r=await withdraw(created.team_id,d);assert.equal(r.body.hold.status,'RELEASED');assert.equal(BigInt((await balances(d)).available_v)-BigInt(before.available_v),10n);}finally{await owner.query('UPDATE game.game SET enabled=true WHERE id=$1',[game]);}
  });
  await run('legacy member without canonical snapshot cannot make a team READY or be auto-refunded',async()=>{
    const q=await ready(),team=randomUUID(),member=randomUUID();await accept(q,c);
    await owner.query("INSERT INTO team.tournament_team(id,queue_id,name,access_type,captain_user_id,status,member_count,max_members) VALUES ($1,$2,'TEST legacy','OPEN',$3,'FORMING',1,2)",[team,q.id,b.id]);
    await owner.query("INSERT INTO team.tournament_team_member(id,team_id,queue_id,user_id,role) VALUES ($1,$2,$3,$4,'CAPTAIN')",[member,team,q.id,b.id]);
    await assert.rejects(join(q,team,c),{code:'ROSTER_VALIDATION_REQUIRED'});await assert.rejects(withdraw(team,b),{code:'ROSTER_VALIDATION_REQUIRED'});
    await owner.query("UPDATE team.tournament_team_member SET state='LEFT' WHERE id=$1",[member]);await owner.query("UPDATE tournament.tournament_instance SET status='CANCELLED' WHERE id=$1",[q.instance]);
  });
  await run('canonical final lock prevents withdrawal even if the scheduler phase is stale',async()=>{
    const q=await ready();await accept(q,d);const created=(await create(q,d)).body;
    const deadline=(await owner.query('SELECT final_lock_at FROM tournament.schedule_slot WHERE id=$1',[q.slot])).rows[0].final_lock_at;
    await owner.query("UPDATE tournament.schedule_slot SET final_lock_at=clock_timestamp()-interval '1 second' WHERE id=$1",[q.slot]);
    try{await assert.rejects(withdraw(created.team_id,d),{code:'ROSTER_LOCKED'});assert.equal((await owner.query('SELECT status FROM wallet.participation_hold WHERE id=$1',[created.hold.id])).rows[0].status,'HELD');}finally{await owner.query('UPDATE tournament.schedule_slot SET final_lock_at=$2 WHERE id=$1',[q.slot,deadline]);}
    assert.equal((await post(`teams/${created.team_id}/leave`,{amount_v:'999'},d)).status,400);
    const httpWithdrawal=await post(`teams/${created.team_id}/leave`,{},d);assert.equal(httpWithdrawal.status,200);assert.equal(httpWithdrawal.body.data.hold.status,'RELEASED');assert.equal(httpWithdrawal.headers['cache-control'],'no-store');
  });
  const lifecycle=app.get(RegistrationLifecycle);
  const life=(q,action,body={},who=maker,key=randomUUID())=>post(`admin/tournaments/instances/${q.instance}/${action}`,body,who,key);
  const waitDue=async q=>{
    const deadline=(await owner.query('SELECT final_lock_at FROM tournament.schedule_slot WHERE id=$1',[q.slot])).rows[0].final_lock_at;
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,deadline.getTime()-Date.now()+80)));
    assert.equal((await owner.query('SELECT final_lock_at<=clock_timestamp() AS due FROM tournament.schedule_slot WHERE id=$1',[q.slot])).rows[0].due,true);
  };
  if(process.env.REVIEWED_BR_ONLY==='1'){await battleRoyaleCases({app,run,owner,http,post,actor,queue,draft,approve,publish,accept,create,life,waitDue,maker,b,c});await headResultCases({app,run,owner,http,post,actor,queue,draft,approve,publish,accept,create,life,waitDue,maker});await deadlineCases({app,run,owner,actor,queue,draft,approve,publish,accept,create,life,waitDue});return;}
  const full=async(fee='0',deadlineSeconds=4)=>{
    const q=await ready({fee,size:1,deadlineSeconds});for(const who of [b,c])await accept(q,who);
    q.members=await Promise.all([b,c].map(who=>create(q,who)));return q;
  };
  const seedFinal=async q=>{
    const entries=(await owner.query('SELECT id FROM tournament.competition_entry WHERE tournament_instance_id=$1 ORDER BY entry_number',[q.instance])).rows;
    const match=randomUUID();
    // Owner-only TEST fixture for the separate match-execution slice, not an HTTP bypass or provider proof.
    await owner.query("UPDATE tournament.tournament_instance SET status='IN_PROGRESS' WHERE id=$1",[q.instance]);
    await owner.query("INSERT INTO tournament.match(id,tournament_instance_id,match_no,round,round_name,state,dispute_closes_at) VALUES ($1,$2,1,1,'TEST final','FINAL',clock_timestamp()-interval '1 second')",[match,q.instance]);
    for(const [i,e] of entries.entries())await owner.query('INSERT INTO tournament.match_participant(id,match_id,slot,entry_id) VALUES ($1,$2,$3,$4)',[randomUUID(),match,i===0?'A':'B',e.id]);
    await owner.query("INSERT INTO tournament.match_result(id,match_id,status,winner_entry_id,loser_entry_id,score_a,score_b,decided_by,finalized_at) VALUES ($1,$2,'FINAL',$3,$4,1,0,'MUTUAL_SUBMISSION',clock_timestamp())",[randomUUID(),match,entries[0].id,entries[1].id]);
    return match;
  };
  let lockedFree;
  await run('CCR017 FILL_FIRST creates exactly one unpublished child and never copies approval',async()=>{
    const q=await full('0',12),links=(await owner.query('SELECT * FROM tournament.registration_fill_first WHERE parent_instance_id=$1',[q.instance])).rows;
    assert.equal(links.length,1);const child=links[0];
    assert.equal((await owner.query('SELECT 1 FROM tournament.registration_terms WHERE queue_id=$1',[child.child_queue_id])).rowCount,0);
    const repeated=await Promise.all([life(q,'spawn-next'),life(q,'spawn-next')]);for(const r of repeated){assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.data.queue_id,child.child_queue_id);assert.equal(r.body.data.can_register,false);}
    assert.equal((await owner.query("SELECT 1 FROM tournament.tournament_instance WHERE schedule_slot_id=$1 AND status='OPEN'",[q.slot])).rowCount,1);
    const discovery=await http.get(`/api/v1/slots/${q.slot}/active-queue`).set('Authorization',b.authorization);assert.equal(discovery.body.data.queue_id,child.child_queue_id);assert.equal(discovery.body.data.can_register,false);
    await assert.rejects(commands.create(d.authorization,child.child_queue_id,{name:'TEST child',access_type:'OPEN',...selection(q,d)},randomUUID(),randomUUID()),{code:'TERMS_SNAPSHOT_CONFLICT'});
    const reviewedChild={id:child.child_queue_id,instance:child.child_instance_id,source:{...q.source,queue_id:child.child_queue_id,legal_document_id:randomUUID()}};
    await publish(await approve(await draft(reviewedChild)));
    assert.equal((await life(q,'spawn-next')).body.data.terms_published,true);
    assert.equal((await life(q,'spawn-next')).body.data.can_register,false);
    await withdraw(q.members[0].body.team_id,b);
    assert.equal((await owner.query('SELECT status FROM tournament.tournament_instance WHERE id=$1',[q.instance])).rows[0].status,'PENDING_ADMIN_APPROVAL');
    assert.equal((await life(q,'approve')).status,409);
    assert.equal((await life(q,'cancel',{reason:'TEST cancel forming parent'})).status,200);
  });
  await run('CCR017 lifecycle enforces capability, fresh MFA, strict DTO and explicit idempotency',async()=>{
    const q=await ready({fee:'0',size:1});
    assert.equal((await life(q,'cancel',{reason:'TEST denied'},b)).status,403);
    assert.equal((await life(q,'cancel',{reason:'TEST',user_id:b.id})).status,400);
    assert.equal((await life(q,'final-lock',{now:'2099-01-01'})).status,400);
    assert.equal((await http.post(`/api/v1/admin/tournaments/instances/${q.instance}/final-lock`).set('Authorization',maker.authorization).send({})).status,400);
    await owner.query("UPDATE identity.local_staff_session SET verified_until=clock_timestamp()-interval '1 second' WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)",[maker.id]);
    try{assert.equal((await life(q,'cancel',{reason:'TEST stale MFA'})).status,403);}finally{await owner.query("UPDATE identity.local_staff_session SET verified_until=clock_timestamp()+interval '10 minutes' WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)",[maker.id]);}
    assert.equal((await life(q,'cancel',{reason:'TEST cleanup'})).status,200);
  });
  await run('CCR017 final-lock revalidates eligibility; Audit failure rolls back every roster/readiness artifact',async()=>{
    const q=await full();lockedFree=q;
    assert.equal((await life(q,'final-lock')).body.error.code,'LIFECYCLE_NOT_DUE');
    assert.equal((await life(q,'approve')).status,200);await waitDue(q);
    await owner.query("UPDATE identity.user_account SET status='RESTRICTED' WHERE id=$1",[b.id]);
    try{assert.equal((await life(q,'final-lock')).body.error.code,'ACTIVE_ACCOUNT_REQUIRED');}finally{await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[b.id]);}
    const original=FoundationStore.prototype.appendAudit,key=randomUUID();FoundationStore.prototype.appendAudit=async function(tx,audit){if(audit.action==='ROSTER_LOCKED')throw new Error('TEST lock Audit failure');return original.call(this,tx,audit);};
    try{assert.equal((await life(q,'final-lock',{},maker,key)).status,500);}finally{FoundationStore.prototype.appendAudit=original;}
    assert.equal((await owner.query('SELECT 1 FROM tournament.competition_entry WHERE tournament_instance_id=$1',[q.instance])).rowCount,0);
    assert.equal((await owner.query('SELECT status FROM tournament.tournament_instance WHERE id=$1',[q.instance])).rows[0].status,'APPROVED');
    const r=await Promise.all([life(q,'final-lock',{},maker,key),life(q,'final-lock')]);for(const result of r){assert.equal(result.status,200,JSON.stringify(result.body));assert.equal(result.body.data.status,'ROSTER_LOCKED');}
    assert.deepEqual(r[0].body.data,r[1].body.data);
    const roster=(await owner.query('SELECT r.* FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=$1',[q.instance])).rows;
    assert.equal(roster.length,2);assert.ok(roster.every(r=>r.registration_snapshot_id&&r.game_account_uid.startsWith('UID_')&&r.checked_in_at===null));
    assert.equal((await owner.query('SELECT 1 FROM tournament.registration_readiness_request WHERE roster_member_id=ANY($1::uuid[])',[roster.map(r=>r.id)])).rowCount,2);
    assert.equal((await owner.query("SELECT 1 FROM operation.schedule_commitment WHERE instance_id=$1 AND state='ACTIVE'",[q.instance])).rowCount,2);
    const unsafe=await post(`admin/tournaments/instances/${q.instance}/finalize-check-in`,{},maker);assert.equal(unsafe.body.error.code,'CANONICAL_SOURCE_REQUIRED');
    assert.equal((await owner.query("SELECT 1 FROM tournament.competition_entry WHERE tournament_instance_id=$1 AND (status='DISQUALIFIED' OR check_in_status='NO_SHOW')",[q.instance])).rowCount,0);
  });
  await run('CCR017 free completion requires FINAL results and closed disputes; final facts become immutable',async()=>{
    const q=lockedFree,match=await seedFinal(q);
    assert.equal((await life(q,'complete')).body.error.code,'LIFECYCLE_TRANSITION_INVALID');
    await owner.query("UPDATE tournament.match_result SET status='PROVISIONAL' WHERE match_id=$1",[match]);
    assert.equal((await life(q,'finalize')).status,409);
    await owner.query("UPDATE tournament.match_result SET status='FINAL' WHERE match_id=$1",[match]);
    await owner.query("UPDATE tournament.match SET dispute_closes_at=clock_timestamp()+interval '1 hour' WHERE id=$1",[match]);assert.equal((await life(q,'finalize')).status,409);
    await owner.query("UPDATE tournament.match SET dispute_closes_at=clock_timestamp()-interval '1 second' WHERE id=$1",[match]);
    const dispute=randomUUID(),winner=(await owner.query('SELECT r.winner_entry_id,e.captain_user_id FROM tournament.match_result r JOIN tournament.competition_entry e ON e.id=r.winner_entry_id WHERE r.match_id=$1',[match])).rows[0];
    await owner.query("INSERT INTO tournament.match_dispute(id,match_id,disputant_user_id,disputant_entry_id,reason) VALUES ($1,$2,$3,$4,'TEST unresolved dispute')",[dispute,match,winner.captain_user_id,winner.winner_entry_id]);
    assert.equal((await life(q,'finalize')).status,409);
    await owner.query("UPDATE tournament.match_dispute SET status='RESOLVED',resolved_at=clock_timestamp() WHERE id=$1",[dispute]);
    const finalized=await life(q,'finalize');assert.equal(finalized.status,200,JSON.stringify(finalized.body));assert.equal(finalized.body.data.status,'FINALIZED');
    await assert.rejects(owner.query('UPDATE tournament.match_result SET score_a=2 WHERE match_id=$1',[match]),/immutable/);
    await assert.rejects(owner.query('UPDATE tournament.competition_entry SET seed_number=99 WHERE tournament_instance_id=$1',[q.instance]),/immutable/);
    const original=FoundationStore.prototype.appendOutbox,key=randomUUID();FoundationStore.prototype.appendOutbox=async function(tx,event){if(event.eventType==='TOURNAMENT_COMPLETED')throw new Error('TEST completion outbox failure');return original.call(this,tx,event);};
    try{assert.equal((await life(q,'complete',{},maker,key)).status,500);}finally{FoundationStore.prototype.appendOutbox=original;}
    assert.equal((await owner.query('SELECT status FROM tournament.tournament_instance WHERE id=$1',[q.instance])).rows[0].status,'IN_PROGRESS');
    assert.equal((await owner.query("SELECT 1 FROM operation.schedule_commitment WHERE instance_id=$1 AND state='ACTIVE'",[q.instance])).rowCount,2);
    assert.equal((await owner.query("SELECT 1 FROM team.registration_reservation WHERE queue_id=$1 AND state='ACTIVE'",[q.id])).rowCount,2);
    const completed=await Promise.all([life(q,'complete'),life(q,'complete')]);for(const r of completed){assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.data.status,'COMPLETED');}assert.deepEqual(completed[0].body.data,completed[1].body.data);
    assert.equal((await owner.query("SELECT 1 FROM operation.schedule_commitment WHERE instance_id=$1 AND state='ACTIVE'",[q.instance])).rowCount,0);
    assert.equal((await owner.query("SELECT 1 FROM team.registration_reservation WHERE queue_id=$1 AND state='ACTIVE'",[q.id])).rowCount,0);
    assert.equal((await owner.query('SELECT 1 FROM wallet.participation_hold WHERE queue_id=$1',[q.id])).rowCount,0);
  });
  await run('CCR017 shortage cancellation refunds original paid holds atomically even when live policy/game changes',async()=>{
    const q=await ready({size:1,deadlineSeconds:4});await accept(q,d);const member=(await create(q,d)).body,before=await balances(d);await waitDue(q);
    const assignment=randomUUID(),operatorCommitment=randomUUID();
    // Existing Operations state is a TEST-only fixture, not a qualification/provider grant.
    await owner.query("INSERT INTO operation.operator_assignment(id,tournament_instance_id,operator_user_id,state) VALUES ($1,$2,$3,'CONFIRMED')",[assignment,q.instance,reviewer.id]);
    await owner.query("INSERT INTO operation.schedule_commitment(id,user_id,instance_id,assignment_id,kind,starts_at,ends_at) VALUES ($1,$2,$3,$4,'OPERATOR_TOURNAMENT',$5,$6)",[operatorCommitment,reviewer.id,q.instance,assignment,q.terms.document.scheduling.player_busy_from,q.terms.document.scheduling.player_busy_until]);
    await owner.query('UPDATE tournament.pricing_plan SET fee_per_player_v=20,expected_gross_v=40,prize_total_v=40 WHERE id=$1',[q.pricing]);await owner.query('UPDATE game.game SET enabled=false WHERE id=$1',[game]);
    const original=FoundationStore.prototype.appendOutbox,key=randomUUID();FoundationStore.prototype.appendOutbox=async function(tx,event){if(event.eventType==='TOURNAMENT_CANCELLED')throw new Error('TEST cancel outbox failure');return original.call(this,tx,event);};
    try{assert.equal((await life(q,'final-lock',{},maker,key)).status,500);assert.equal((await owner.query('SELECT status FROM wallet.participation_hold WHERE id=$1',[member.hold.id])).rows[0].status,'HELD');}finally{FoundationStore.prototype.appendOutbox=original;}
    try{const r=await life(q,'final-lock',{},maker,key);assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.data.status,'CANCELLED');assert.equal(r.body.data.refunded_holds,1);assert.deepEqual((await life(q,'final-lock')).body.data,r.body.data);}finally{await owner.query('UPDATE game.game SET enabled=true WHERE id=$1',[game]);}
    assert.equal(BigInt((await balances(d)).available_v)-BigInt(before.available_v),10n);assert.equal((await owner.query('SELECT state FROM operation.schedule_commitment WHERE id=$1',[member.schedule_commitment_id])).rows[0].state,'RELEASED');
    assert.equal((await owner.query('SELECT state FROM operation.operator_assignment WHERE id=$1',[assignment])).rows[0].state,'CANCELLED');
    assert.equal((await owner.query('SELECT state FROM operation.schedule_commitment WHERE id=$1',[operatorCommitment])).rows[0].state,'RELEASED');
    assert.equal((await owner.query('SELECT 1 FROM operation.operator_reliability_event WHERE source_id=$1',[assignment])).rowCount,0);
  });
  await run('CCR017 cancellation fails closed for orphan or captured holds and never guesses a refund',async()=>{
    const q=await ready({size:1});await accept(q,d);const member=(await create(q,d)).body;
    const orphan=randomUUID(),journal=(await owner.query('SELECT ledger_transaction_id FROM wallet.participation_hold WHERE id=$1',[member.hold.id])).rows[0].ledger_transaction_id;
    // Intentionally corrupt owner-only legacy TEST fixture; not actual capture or a production repair.
    await owner.query("INSERT INTO wallet.participation_hold(id,user_id,queue_id,team_id,amount_v,status,ledger_transaction_id) VALUES ($1,$2,$3,$4,1,'HELD',$5)",[orphan,b.id,q.id,member.team_id,journal]);
    assert.equal((await life(q,'cancel',{reason:'TEST orphan deny'})).body.error.code,'ROSTER_VALIDATION_REQUIRED');
    await owner.query("UPDATE wallet.participation_hold SET status='RELEASED' WHERE id=$1",[orphan]);
    await owner.query("UPDATE wallet.participation_hold SET status='CAPTURED' WHERE id=$1",[member.hold.id]);
    assert.equal((await life(q,'cancel',{reason:'TEST captured deny'})).body.error.code,'ROSTER_VALIDATION_REQUIRED');
    assert.equal((await owner.query('SELECT state FROM operation.schedule_commitment WHERE id=$1',[member.schedule_commitment_id])).rows[0].state,'ACTIVE');
    await owner.query("UPDATE wallet.participation_hold SET status='HELD' WHERE id=$1",[member.hold.id]);
    assert.equal((await life(q,'cancel',{reason:'TEST clean canonical hold'})).status,200);
  });
  await run('CCR017 paid finalization cannot use legacy settlement or release funds without financial finality',async()=>{
    const q=await full('10');assert.equal((await life(q,'approve')).status,200);await waitDue(q);assert.equal((await life(q,'final-lock')).status,200);await seedFinal(q);
    assert.equal((await life(q,'finalize')).status,200);assert.equal((await life(q,'complete')).body.error.code,'FINANCIAL_FINALITY_REQUIRED');
    const legacy=await post(`admin/tournaments/instances/${q.instance}/capture-revenue`,{},maker);assert.equal(legacy.body.error.code,'FINANCIAL_FINALITY_REQUIRED');
    assert.equal((await owner.query("SELECT 1 FROM wallet.participation_hold WHERE queue_id=$1 AND status='HELD'",[q.id])).rowCount,2);
    assert.equal((await owner.query("SELECT 1 FROM operation.schedule_commitment WHERE instance_id=$1 AND state='ACTIVE'",[q.instance])).rowCount,2);
    assert.equal((await life(q,'cancel',{reason:'TEST no cancel after finality'})).status,409);
  });
  await run('CCR017 trusted worker cancels an expired unpublished child without inventing money or attendance',async()=>{
    const child=(await owner.query('SELECT child_instance_id FROM tournament.registration_fill_first WHERE parent_instance_id=$1',[lockedFree.instance])).rows[0].child_instance_id;
    const r=await lifecycle.processDueAsSystem();assert.ok(r.instances.some(i=>i.instance_id===child&&i.status==='CANCELLED'));
    assert.equal((await owner.query('SELECT status FROM tournament.tournament_instance WHERE id=$1',[child])).rows[0].status,'CANCELLED');
    const again=await lifecycle.processDueAsSystem();assert.equal(again.instances.some(i=>i.instance_id===child),false);
  });
  const finance=(q,action,who=maker,key=randomUUID(),body={})=>post(`admin/wallet/sandbox/tournaments/${q.instance}/${action}`,body,who,key);
  let paidFinance,financeMatch,financeEntries,financeAssignment;
  await run('CCR018 reviewed fixed prizes reject client amounts, invalid totals and pricing drift',async()=>{
    const q=await queue({finance:true});assert.equal((await post('admin/tournaments/registration-policies',{...q.source,settlement_policy:{...q.source.settlement_policy,amount_v:'999'}},maker)).status,400);
    await draft(q);await owner.query('UPDATE tournament.prize_rule_position SET amount_v=amount_v-1 WHERE pricing_plan_id=$1',[q.pricing]);
    assert.equal((await post(`admin/tournaments/registration-policies/${q.candidate.id}/approve`,{source_hash:q.candidate.source_hash,reason:'TEST drift'},reviewer)).status,409);
    const invalid=await queue({finance:true,positions:[{position_from:1,position_to:2,amount_v:'10'}]});assert.equal((await post('admin/tournaments/registration-policies',invalid.source,maker)).status,400);
  });
  await run('CCR018 finance HTTP requires capabilities/MFA/key/strict body and blocks unreviewed or pre-start capture',async()=>{
    const q=await ready({finance:true,fee:'10',size:2,prize:'16',platform:'17',operator:'7',positions:[{position_from:1,position_to:1,amount_v:'11'},{position_from:2,position_to:2,amount_v:'5'}],deadlineSeconds:4,startSeconds:6});paidFinance=q;
    assert.equal((await finance(q,'capture',b)).status,403);
    assert.equal((await finance(q,'capture',maker,randomUUID(),{amount_v:'0'})).status,400);
    assert.equal((await http.post(`/api/v1/admin/wallet/sandbox/tournaments/${q.instance}/capture`).set('Authorization',maker.authorization).send({})).status,400);
    await owner.query("UPDATE identity.local_staff_session SET verified_until=clock_timestamp()-interval '1 second' WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)",[maker.id]);
    try{assert.equal((await finance(q,'capture')).status,403);}finally{await owner.query("UPDATE identity.local_staff_session SET verified_until=clock_timestamp()+interval '10 minutes' WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)",[maker.id]);}
    for(const who of [a,b,c,d])await accept(q,who);
    const t1=(await create(q,b)).body;await join(q,t1.team_id,d);
    const t2=(await create(q,c)).body;await join(q,t2.team_id,a,randomUUID(),{game_account_revision:2});
    assert.equal((await life(q,'approve')).status,200);await waitDue(q);assert.equal((await life(q,'final-lock')).status,200);
    assert.equal((await finance(q,'capture')).body.error.code,'SANDBOX_SETTLEMENT_NOT_READY');
    financeEntries=(await owner.query('SELECT id FROM tournament.competition_entry WHERE tournament_instance_id=$1 ORDER BY entry_number',[q.instance])).rows;
    const starts=q.terms.document.scheduling.starts_at;await new Promise(resolve=>setTimeout(resolve,Math.max(0,Date.parse(starts)-Date.now()+60)));
    // TEST-only fixture for live-operation start not implemented by this finance slice.
    financeMatch=randomUUID();await owner.query("UPDATE tournament.tournament_instance SET status='IN_PROGRESS' WHERE id=$1",[q.instance]);
    await owner.query("INSERT INTO tournament.match(id,tournament_instance_id,match_no,round,round_name,state,started_at) VALUES ($1,$2,1,1,'TEST finance final','IN_PROGRESS',clock_timestamp())",[financeMatch,q.instance]);
    for(const [i,e] of financeEntries.entries())await owner.query('INSERT INTO tournament.match_participant(id,match_id,slot,entry_id) VALUES ($1,$2,$3,$4)',[randomUUID(),financeMatch,i?'B':'A',e.id]);
    const version='test-commission-'+randomUUID();await owner.query("INSERT INTO operation.assignment_policy(version,minimum_tier,minimum_reliability_bp,reliability_policy_version,require_identity,require_age,require_payout,allow_probation_manual_low_risk) VALUES ($1,'PROBATION',0,$1,false,false,false,true)",[version]);
    await owner.query('INSERT INTO operation.assignment_scope(instance_id,policy_version,rule_version,busy_start,busy_end,high_risk) VALUES ($1,$2,$3,$4,$5,false)',[q.instance,version,'test-rule',q.terms.document.scheduling.player_busy_from,q.terms.document.scheduling.player_busy_until]);
    financeAssignment=randomUUID();await owner.query("INSERT INTO operation.operator_assignment(id,tournament_instance_id,operator_user_id,state,policy_version,busy_start,busy_end) VALUES ($1,$2,$3,'ACTIVE',$4,$5,$6)",[financeAssignment,q.instance,reviewer.id,version,q.terms.document.scheduling.player_busy_from,q.terms.document.scheduling.player_busy_until]);
    await owner.query("INSERT INTO operation.schedule_commitment(id,user_id,instance_id,assignment_id,kind,starts_at,ends_at) VALUES ($1,$2,$3,$4,'OPERATOR_TOURNAMENT',$5,$6)",[randomUUID(),reviewer.id,q.instance,financeAssignment,q.terms.document.scheduling.player_busy_from,q.terms.document.scheduling.player_busy_until]);
  });
  await run('CCR018 capture Audit/outbox failure rolls back all holds, journals, escrow and receipt; concurrent retries capture once',async()=>{
    const q=paidFinance,key=randomUUID(),original=FoundationStore.prototype.appendOutbox;
    FoundationStore.prototype.appendOutbox=async function(tx,event){if(event.eventType==='SANDBOX_TOURNAMENT_CAPTURE')throw new Error('TEST capture outbox failure');return original.call(this,tx,event);};
    try{assert.equal((await finance(q,'capture',maker,key)).status,500);}finally{FoundationStore.prototype.appendOutbox=original;}
    assert.equal((await owner.query('SELECT 1 FROM wallet.sandbox_capture WHERE instance_id=$1',[q.instance])).rowCount,0);
    assert.equal((await owner.query("SELECT 1 FROM wallet.participation_hold WHERE queue_id=$1 AND status='HELD'",[q.id])).rowCount,4);
    const before=await balances(b),r=await Promise.all([finance(q,'capture',maker,key),finance(q,'capture')]);for(const v of r){assert.equal(v.status,200,JSON.stringify(v.body));assert.equal(v.body.data.status,'CAPTURED');}assert.deepEqual(r[0].body.data,r[1].body.data);
    assert.equal(BigInt(before.held_v)-BigInt((await balances(b)).held_v),10n);assert.equal((await owner.query('SELECT 1 FROM wallet.sandbox_capture_item WHERE instance_id=$1',[q.instance])).rowCount,4);
    assert.equal((await life(q,'cancel',{reason:'TEST captured cannot refund'})).status,409);
  });
  await run('CCR018 allocation conserves exact reviewed prize/operator/platform even after config edits',async()=>{
    const q=paidFinance;
    await owner.query('UPDATE tournament.pricing_plan SET prize_total_v=prize_total_v+10,expected_gross_v=expected_gross_v+10 WHERE id=$1',[q.pricing]);
    await owner.query('UPDATE tournament.prize_rule_position SET amount_v=amount_v+10 WHERE pricing_plan_id=$1',[q.pricing]);
    const r=await Promise.all([finance(q,'allocate'),finance(q,'allocate')]);for(const v of r){assert.equal(v.status,200,JSON.stringify(v.body));assert.equal(v.body.data.prize_v,'16');assert.equal(v.body.data.operator_v,'7');assert.equal(v.body.data.platform_v,'17');}
    assert.equal((await owner.query('SELECT 1 FROM wallet.sandbox_allocation WHERE instance_id=$1',[q.instance])).rowCount,1);
    const rec=await finance(q,'reconcile');assert.equal(rec.body.data.status,'RECONCILED');assert.deepEqual(rec.body.data.balances,{REVENUE:'0',PRIZE:'16',OPERATOR:'7',PLATFORM:'17'});
    assert.equal((await finance(q,'settle')).body.error.code,'SANDBOX_SETTLEMENT_NOT_READY');
    await owner.query("UPDATE identity.local_staff SET capabilities=array_append(capabilities,'OPERATOR_ASSIGNMENT') WHERE user_id=$1",[maker.id]);
    assert.equal((await post(`admin/operators/assignments/${financeAssignment}/complete`,{},maker)).status,409);
    await owner.query("UPDATE tournament.match SET state='FINAL',dispute_closes_at=clock_timestamp()-interval '1 second' WHERE id=$1",[financeMatch]);
    await owner.query("INSERT INTO tournament.match_result(id,match_id,status,winner_entry_id,loser_entry_id,score_a,score_b,decided_by,finalized_at) VALUES ($1,$2,'FINAL',$3,$4,1,0,'MUTUAL_SUBMISSION',clock_timestamp())",[randomUUID(),financeMatch,financeEntries[0].id,financeEntries[1].id]);
    assert.equal((await life(q,'finalize')).status,200);
    assert.equal((await finance(q,'settle')).body.error.code,'SANDBOX_SETTLEMENT_NOT_READY');
    for(const state of ['NO_SHOW','REMOVED']){await owner.query('UPDATE operation.operator_assignment SET state=$2 WHERE id=$1',[financeAssignment,state]);assert.equal((await finance(q,'settle')).body.error.code,'SANDBOX_SETTLEMENT_NOT_READY');}
    await owner.query("UPDATE operation.operator_assignment SET state='ACTIVE' WHERE id=$1",[financeAssignment]);
    assert.equal((await post(`admin/operators/assignments/${financeAssignment}/complete`,{},maker)).status,200);
  });
  await run('CCR018 sanction updates serialize with recipient Identity locks and block payout without forfeiture',async()=>{
    const q=paidFinance,caseId=randomUUID(),violation=randomUUID(),sanction=randomUUID();
    await owner.query("INSERT INTO moderation.moderation_case(id,case_number,subject_user_id,summary) VALUES ($1,$2,$3,'TEST finance lock protocol')",[caseId,caseId,d.id]);
    await owner.query("INSERT INTO moderation.violation(id,case_id,subject_user_id,violation_type,severity,decision_actor_id) VALUES ($1,$2,$3,'RULE_INFRACTION','LOW',$4)",[violation,caseId,d.id,maker.id]);
    await owner.query("INSERT INTO moderation.sanction(id,case_id,violation_id,subject_user_id,sanction_type,state,reason,appeal_deadline,issued_by_id) VALUES ($1,$2,$3,$4,'FEATURE_RESTRICTION','DRAFT','TEST finance protocol',clock_timestamp()+interval '1 day',$5)",[sanction,caseId,violation,d.id,maker.id]);
    const lock=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL}),writer=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL});await lock.connect();await writer.connect();
    try{
      await lock.query('BEGIN');await lock.query('SELECT id FROM identity.user_account WHERE id=$1 FOR UPDATE',[d.id]);
      const pid=(await writer.query('SELECT pg_backend_pid() AS id')).rows[0].id;
      const updating=writer.query("UPDATE moderation.sanction SET state='ACTIVE' WHERE id=$1",[sanction]);
      let blocked=false;for(let n=0;n<100&&!blocked;n++){blocked=(await owner.query("SELECT wait_event_type='Lock' AS blocked FROM pg_stat_activity WHERE pid=$1",[pid])).rows[0]?.blocked===true;if(!blocked)await new Promise(r=>setTimeout(r,10));}
      assert.equal(blocked,true,'Sanction state update must wait on recipient lock, not just unchanged FK');
      await lock.query('ROLLBACK');await updating;
      assert.equal((await finance(q,'settle')).body.error.code,'TOURNAMENT_RESTRICTED');
      assert.equal((await owner.query('SELECT 1 FROM wallet.sandbox_entitlement WHERE instance_id=$1',[q.instance])).rowCount,0);
    }finally{await lock.query('ROLLBACK');await lock.end();await writer.end();await owner.query("UPDATE moderation.sanction SET state='REVOKED' WHERE id=$1",[sanction]);}
  });
  await run('CCR018 blocked recipient preserves escrow, records deduplicated attention and never forfeits prizes',async()=>{
    const q=paidFinance;await owner.query("UPDATE identity.user_account SET status='RESTRICTED' WHERE id=$1",[d.id]);
    try{for(let n=0;n<2;n++)assert.equal((await finance(q,'settle')).status,403);}finally{await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[d.id]);}
    assert.equal((await owner.query('SELECT 1 FROM wallet.sandbox_entitlement WHERE instance_id=$1',[q.instance])).rowCount,0);
    assert.equal((await owner.query("SELECT 1 FROM wallet.sandbox_finance_attention WHERE instance_id=$1 AND reason_code='ACTIVE_ACCOUNT_REQUIRED'",[q.instance])).rowCount,1);
  });
  await run('CCR018 settlement failure rolls back every credit/entitlement/proof; retry pays all starters and commission once',async()=>{
    const q=paidFinance,key=randomUUID(),before=await balances(reviewer),original=FoundationStore.prototype.appendAudit;
    FoundationStore.prototype.appendAudit=async function(tx,audit){if(audit.action==='SANDBOX_TOURNAMENT_SETTLE')throw new Error('TEST settle Audit failure');return original.call(this,tx,audit);};
    try{assert.equal((await finance(q,'settle',maker,key)).status,500);}finally{FoundationStore.prototype.appendAudit=original;}
    assert.equal((await owner.query('SELECT 1 FROM wallet.sandbox_entitlement WHERE instance_id=$1',[q.instance])).rowCount,0);assert.equal((await balances(reviewer)).available_v,before.available_v);
    const results=await Promise.all([finance(q,'settle',maker,key),finance(q,'settle')]);for(const r of results){assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.data.status,'SETTLED');}assert.deepEqual(results[0].body.data,results[1].body.data);
    assert.equal(BigInt((await balances(reviewer)).available_v)-BigInt(before.available_v),7n);
    const awards=(await owner.query('SELECT kind,user_id,amount_v::text,placement FROM wallet.sandbox_entitlement WHERE instance_id=$1 ORDER BY kind,placement,user_id',[q.instance])).rows;
    assert.equal(awards.filter(a=>a.kind==='PRIZE').length,4);assert.equal(awards.filter(a=>a.kind==='OPERATOR').length,1);
    assert.deepEqual(awards.filter(a=>a.placement===1).map(a=>a.amount_v),['6','5']);assert.deepEqual(awards.filter(a=>a.placement===2).map(a=>a.amount_v),['3','2']);
    const check=await finance(q,'reconcile');assert.equal(check.body.data.financially_final,true);assert.deepEqual(check.body.data.balances,{REVENUE:'0',PRIZE:'0',OPERATOR:'0',PLATFORM:'17'});
    assert.equal((await life(q,'complete')).status,200);assert.equal((await life(q,'complete')).status,200);
    assert.equal((await owner.query("SELECT 1 FROM operation.schedule_commitment WHERE instance_id=$1 AND state='ACTIVE'",[q.instance])).rowCount,0);
    await assert.rejects(owner.query("UPDATE wallet.sandbox_financial_finality SET proof_hash=$2 WHERE instance_id=$1",[q.instance,'a'.repeat(64)]),/immutable/);
    await owner.query("UPDATE identity.local_staff SET capabilities=ARRAY['FINANCE'] WHERE user_id=$1",[maker.id]);
    try{assert.equal((await finance(q,'settle',maker,key)).status,403);}finally{await owner.query("UPDATE identity.local_staff SET capabilities=ARRAY['FINANCE','TOURNAMENT_OPERATIONS','OPERATOR_ASSIGNMENT'] WHERE user_id=$1",[maker.id]);}
  });
  await run('CCR018 mismatched mutable hold or extra escrow movement invalidates proof; reconcile persists attention without repairs',async()=>{
    const q=paidFinance,item=(await owner.query('SELECT hold_id FROM wallet.sandbox_capture_item WHERE instance_id=$1 LIMIT 1',[q.instance])).rows[0];
    await owner.query("UPDATE wallet.participation_hold SET status='RELEASED' WHERE id=$1",[item.hold_id]);
    const r=await finance(q,'reconcile');assert.equal(r.body.data.status,'FINANCE_ATTENTION');assert.equal((await owner.query('SELECT status FROM wallet.participation_hold WHERE id=$1',[item.hold_id])).rows[0].status,'RELEASED');
    await owner.query("UPDATE wallet.participation_hold SET status='CAPTURED' WHERE id=$1",[item.hold_id]);
    assert.equal((await finance(q,'reconcile')).body.data.status,'RECONCILED');
    const escrow=(await owner.query("SELECT account_id FROM wallet.sandbox_fund_account WHERE instance_id=$1 AND bucket='PLATFORM'",[q.instance])).rows[0].account_id;
    // TEST-only fault injection of an unexplained escrow credit; never silently repair immutable journals.
    await auth.withSessionActor(maker.authorization,(tx,actor,store)=>new SandboxLedgerPort().postWithin(tx,store,actor,randomUUID(),{reference:'TEST_EXTRA_'+randomUUID(),purpose:'SANDBOX_INTERNAL_MOVEMENT',lines:[{accountId:clearing,bucket:'AVAILABLE',direction:'DEBIT',amountV:'1'},{accountId:escrow,bucket:'AVAILABLE',direction:'CREDIT',amountV:'1'}]}));
    assert.equal((await finance(q,'reconcile')).body.data.status,'FINANCE_ATTENTION');
  });
  await battleRoyaleCases({app,run,owner,http,post,actor,queue,draft,approve,publish,accept,create,life,waitDue,maker,b,c});
  await headResultCases({app,run,owner,http,post,actor,queue,draft,approve,publish,accept,create,life,waitDue,maker});
  await deadlineCases({app,run,owner,actor,queue,draft,approve,publish,accept,create,life,waitDue});
  await backofficeQueryCases({run,owner,http,actor,queue,maker,a});
  const restrictions=await participationRestrictionCases({run,owner,app,auth,http,post,actor,ready,accept,create,join,withdraw,balances,wallets,game,maker,counts,life,waitDue});
  await readinessCases({run,owner,app,http,post,actor,ready,accept,create,life,waitDue,maker});
  await attendanceCases({run,owner,app,http,post,actor,ready,accept,create,join,life,waitDue,maker});
  await absenceReviewCases({run,owner,app,http,post,actor,ready,accept,create,join,life,waitDue,maker,reviewer});
  await run('withdraw needs no new rules, active account or current GameAccount and promotes captain',async()=>{
    await publishRule('PLAYER_CODE_OF_CONDUCT');await owner.query("UPDATE identity.user_account SET status='RESTRICTED' WHERE id=$1",[a.id]);
    try{const key=randomUUID(),r=await withdraw(first.team_id,a,key);assert.equal(r.body.status,'LEFT');assert.equal(r.body.team_status,'FORMING');assert.equal(r.body.hold.status,'RELEASED');assert.deepEqual((await withdraw(first.team_id,a,key)).body,r.body);}finally{await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[a.id]);}
    const team=(await owner.query('SELECT captain_user_id,member_count FROM team.tournament_team WHERE id=$1',[first.team_id])).rows[0];assert.notEqual(team.captain_user_id,a.id);assert.equal(team.member_count,1);
    assert.equal((await owner.query('SELECT state FROM operation.schedule_commitment WHERE id=$1',[first.schedule_commitment_id])).rows[0].state,'RELEASED');
    assert.equal((await owner.query('SELECT identity FROM tournament.registration_identity_snapshot WHERE id=$1',[first.game_identity_snapshot_id])).rows[0].identity.ign,'TEST captured IGN');
  });
  await run('CCR019 new global rule publication cannot trap an existing debt payment',async()=>{
    const id=await restrictions.debt();assert.equal((await restrictions.pay(id)).status,200);
  });
  await run('DB identity history cannot be rewritten; receipt/audit/outbox contain no UID/password/legal text',async()=>{
    await assert.rejects(owner.query("UPDATE tournament.registration_identity_snapshot SET uid='FORGED' WHERE id=$1",[first.game_identity_snapshot_id]),/immutable/);
    await assert.rejects(owner.query('UPDATE team.tournament_team_member SET user_id=$2 WHERE id=$1',[first.member_id,maker.id]),{code:'23503'},'Captured member ownership is also protected by exact composite FK');
    const generic=(await owner.query("SELECT response_body AS data FROM infra.idempotency_record WHERE command LIKE 'CANONICAL_%' UNION ALL SELECT metadata FROM audit.audit_log WHERE resource_type IN ('REGISTRATION_POLICY','TOURNAMENT_TEAM') UNION ALL SELECT payload FROM infra.outbox_event WHERE aggregate_type='TOURNAMENT_TEAM'")).rows;
    const serialized=JSON.stringify(generic);assert.equal(serialized.includes('UID_'+a.id.replaceAll('-','')),false);assert.equal(serialized.includes('TEST captured IGN'),false);assert.equal(serialized.includes('Reviewed fixture, not a real legal policy.'),false);
  });
});

