import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
import pg from 'pg';
import * as argon2 from 'argon2';
import request from 'supertest';
import {Test} from '@nestjs/testing';
import {AppModule} from '../apps/api/src/app.module.ts';
import {HttpExceptionFilter} from '../apps/api/src/shared/errors/http-exception.filter.ts';
import {LocalAuthService,hashToken} from '../apps/api/src/modules/identity/infrastructure/local-auth-service.ts';
import {LocalRulesService} from '../apps/api/src/modules/identity/infrastructure/local-rules-service.ts';
import {FoundationStore} from '../apps/api/src/infrastructure/persistence/foundation-store.ts';
import {OwnedRegistrationGameAccount} from '../apps/api/src/modules/game/infrastructure/registration-game-account.ts';
import {PlayerScheduleCommitmentPort} from '../apps/api/src/modules/operation/application/player-schedule-commitment-port.ts';
import {registrationTermsHash} from '../apps/api/src/modules/tournament/application/registration-terms-hash.ts';
import {termsFixture} from '../apps/api/test/fixtures/registration-terms.ts';

test('CCR-015 real PG/HTTP prerequisites: terms acceptance, private owner facts and unified schedule',{
  skip:process.env.RUN_LOCAL_REGISTRATION_PREREQUISITES!=='1',timeout:120000,
},async context=>{
  for(const value of [process.env.DATABASE_URL,process.env.MIGRATION_DATABASE_URL]){
    assert.ok(value);const url=new URL(value);assert.ok(['127.0.0.1','localhost'].includes(url.hostname)&&url.pathname.endsWith('_test'),'Loopback *_test only');
  }
  process.env.NODE_ENV='test';process.env.AUTH_LOCAL_ENABLED='true';process.env.AUTH_LOCAL_SIGNING_KEY=randomBytes(32).toString('hex');process.env.REDIS_URL='redis://127.0.0.1:6379';
  const owner=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL});await owner.connect();context.after(()=>owner.end());
  const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:4});context.after(()=>pool.end());const store=new FoundationStore(pool);
  const module=await Test.createTestingModule({imports:[AppModule]}).compile(),app=module.createNestApplication({logger:false});
  app.setGlobalPrefix('api/v1');app.useGlobalFilters(new HttpExceptionFilter());await app.init();context.after(()=>app.close());
  const auth=app.get(LocalAuthService),rules=app.get(LocalRulesService),http=request(app.getHttpServer()),limit=auth.limit.bind(auth),namespace=randomUUID();let bucket='setup';
  auth.limit=(action,ip)=>limit(action,`${namespace}:${bucket}:${ip}`);
  const run=(name,work)=>context.test(name,async()=>{bucket=randomUUID();await work();});
  async function actor(){
    const id=randomUUID(),email=`registration-${id}@example.com`,password=randomBytes(24).toString('hex');
    await owner.query(`INSERT INTO identity.user_account(id,canonical_email,email,username,status,email_verified_at)
      VALUES ($1,$2,$2,'registration_fixture','ACTIVE',clock_timestamp())`,[id,email]);
    await owner.query('INSERT INTO identity.credential(user_id,password_hash) VALUES ($1,$2)',[id,await argon2.hash(password,{type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1})]);
    const login=await http.post('/api/v1/auth/login').send({email,password});assert.equal(login.status,200);
    return {id,authorization:`Bearer ${login.body.data.access_token}`};
  }
  const a=await actor(),b=await actor(),stale=await actor();
  for(const type of ['COMMUNITY_RULES','PLAYER_CODE_OF_CONDUCT']){
    const version=randomUUID(),content=`TEST ONLY ${type} ${version}`,hash=hashToken(content);
    await owner.query(`INSERT INTO identity.rule_document(rule_type,version,effective_from,content_ref,content_hash,required)
      VALUES ($1,$2,clock_timestamp(),'test-only://registration',$3,true)`,[type,version,hash]);
    await owner.query('INSERT INTO identity.rule_document_content(rule_type,rule_version,content_hash,content) VALUES ($1,$2,$3,$4)',[type,version,hash,content]);
    for(const who of [a,b])await rules.accept(who.authorization,{ruleType:type,ruleVersion:version,contentHash:hash},randomUUID());
  }
  const base=termsFixture();
  await owner.query("INSERT INTO game.game(id,code,name,enabled) VALUES ($1,$2,'TEST registration',true)",[base.game.game_id,`G_${randomUUID().replaceAll('-','').toUpperCase()}`]);
  await owner.query("INSERT INTO game.game_mode(id,game_id,code,name,team_size,participant_type) VALUES ($1,$2,'TEST','TEST registration',1,'SOLO')",[base.game.game_mode_id,base.game.game_id]);
  await owner.query('INSERT INTO game.operator_mode_rule(mode_id,game_id,rule_version) VALUES ($1,$2,$3)',[base.game.game_mode_id,base.game.game_id,base.game.game_mode_rule_version]);
  await owner.query(`INSERT INTO game.server_identifier_policy(game_id,server,policy_version,identifier_kind,effective_from)
    VALUES ($1,$2,$3,'ASCII_TOKEN',clock_timestamp()-interval '1 minute')`,[base.game.game_id,base.game.server,base.game.identifier_policy_version]);
  async function queue({publish=true,change=()=>{},changeDocument=()=>{}}={}){
    const d=termsFixture(),template=randomUUID(),pricing=randomUUID();d.game={...base.game};change(d);
    await owner.query(`INSERT INTO tournament.tournament_template(id,game_mode_id,code,name,format,participant_type,required_entries,players_per_entry)
      VALUES ($1,$2,$3,'TEST registration','SINGLE_ELIMINATION','SOLO',2,1)`,[template,base.game.game_mode_id,`T_${template.toUpperCase()}`]);
    await owner.query(`INSERT INTO tournament.pricing_plan(id,template_id,code,fee_per_player_v,expected_gross_v,platform_fee_v,operator_commission_v,prize_total_v)
      VALUES ($1,$2,$3,10,20,2,2,16)`,[pricing,template,`P_${pricing.toUpperCase()}`]);
    await owner.query(`INSERT INTO tournament.schedule_slot(id,template_id,pricing_plan_id,slot_code,opens_at,final_lock_at,starts_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,[d.slot_id,template,pricing,d.slot_id,d.scheduling.opens_at,d.scheduling.final_lock_at,d.scheduling.starts_at]);
    await owner.query('INSERT INTO tournament.tournament_instance(id,schedule_slot_id) VALUES ($1,$2)',[d.instance_id,d.slot_id]);
    await owner.query('INSERT INTO tournament.queue(id,instance_id,max_entries) VALUES ($1,$2,2)',[d.queue_id,d.instance_id]);
    changeDocument(d);const hash=registrationTermsHash(d);
    if(publish)await owner.query(`INSERT INTO tournament.registration_terms(id,queue_id,version,terms_hash,document,published_at)
      VALUES ($1,$2,$3,$4,$5,$6)`,[d.snapshot_id,d.queue_id,d.version,hash,d,d.published_at]);
    return {d,hash};
  }
  const current=await queue(),body=q=>({terms_snapshot_id:q.d.snapshot_id,terms_hash:q.hash});
  const get=(q,who=a)=>http.get(`/api/v1/tournaments/queues/${q.d.queue_id}/terms`).set('Authorization',who.authorization);
  const accept=(q=current,who=a,key=randomUUID(),input=body(q))=>http.post(`/api/v1/queues/${q.d.queue_id}/terms/acceptances`).set('Authorization',who.authorization).set('Idempotency-Key',key).send(input);
  await run('terms reads require session and expose only canonical complete frame',async()=>{
    assert.equal((await http.get(`/api/v1/tournaments/queues/${current.d.queue_id}/terms`)).status,401);
    const r=await get(current);assert.equal(r.status,200);assert.equal(r.headers['cache-control'],'no-store');assert.deepEqual(r.body.data,{id:current.d.snapshot_id,queue_id:current.d.queue_id,version:current.d.version,terms_hash:current.hash,document:current.d});assert.ok(r.body.meta.request_id);
  });
  await run('legacy incomplete snapshots never become current terms',async()=>{
    const q=await queue({publish:false});
    await owner.query(`INSERT INTO tournament.queue_terms_snapshot(id,queue_id,entry_fee_v,prize_total_v,platform_fee_v,operator_commission_v,refund_policy,tax_notice)
      VALUES ($1,$2,0,0,0,0,'TEST legacy','TEST legacy')`,[randomUUID(),q.d.queue_id]);
    assert.equal((await get(q)).body.error.code,'TERMS_SNAPSHOT_CONFLICT');assert.equal((await accept(q)).body.error.code,'TERMS_SNAPSHOT_CONFLICT');
  });
  await run('read rejects incomplete, wrong frame, wrong scope, future and tampered hash',async()=>{
    const invalid=[d=>{delete d.no_show.refund_content;},d=>{d.instance_id=randomUUID();},d=>{d.published_at=new Date(Date.now()+10000).toISOString();}];
    for(const changeDocument of invalid){const q=await queue({changeDocument});assert.equal((await get(q)).body.error.code,'TERMS_SNAPSHOT_CONFLICT');}
    const q=await queue({publish:false});await owner.query(`INSERT INTO tournament.registration_terms(id,queue_id,version,terms_hash,document,published_at)
      VALUES ($1,$2,$3,$4,$5,$6)`,[q.d.snapshot_id,q.d.queue_id,q.d.version,'0'.repeat(64),q.d,q.d.published_at]);assert.equal((await get(q)).body.error.code,'TERMS_SNAPSHOT_CONFLICT');
  });
  await run('unknown fields, keys and queries cannot inject acceptance authority',async()=>{
    for(const input of [{...body(current),user_id:b.id},{...body(current),accepted_at:new Date().toISOString()},{terms_hash:current.hash}])assert.equal((await accept(current,a,randomUUID(),input)).status,400);
    assert.equal((await http.post(`/api/v1/queues/${current.d.queue_id}/terms/acceptances`).set('Authorization',a.authorization).send(body(current))).status,400);
    assert.equal((await http.get(`/api/v1/tournaments/queues/${current.d.queue_id}/terms?user_id=x`).set('Authorization',a.authorization)).status,400);
  });
  await run('cross-queue snapshot and changed hash reject before acceptance',async()=>{
    const q=await queue();for(const input of [body(q),{...body(current),terms_hash:'b'.repeat(64)}])assert.equal((await accept(current,a,randomUUID(),input)).body.error.code,'TERMS_SNAPSHOT_CONFLICT');
    assert.equal((await owner.query('SELECT 1 FROM tournament.registration_terms_acceptance WHERE queue_id=$1',[current.d.queue_id])).rowCount,0);
  });
  await run('current global rules required; stale actor cannot accept',async()=>{assert.equal((await accept(current,stale)).body.error.code,'REQUIRED_RULE_NOT_ACCEPTED');});
  let receipt;
  await run('same and different keys raced: one immutable acceptance and one Audit',async()=>{
    const key=randomUUID(),responses=await Promise.all([accept(current,a,key),accept(current,a,key),accept()]);
    for(const r of responses)assert.equal(r.status,200);receipt=responses[0].body.data;for(const r of responses)assert.deepEqual(r.body.data,receipt);
    assert.deepEqual(Object.keys(receipt).sort(),['accepted_at','id','queue_id','terms_hash','terms_snapshot_id','terms_version']);
    assert.equal((await owner.query('SELECT 1 FROM tournament.registration_terms_acceptance WHERE user_id=$1 AND queue_id=$2',[a.id,current.d.queue_id])).rowCount,1);
    assert.equal((await owner.query("SELECT 1 FROM audit.audit_log WHERE actor_id=$1 AND resource_id=$2 AND action='QUEUE_TERMS_ACCEPTED'",[a.id,current.d.snapshot_id])).rowCount,1);
    assert.equal((await accept(current,a,key,{...body(current),terms_hash:'b'.repeat(64)})).body.error.code,'IDEMPOTENCY_KEY_REUSED');
  });
  await run('acceptance alone creates no membership, hold, schedule, or event',async()=>{
    for(const table of ['team.tournament_team_member','wallet.participation_hold'])assert.equal((await owner.query(`SELECT 1 FROM ${table} WHERE queue_id=$1`,[current.d.queue_id])).rowCount,0);
    assert.equal((await owner.query('SELECT 1 FROM operation.schedule_commitment WHERE instance_id=$1',[current.d.instance_id])).rowCount,0);
    assert.equal((await owner.query('SELECT 1 FROM infra.outbox_event WHERE aggregate_id=$1',[current.d.snapshot_id])).rowCount,0);
  });
  await run('audit failure rolls back acceptance and idempotency; retry succeeds',async()=>{
    const q=await queue(),key=randomUUID(),original=FoundationStore.prototype.appendAudit;
    FoundationStore.prototype.appendAudit=async function(tx,audit){if(audit.action==='QUEUE_TERMS_ACCEPTED')throw new Error('TEST Audit failure');return original.call(this,tx,audit);};
    try{assert.equal((await accept(q,a,key)).status,500);}finally{FoundationStore.prototype.appendAudit=original;}
    assert.equal((await owner.query('SELECT 1 FROM tournament.registration_terms_acceptance WHERE queue_id=$1',[q.d.queue_id])).rowCount,0);
    assert.equal((await owner.query('SELECT 1 FROM infra.idempotency_record WHERE actor_id=$1 AND key=$2',[a.id,key])).rowCount,0);assert.equal((await accept(q,a,key)).status,200);
  });
  await run('closed/deadline queues deny new acceptance; repeated acceptance preserves timestamp',async()=>{
    const q=await queue();await owner.query("UPDATE tournament.queue SET phase='LOCKING' WHERE id=$1",[q.d.queue_id]);assert.equal((await accept(q)).body.error.code,'REGISTRATION_LOCKED');
    const past=await queue({change:d=>{const offset=Date.now()-86400000;Object.assign(d,termsFixture(offset),{game:base.game});}});assert.equal((await accept(past)).body.error.code,'REGISTRATION_LOCKED');
    await owner.query("UPDATE tournament.queue SET phase='CLOSED' WHERE id=$1",[current.d.queue_id]);assert.deepEqual((await accept()).body.data,receipt);
  });
  await run('current authorization rechecked for replay; restricted/revoked session denied',async()=>{
    await owner.query("UPDATE identity.user_account SET status='RESTRICTED' WHERE id=$1",[a.id]);try{assert.equal((await accept()).status,403);assert.equal((await get(current)).status,403);}finally{await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[a.id]);}
    const revoked=await actor();await owner.query('UPDATE identity.session SET revoked_at=clock_timestamp() WHERE user_id=$1',[revoked.id]);assert.equal((await get(current,revoked)).status,401);
  });
  await run('DB immutability, least privilege and exact acceptance foreign key',async()=>{
    await assert.rejects(owner.query('UPDATE tournament.registration_terms SET terms_hash=$1 WHERE id=$2',['b'.repeat(64),current.d.snapshot_id]),/immutable/);
    await assert.rejects(owner.query('DELETE FROM tournament.registration_terms_acceptance WHERE id=$1',[receipt.id]),/immutable/);
    const privilege=(await pool.query(`SELECT has_table_privilege(current_user,'tournament.registration_terms','INSERT') AS publish,
      has_table_privilege(current_user,'tournament.registration_terms_acceptance','UPDATE') AS rewrite`)).rows[0];assert.deepEqual(privilege,{publish:true,rewrite:false});
    await assert.rejects(pool.query(`INSERT INTO tournament.registration_terms(id,queue_id,version,terms_hash,document,published_at)
      VALUES ($1,$2,$3,$4,$5,$6)`,[randomUUID(),current.d.queue_id,current.d.version,current.hash,current.d,current.d.published_at]),/Reviewed policy provenance/);
    await assert.rejects(pool.query(`INSERT INTO tournament.registration_terms_acceptance(id,user_id,queue_id,terms_snapshot_id,terms_version,terms_hash,accepted_at)
      VALUES ($1,$2,$3,$4,$5,$6,clock_timestamp()+interval '1 year')`,[randomUUID(),b.id,current.d.queue_id,current.d.snapshot_id,current.d.version,current.hash]),{code:'42501'},'Runtime cannot supply acceptance clock');
    await assert.rejects(pool.query(`INSERT INTO tournament.registration_terms_acceptance(id,user_id,queue_id,terms_snapshot_id,terms_version,terms_hash)
      VALUES ($1,$2,$3,$4,$5,$6)`,[randomUUID(),b.id,current.d.queue_id,current.d.snapshot_id,current.d.version,'b'.repeat(64)]),{code:'23503'});
  });
  const accounts=app.get(OwnedRegistrationGameAccount),accountId=randomUUID();
  await owner.query(`INSERT INTO game.game_account(id,user_id,game_id,server,uid,ign,identifier_policy_version,created_at,updated_at)
    VALUES ($1,$2,$3,$4,'TEST_UID','TEST IGN',$5,clock_timestamp(),clock_timestamp())`,[accountId,a.id,base.game.game_id,base.game.server,base.game.identifier_policy_version]);
  const owned=(actor=a.id,revision=1,scope=base.game)=>store.transaction(tx=>accounts.ownedWithin(tx,actor,{id:accountId,revision},scope));
  await run('Game owner checks ownership, revision and scope; never grants provider verification',async()=>{
    const fact=await owned();assert.equal(fact.verification_level,'UNVERIFIED');assert.equal(fact.verification_evidence,null);assert.equal(fact.uid,'TEST_UID');
    await assert.rejects(owned(b.id),{code:'GAME_ACCOUNT_NOT_FOUND'});await assert.rejects(owned(a.id,2),{code:'GAME_ACCOUNT_REVISION_CONFLICT'});
    await assert.rejects(owned(a.id,1,{...base.game,game_mode_rule_version:'wrong-rule'}),{code:'GAME_CONFIGURATION_UNAVAILABLE'});
    await assert.rejects(owned(a.id,1,{...base.game,server:'UNKNOWN'}),{code:'GAME_CONFIGURATION_UNAVAILABLE'});
    await owner.query(`INSERT INTO game.server_identifier_policy(game_id,server,policy_version,identifier_kind,effective_from)
      VALUES ($1,'TEST_ALT',$2,'ASCII_TOKEN',clock_timestamp()-interval '1 minute')`,[base.game.game_id,base.game.identifier_policy_version]);
    await assert.rejects(owned(a.id,1,{...base.game,server:'TEST_ALT'}),{code:'GAME_ACCOUNT_REQUIRED'});
    await owner.query('UPDATE game.game SET enabled=false WHERE id=$1',[base.game.game_id]);try{await assert.rejects(owned(),{code:'GAME_CONFIGURATION_UNAVAILABLE'});}finally{await owner.query('UPDATE game.game SET enabled=true WHERE id=$1',[base.game.game_id]);}
    await owner.query("UPDATE game.game_account SET ign='NEW IGN',revision=revision+1 WHERE id=$1",[accountId]);assert.equal(fact.ign,'TEST IGN');await assert.rejects(owned(),{code:'GAME_ACCOUNT_REVISION_CONFLICT'});assert.equal((await owned(a.id,2)).ign,'NEW IGN');
    await owner.query(`INSERT INTO game.server_identifier_policy(game_id,server,policy_version,identifier_kind,effective_from)
      VALUES ($1,$2,'test-new-policy','ASCII_TOKEN',clock_timestamp())`,[base.game.game_id,base.game.server]);
    await assert.rejects(owned(a.id,2),{code:'GAME_CONFIGURATION_UNAVAILABLE'});
  });
  const schedule=app.get(PlayerScheduleCommitmentPort),from=Date.now()+86400000,until=from+3600000;
  await run('Player vs Operator schedule conflict and adjacency use one DB exclusion',async()=>{
    const q=await queue(),operatorId=randomUUID();await owner.query(`INSERT INTO operation.schedule_commitment(id,user_id,instance_id,kind,starts_at,ends_at)
      VALUES ($1,$2,$3,'OPERATOR_TOURNAMENT',$4,$5)`,[operatorId,b.id,q.d.instance_id,new Date(from),new Date(until)]);
    await assert.rejects(store.transaction(tx=>schedule.reserveWithin(tx,{id:randomUUID(),user_id:b.id,instance_id:current.d.instance_id,from:from+1,until:until+1})),{code:'23P01'});
    const id=randomUUID();await store.transaction(tx=>schedule.reserveWithin(tx,{id,user_id:b.id,instance_id:current.d.instance_id,from:until,until:until+3600000}));
    assert.equal(await store.transaction(tx=>schedule.releaseWithin(tx,{id:operatorId,user_id:b.id,instance_id:q.d.instance_id})),false,'Player port cannot release Operator');
    assert.equal(await store.transaction(tx=>schedule.releaseWithin(tx,{id,user_id:a.id,instance_id:current.d.instance_id})),false,'Wrong owner denied');
    assert.equal(await store.transaction(tx=>schedule.releaseWithin(tx,{id,user_id:b.id,instance_id:current.d.instance_id})),true);
    assert.equal(await store.transaction(tx=>schedule.releaseWithin(tx,{id,user_id:b.id,instance_id:current.d.instance_id})),false);
  });
  await run('concurrent overlapping Player commitments: one winner; failed transaction leaves no row',async()=>{
    const inputs=[0,1].map(()=>({id:randomUUID(),user_id:a.id,instance_id:current.d.instance_id,from,until}));
    const raced=await Promise.allSettled(inputs.map(input=>store.transaction(tx=>schedule.reserveWithin(tx,input))));assert.equal(raced.filter(r=>r.status==='fulfilled').length,1);assert.equal(raced.find(r=>r.status==='rejected').reason.code,'23P01');
    const id=randomUUID();await assert.rejects(store.transaction(async tx=>{await schedule.reserveWithin(tx,{id,user_id:a.id,instance_id:current.d.instance_id,from:until,until:until+1000});throw new Error('TEST rollback');}),/TEST rollback/);
    assert.equal((await owner.query('SELECT 1 FROM operation.schedule_commitment WHERE id=$1',[id])).rowCount,0);
  });
  await run('registration gate remains closed even with accepted canonical terms',async()=>{
    const r=await http.post(`/api/v1/queues/${current.d.queue_id}/teams`).set('Authorization',a.authorization).set('Idempotency-Key',randomUUID()).send({name:'TEST Team',access_type:'OPEN',game_account_id:accountId,game_account_revision:2,...body(current)});
    assert.equal(r.body.error.code,'REGISTRATION_CONTRACT_NOT_READY');
  });
});
