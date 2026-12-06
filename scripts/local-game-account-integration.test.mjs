import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
import pg from 'pg';
import request from 'supertest';
import {Test} from '@nestjs/testing';
import {AppModule} from '../apps/api/src/app.module.ts';
import {HttpExceptionFilter} from '../apps/api/src/shared/errors/http-exception.filter.ts';
import {LocalAuthService,hashToken} from '../apps/api/src/modules/identity/infrastructure/local-auth-service.ts';
import {LocalRulesService} from '../apps/api/src/modules/identity/infrastructure/local-rules-service.ts';
import {LocalGameAccountService,createGameAccountFields} from '../apps/api/src/modules/game/infrastructure/local-game-account-service.ts';
import {FoundationStore} from '../apps/api/src/infrastructure/persistence/foundation-store.ts';

test('GameAccount real HTTP/PG: verified onboarding, rules, unique UID races, ownership, replay, revision and rollback',{
  skip:process.env.RUN_LOCAL_GAME_ACCOUNT_INTEGRATION!=='1',
},async(context)=>{
  for(const url of [process.env.DATABASE_URL,process.env.MIGRATION_DATABASE_URL])assert.ok(url&&new URL(url).pathname.endsWith('_test'),'Isolated *_test database required');
  process.env.NODE_ENV='test';process.env.AUTH_LOCAL_ENABLED='true';process.env.AUTH_LOCAL_SIGNING_KEY=randomBytes(32).toString('hex');process.env.REDIS_URL='redis://127.0.0.1:6379';
  const owner=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL});await owner.connect();context.after(()=>owner.end());
  const module=await Test.createTestingModule({imports:[AppModule]}).compile();
  const app=module.createNestApplication({logger:false});app.setGlobalPrefix('api/v1');app.useGlobalFilters(new HttpExceptionFilter());await app.init();context.after(()=>app.close());
  const auth=app.get(LocalAuthService),limit=auth.limit.bind(auth),namespace=randomUUID();auth.limit=(action,ip)=>limit(action,`${namespace}:${ip}`);
  const http=request(app.getHttpServer()),correlation=randomUUID();
  async function signup() {
    const email=`game-${randomUUID()}@example.com`,password=randomBytes(24).toString('hex');
    const registered=await http.post('/api/v1/auth/register').send({email,password,username:'game_player'});assert.equal(registered.status,201);
    const blocked=await http.post('/api/v1/auth/login').send({email,password});assert.equal(blocked.body.error.code,'EMAIL_NOT_VERIFIED');
    const mail=await (await fetch('http://127.0.0.1:8025/api/v1/messages')).json();const entry=mail.messages.find(m=>m.To.some(t=>t.Address===email));assert.ok(entry);
    const full=await (await fetch(`http://127.0.0.1:8025/api/v1/message/${entry.ID}`)).json();const token=full.Text.match(/\b[a-f0-9]{64}\b/)?.[0];assert.ok(token);
    assert.equal((await http.post('/api/v1/auth/verify-email').send({token})).status,200);
    const login=await http.post('/api/v1/auth/login').send({email,password});assert.equal(login.status,200);
    return {id:registered.body.data.id,authorization:`Bearer ${login.body.data.access_token}`,email,password,access:login.body.data.access_token};
  }
  const a=await signup(),b=await signup();
  const catalog=()=>http.get('/api/v1/games').set('Authorization',a.authorization);
  assert.deepEqual((await catalog()).body.data,[],'Migration seeds no games');
  const create=(actor,body,key=randomUUID())=>http.post('/api/v1/users/me/game-accounts').set('Authorization',actor.authorization).set('Idempotency-Key',key).set('x-correlation-id',correlation).send(body);
  const gameId=randomUUID(),body={game_id:gameId,server:'LOCAL',uid:'90000000000000000000000000000001',ign:'Local Player'};
  assert.equal((await http.post('/api/v1/users/me/game-accounts').set('Authorization',a.authorization).send(body)).status,400,'Key mandatory');
  assert.equal((await http.post('/api/v1/users/me/game-accounts').set('Idempotency-Key',randomUUID()).send(body)).status,401);
  assert.equal((await create(a,{...body,user_id:b.id})).status,400);
  assert.equal((await create(a,{...body,password:'never-game-password'})).status,400);

  const rules=app.get(LocalRulesService),accounts=app.get(LocalGameAccountService);
  async function policyDocument(type) {
    const version=`game-${randomUUID()}`,content=`TEST FIXTURE ONLY ${type} ${version}`,hash=hashToken(content);
    await owner.query('BEGIN');
    try {
      await owner.query("SELECT pg_advisory_xact_lock(hashtextextended('identity-rule:' || $1::text,0))",[type]);
      await owner.query(`INSERT INTO identity.rule_document(rule_type,version,effective_from,content_ref,content_hash,required) VALUES ($1,$2,clock_timestamp(),$3,$4,true)`,[type,version,'test-only://game-rules',hash]);
      await owner.query('INSERT INTO identity.rule_document_content(rule_type,rule_version,content_hash,content) VALUES ($1,$2,$3,$4)',[type,version,hash,content]);
      await owner.query('COMMIT');
    }catch(e){await owner.query('ROLLBACK');throw e;}
    return {ruleType:type,ruleVersion:version,contentHash:hash};
  }
  const community=await policyDocument('COMMUNITY_RULES'),player=await policyDocument('PLAYER_CODE_OF_CONDUCT');
  assert.equal((await create(a,body)).body.error.code,'REQUIRED_RULE_NOT_ACCEPTED');
  await rules.accept(a.authorization,community,correlation);
  assert.equal((await create(a,body)).body.error.code,'REQUIRED_RULE_NOT_ACCEPTED','Player conduct also required');
  for(const actor of [a,b]){await rules.accept(actor.authorization,community,correlation);await rules.accept(actor.authorization,player,correlation);}
  assert.equal((await create(a,body)).body.error.code,'GAME_CONFIGURATION_UNAVAILABLE');
  await owner.query(`INSERT INTO game.game(id,code,name,enabled) VALUES ($1,$2,'Synthetic Test Game',true)`,[gameId,`TEST_${randomUUID().replaceAll('-','').toUpperCase()}`]);
  await owner.query(`INSERT INTO game.server_identifier_policy(game_id,server,policy_version,identifier_kind,effective_from) VALUES ($1,'LOCAL','v1','DECIMAL',now()-interval '1 minute'),($1,'FUTURE','v1','ASCII_TOKEN',now()+interval '1 day')`,[gameId]);
  const listed=await catalog();assert.equal(listed.status,200);assert.equal(listed.body.data.length,1);assert.deepEqual(listed.body.data[0].servers,[{server:'LOCAL',identifier_kind:'DECIMAL',policy_version:'v1'}]);
  assert.equal((await create(a,{...body,uid:'Alpha_1'})).body.error.code,'GAME_IDENTIFIER_INVALID');
  assert.equal((await create(a,{...body,server:'FUTURE'})).body.error.code,'GAME_CONFIGURATION_UNAVAILABLE');
  await owner.query('UPDATE game.game SET enabled=false WHERE id=$1',[gameId]);
  assert.equal((await create(a,body)).body.error.code,'GAME_CONFIGURATION_UNAVAILABLE');
  await owner.query('UPDATE game.game SET enabled=true WHERE id=$1',[gameId]);
  const key=randomUUID();
  const duplicates=await Promise.all([create(a,body,key),create(a,body,key)]);assert.deepEqual(duplicates.map(r=>r.status),[201,201]);
  assert.deepEqual(duplicates[0].body.data,duplicates[1].body.data);const receipt=duplicates[0].body.data;
  assert.deepEqual(Object.keys(receipt).sort(),['id','revision','verification_state']);assert.equal(receipt.verification_state,'UNVERIFIED');
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM game.game_account WHERE game_id=$1 AND uid=$2',[gameId,body.uid])).rows[0].n,1);
  assert.equal((await owner.query("SELECT count(*)::int AS n FROM audit.audit_log WHERE action='GAME_ACCOUNT_CREATED' AND resource_id=$1",[receipt.id])).rows[0].n,1);
  assert.equal((await create(a,{...body,uid:'10002'},key)).body.error.code,'IDEMPOTENCY_KEY_REUSED');
  assert.equal((await create(a,body)).body.error.code,'GAME_UID_CONFLICT');
  assert.equal((await create(b,body)).body.error.code,'GAME_UID_CONFLICT');
  const contenders=await Promise.all([create(a,{...body,uid:'10003'}),create(b,{...body,uid:'10003'})]);assert.deepEqual(contenders.map(r=>r.status).sort(),[201,409]);
  const mine=actor=>http.get('/api/v1/users/me/game-accounts').set('Authorization',actor.authorization);
  const firstMine=await mine(a);assert.equal(firstMine.status,200);assert.equal(firstMine.headers['cache-control'],'no-store');
  assert.equal(firstMine.body.data.find(r=>r.id===receipt.id).uid,body.uid);
  assert.equal((await mine(b)).body.data.some(r=>r.id===receipt.id),false,'No cross-owner read leak');
  const patch=(actor,id,input,key=randomUUID())=>http.patch(`/api/v1/users/me/game-accounts/${id}`).set('Authorization',actor.authorization).set('Idempotency-Key',key).set('x-correlation-id',correlation).send(input);
  assert.equal((await patch(b,receipt.id,{ign:'Intruder',expected_revision:1})).status,404);
  assert.equal((await patch(a,receipt.id,{ign:'Changed',expected_revision:1,uid:'10099'})).status,400);
  const updateKey=randomUUID(),updateBody={ign:'  New Local Player  ',expected_revision:1};
  const updates=await Promise.all([patch(a,receipt.id,updateBody,updateKey),patch(a,receipt.id,updateBody,updateKey)]);
  assert.deepEqual(updates.map(r=>r.status),[200,200]);assert.deepEqual(updates[0].body.data,updates[1].body.data);assert.equal(updates[0].body.data.revision,2);
  const raced=await Promise.all([patch(a,receipt.id,{ign:'New Name A',expected_revision:2}),patch(a,receipt.id,{ign:'New Name B',expected_revision:2})]);assert.deepEqual(raced.map(r=>r.status).sort(),[200,409]);
  assert.equal((await patch(a,receipt.id,updateBody,updateKey)).body.data.revision,2,'Replay returns original receipt, not current profile');
  const current=(await mine(a)).body.data.find(r=>r.id===receipt.id);assert.equal(current.revision,3);assert.equal(current.uid,body.uid);assert.equal(current.verification_state,'UNVERIFIED');

  // Fail after account insert: audit, idempotency and canonical row must all roll back.
  const rollbackKey=randomUUID(),rollbackBody={...body,uid:'10004'},originalAudit=FoundationStore.prototype.appendAudit;
  FoundationStore.prototype.appendAudit=async function(tx,event){if(event.action==='GAME_ACCOUNT_CREATED')throw new Error('Injected test-only audit failure');return originalAudit.call(this,tx,event);};
  try{assert.equal((await create(a,rollbackBody,rollbackKey)).status,500);}finally{FoundationStore.prototype.appendAudit=originalAudit;}
  assert.equal((await owner.query('SELECT 1 FROM game.game_account WHERE game_id=$1 AND uid=$2',[gameId,rollbackBody.uid])).rowCount,0);
  assert.equal((await owner.query('SELECT 1 FROM infra.idempotency_record WHERE actor_id=$1 AND command=$2 AND key=$3',[a.id,'LOCAL_CREATE_GAME_ACCOUNT',rollbackKey])).rowCount,0);
  assert.equal((await create(a,rollbackBody,rollbackKey)).status,201,'Retry succeeds after failed transaction');
  const persisted=(await owner.query("SELECT response_body FROM infra.idempotency_record WHERE actor_id=$1 AND command LIKE 'LOCAL_%GAME_ACCOUNT%'",[a.id])).rows;
  const audit=(await owner.query("SELECT metadata FROM audit.audit_log WHERE actor_id=$1 AND resource_type='GAME_ACCOUNT'",[a.id])).rows;
  for(const secret of [body.uid,body.ign,a.email,a.password,a.access,'New Local Player'])assert.equal(JSON.stringify([...persisted,...audit]).includes(secret),false,'No raw private identity/credentials in generic records');

  await assert.rejects(owner.query('UPDATE game.game_account SET uid=\'10099\' WHERE id=$1',[receipt.id]),/immutable/);
  await assert.rejects(owner.query('UPDATE game.server_identifier_policy SET identifier_kind=\'ASCII_TOKEN\' WHERE game_id=$1',[gameId]),/immutable/);
  const runtime=new pg.Client({connectionString:process.env.DATABASE_URL});await runtime.connect();
  try{
    await assert.rejects(runtime.query('UPDATE game.game SET enabled=false WHERE id=$1',[gameId]),{code:'42501'});
    await assert.rejects(runtime.query('UPDATE game.game_account SET user_id=$2 WHERE id=$1',[receipt.id,b.id]),{code:'42501'});
    await assert.rejects(runtime.query('DELETE FROM game.game_account WHERE id=$1',[receipt.id]),{code:'42501'});
  }finally{await runtime.end();}
  // Backfill new policy and preserve existing identity's original policy reference.
  await owner.query(`INSERT INTO game.server_identifier_policy(game_id,server,policy_version,identifier_kind,effective_from) VALUES ($1,'LOCAL','v2','ASCII_TOKEN',clock_timestamp())`,[gameId]);
  const newPolicy=await create(a,{...body,uid:'Alpha_2'});assert.equal(newPolicy.status,201);
  assert.equal((await mine(a)).body.data.find(r=>r.id===newPolicy.body.data.id).identifier_policy_version,'v2');
  assert.equal((await mine(a)).body.data.find(r=>r.id===receipt.id).identifier_policy_version,'v1');

  await owner.query("UPDATE identity.user_account SET status='RESTRICTED' WHERE id=$1",[a.id]);
  assert.equal((await mine(a)).status,200);
  assert.equal((await patch(a,receipt.id,{ign:'Blocked',expected_revision:3})).body.error.code,'ACTIVE_ACCOUNT_REQUIRED');
  await assert.rejects(accounts.create(a.authorization,createGameAccountFields(body),key,correlation),{code:'ACTIVE_ACCOUNT_REQUIRED'});
  await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[a.id]);
  await policyDocument('PLAYER_CODE_OF_CONDUCT');
  await assert.rejects(accounts.create(a.authorization,createGameAccountFields(body),key,correlation),{code:'REQUIRED_RULE_NOT_ACCEPTED'},'Replay cannot bypass a new rule version');
  await owner.query("UPDATE identity.user_account SET status='TEMPORARILY_SUSPENDED' WHERE id=$1",[a.id]);assert.equal((await mine(a)).body.error.code,'ACCOUNT_SUSPENDED');
  await owner.query("UPDATE identity.user_account SET status='PERMANENTLY_BANNED' WHERE id=$1",[a.id]);assert.equal((await mine(a)).body.error.code,'ACCOUNT_BANNED');
  assert.equal((await http.post('/api/v1/auth/logout').set('Authorization',b.authorization)).status,200);
  assert.equal((await mine(b)).status,401);
});
