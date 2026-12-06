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
import {LocalWalletService} from '../apps/api/src/modules/wallet/infrastructure/local-wallet-service.ts';
import {SandboxLedgerPort} from '../apps/api/src/modules/wallet/infrastructure/sandbox-ledger-port.ts';
import {FoundationStore} from '../apps/api/src/infrastructure/persistence/foundation-store.ts';
import {exceptionLedgerCases} from './exception-ledger-cases.mjs';

test('Fake Wallet real PG/HTTP: zero init, own read, balanced immutable journal, replay, concurrency and rollback',{
  skip:process.env.RUN_LOCAL_WALLET_INTEGRATION!=='1',
},async(context)=>{
  for(const url of [process.env.DATABASE_URL,process.env.MIGRATION_DATABASE_URL])assert.ok(url&&new URL(url).pathname.endsWith('_test'),'Isolated *_test database required');
  process.env.NODE_ENV='test';process.env.AUTH_LOCAL_ENABLED='true';process.env.AUTH_LOCAL_SIGNING_KEY=randomBytes(32).toString('hex');process.env.REDIS_URL='redis://127.0.0.1:6379';
  delete process.env.REAL_MONEY_ENTRY_ENABLED;delete process.env.REAL_MONEY_PAYOUT_ENABLED;
  const owner=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL});await owner.connect();context.after(()=>owner.end());
  const module=await Test.createTestingModule({imports:[AppModule]}).compile(),app=module.createNestApplication({logger:false});
  app.setGlobalPrefix('api/v1');app.useGlobalFilters(new HttpExceptionFilter());await app.init();context.after(()=>app.close());
  const auth=app.get(LocalAuthService),rules=app.get(LocalRulesService),walletService=app.get(LocalWalletService),namespace=randomUUID(),limit=auth.limit.bind(auth);
  auth.limit=(action,ip)=>limit(action,`${namespace}:${ip}`);
  const http=request(app.getHttpServer()),correlation=randomUUID();
  async function actor(verified=true) {
    const id=randomUUID(),email=`wallet-${id}@example.com`,password=randomBytes(24).toString('hex');
    // Verified fixtures only in *_test; Auth/mail verification has its own real suite.
    await owner.query(`INSERT INTO identity.user_account(id,canonical_email,email,username,status,email_verified_at) VALUES ($1,$2,$2,'wallet_player','ACTIVE',$3)`,[id,email,verified?new Date():null]);
    await owner.query('INSERT INTO identity.credential(user_id,password_hash) VALUES ($1,$2)',[id,await argon2.hash(password,{type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1})]);
    const response=await http.post('/api/v1/auth/login').send({email,password});
    if(!verified){assert.equal(response.body.error.code,'EMAIL_NOT_VERIFIED');return {id};}
    assert.equal(response.status,200);return {id,authorization:`Bearer ${response.body.data.access_token}`};
  }
  const a=await actor(),b=await actor();await actor(false);
  const read=who=>http.get('/api/v1/wallet').set('Authorization',who.authorization);
  const history=(who,cursor)=>http.get('/api/v1/wallet/ledger').set('Authorization',who.authorization).query(cursor?{cursor}:{});
  const initialize=(who,key=randomUUID(),body={})=>http.post('/api/v1/wallet').set('Authorization',who.authorization).set('Idempotency-Key',key).set('x-correlation-id',correlation).send(body);
  assert.equal((await read(a)).body.error.code,'WALLET_NOT_INITIALIZED');
  assert.equal((await history(a)).status,404);
  assert.equal((await http.get('/api/v1/wallet')).status,401);
  assert.equal((await http.post('/api/v1/wallet').set('Authorization',a.authorization).send({})).status,400);
  assert.equal((await initialize(a,randomUUID(),{amount_v:'100',user_id:b.id})).status,400);
  assert.equal((await initialize(a)).body.error.code,'REQUIRED_RULE_NOT_ACCEPTED');
  const terms=[];
  for(const type of ['COMMUNITY_RULES','PLAYER_CODE_OF_CONDUCT']) {
    const version=`wallet-${randomUUID()}`,content=`TEST ONLY ${type} ${version}`,hash=hashToken(content);
    await owner.query('BEGIN');
    try{await owner.query("SELECT pg_advisory_xact_lock(hashtextextended('identity-rule:' || $1::text,0))",[type]);
      await owner.query(`INSERT INTO identity.rule_document(rule_type,version,effective_from,content_ref,content_hash,required) VALUES ($1,$2,clock_timestamp(),'test-only://wallet',$3,true)`,[type,version,hash]);
      await owner.query('INSERT INTO identity.rule_document_content(rule_type,rule_version,content_hash,content) VALUES ($1,$2,$3,$4)',[type,version,hash,content]);await owner.query('COMMIT');
    }catch(e){await owner.query('ROLLBACK');throw e;}
    terms.push({ruleType:type,ruleVersion:version,contentHash:hash});
  }
  for(const who of [a,b])for(const term of terms)await rules.accept(who.authorization,term,correlation);
  const key=randomUUID(),race=await Promise.all([initialize(a,key),initialize(a,key),initialize(a)]);
  assert.deepEqual(race.map(r=>r.status),[200,200,200]);assert.deepEqual(race[0].body.data,race[1].body.data);assert.deepEqual(race[0].body.data,race[2].body.data);
  const wallet=race[0].body.data;assert.equal(wallet.currency,'FAKE_V');assert.equal(wallet.mode,'SANDBOX');
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM wallet.wallet_account WHERE user_id=$1',[a.id])).rows[0].n,1);
  assert.equal((await owner.query("SELECT count(*)::int AS n FROM audit.audit_log WHERE actor_id=$1 AND action='LOCAL_SANDBOX_WALLET_INITIALIZED'",[a.id])).rows[0].n,1);
  const zero=(await read(a)).body.data;assert.equal(zero.available_v,'0');assert.equal(zero.held_v,'0');assert.equal(zero.pending_withdraw_v,'0');assert.equal(zero.reference_vnd_per_unit,'1000');assert.equal(zero.real_money_enabled,false);assert.equal(zero.cash_redeemable,false);
  assert.deepEqual((await history(a)).body.data,{entries:[],next_cursor:null});
  assert.equal((await http.get('/api/v1/wallet').set('Authorization',a.authorization).query({user_id:b.id})).status,400);
  assert.equal((await history(a,'0')).status,400);
  for(const path of ['top-up','withdraw','transfer'])assert.equal((await http.post(`/api/v1/wallet/${path}`).set('Authorization',a.authorization).send({amount_v:'100'})).status,404);
  await initialize(b);const bWallet=(await read(b)).body.data;assert.notEqual(bWallet.id,wallet.id);

  const c=await actor();for(const term of terms)await rules.accept(c.authorization,term,correlation);
  const initAudit=FoundationStore.prototype.appendAudit,failedKey=randomUUID();
  FoundationStore.prototype.appendAudit=async function(tx,event){if(event.action==='LOCAL_SANDBOX_WALLET_INITIALIZED')throw new Error('Injected init audit failure');return initAudit.call(this,tx,event);};
  try{assert.equal((await initialize(c,failedKey)).status,500);}finally{FoundationStore.prototype.appendAudit=initAudit;}
  assert.equal((await owner.query('SELECT 1 FROM wallet.wallet_account WHERE user_id=$1',[c.id])).rowCount,0);
  assert.equal((await owner.query('SELECT 1 FROM infra.idempotency_record WHERE actor_id=$1 AND command=$2 AND key=$3',[c.id,'LOCAL_INITIALIZE_WALLET',failedKey])).rowCount,0);
  assert.equal((await initialize(c,failedKey)).status,200);

  const clearing=randomUUID();await owner.query("INSERT INTO wallet.wallet_account(id,account_type) VALUES ($1,'SANDBOX_CLEARING')",[clearing]);
  const port=new SandboxLedgerPort();
  const post=(who,journal)=>auth.withSessionActor(who.authorization,(tx,id,store)=>port.postWithin(tx,store,id,correlation,journal));
  const funding={reference:randomUUID(),purpose:'SANDBOX_TEST_FUNDING',lines:[
    {accountId:clearing,bucket:'AVAILABLE',direction:'DEBIT',amountV:'9007199254740993'},
    {accountId:wallet.id,bucket:'AVAILABLE',direction:'CREDIT',amountV:'9007199254740993'},
  ]};
  const posted=await Promise.all([post(a,funding),post(a,funding)]);assert.deepEqual(posted[0],posted[1]);
  assert.equal((await read(a)).body.data.available_v,'9007199254740993');
  assert.equal((await read(b)).body.data.available_v,'0','Funding fixture cannot leak to other wallet');
  await assert.rejects(post(a,{...funding,lines:funding.lines.map(l=>({...l,amountV:'1'}))}),{code:'SANDBOX_JOURNAL_CONFLICT'});
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM wallet.ledger_entry WHERE transaction_id=$1',[posted[0].id])).rows[0].n,2);
  const move={reference:randomUUID(),purpose:'SANDBOX_INTERNAL_MOVEMENT',lines:[
    {accountId:wallet.id,bucket:'AVAILABLE',direction:'DEBIT',amountV:'10'},
    {accountId:wallet.id,bucket:'HELD',direction:'CREDIT',amountV:'10'},
  ]};await post(a,move);
  const balances=(await read(a)).body.data;assert.equal(balances.available_v,'9007199254740983');assert.equal(balances.held_v,'10');

  const runtime=new pg.Pool({connectionString:process.env.DATABASE_URL,max:4});context.after(()=>runtime.end());const store=new FoundationStore(runtime);
  await assert.rejects(runtime.query("INSERT INTO wallet.wallet_account(id,account_type) VALUES ($1,'SANDBOX_CLEARING')",[randomUUID()]),/cannot provision/);
  await assert.rejects(runtime.query('UPDATE wallet.currency_config SET reference_vnd_per_unit=1'),{code:'42501'});
  await assert.rejects(runtime.query('UPDATE wallet.wallet_account SET user_id=$2 WHERE id=$1',[wallet.id,b.id]),{code:'42501'});
  await assert.rejects(owner.query('UPDATE wallet.ledger_entry SET amount_v=1 WHERE transaction_id=$1',[posted[0].id]),/immutable/);
  await assert.rejects(owner.query('DELETE FROM wallet.ledger_transaction WHERE id=$1',[posted[0].id]),/immutable/);
  await assert.rejects(owner.query('UPDATE wallet.currency_config SET real_money_enabled=true'),/immutable/);
  await assert.rejects(runtime.query(`INSERT INTO wallet.ledger_entry(transaction_id,line_no,account_id,bucket,direction,amount_v) VALUES ($1,3,$2,'AVAILABLE','CREDIT',1)`,[posted[0].id,wallet.id]),/closed/,'Cannot append lines to an already committed journal');
  const rawHeader=async(tx)=>{const id=randomUUID();await tx.query('INSERT INTO wallet.ledger_transaction(id,business_reference,request_hash,purpose) VALUES ($1,$2,$3,$4)',[id,randomUUID(),'a'.repeat(64),'SANDBOX_INTERNAL_MOVEMENT']);return id;};
  await assert.rejects(store.transaction(rawHeader),/balanced/,'Header without lines cannot commit');
  await assert.rejects(store.transaction(async tx=>{const id=await rawHeader(tx);await tx.query(`INSERT INTO wallet.ledger_entry(transaction_id,line_no,account_id,bucket,direction,amount_v) VALUES ($1,1,$2,'AVAILABLE','CREDIT',2),($1,2,$3,'AVAILABLE','DEBIT',1)`,[id,wallet.id,clearing]);}),/balanced/);
  const spend={reference:randomUUID(),purpose:'SANDBOX_INTERNAL_MOVEMENT',lines:[
    {accountId:bWallet.id,bucket:'AVAILABLE',direction:'DEBIT',amountV:'1'},
    {accountId:wallet.id,bucket:'AVAILABLE',direction:'CREDIT',amountV:'1'},
  ]};await assert.rejects(post(a,spend),/negative/);
  assert.equal((await owner.query('SELECT 1 FROM wallet.ledger_transaction WHERE business_reference=$1',[spend.reference])).rowCount,0);
  const overflow={...funding,reference:randomUUID(),lines:funding.lines.map(l=>({...l,amountV:'9223372036854775807'}))};await assert.rejects(post(a,overflow),/overflow/);
  // Independent runtime transactions contend on the same bucket; only one spend fits.
  await post(a,{reference:randomUUID(),purpose:'SANDBOX_TEST_FUNDING',lines:[{accountId:clearing,bucket:'AVAILABLE',direction:'DEBIT',amountV:'1'},{accountId:bWallet.id,bucket:'AVAILABLE',direction:'CREDIT',amountV:'1'}]});
  const spending=await Promise.allSettled([1,2].map(()=>store.transaction(tx=>port.postWithin(tx,store,a.id,correlation,{...spend,reference:randomUUID()}))));
  assert.equal(spending.filter(r=>r.status==='fulfilled').length,1);assert.equal(spending.filter(r=>r.status==='rejected').length,1);
  assert.equal((await read(b)).body.data.available_v,'0');

  const originalAudit=FoundationStore.prototype.appendAudit,rollbackRef=randomUUID(),versionBefore=(await owner.query('SELECT version FROM wallet.wallet_account WHERE id=$1',[wallet.id])).rows[0].version;
  FoundationStore.prototype.appendAudit=async function(tx,event){if(event.action==='LOCAL_SANDBOX_JOURNAL_POSTED')throw new Error('Injected audit failure');return originalAudit.call(this,tx,event);};
  try{await assert.rejects(post(a,{...move,reference:rollbackRef}),/Injected/);}finally{FoundationStore.prototype.appendAudit=originalAudit;}
  assert.equal((await owner.query('SELECT 1 FROM wallet.ledger_transaction WHERE business_reference=$1',[rollbackRef])).rowCount,0);
  assert.equal((await owner.query('SELECT version FROM wallet.wallet_account WHERE id=$1',[wallet.id])).rows[0].version,versionBefore);
  // Enough owned lines to prove exact cursor pagination without unrelated accounts.
  const pageLines=Array.from({length:50},(_,i)=>({accountId:wallet.id,bucket:'HELD',direction:i%2?'CREDIT':'DEBIT',amountV:'1'}));
  await post(a,{reference:randomUUID(),purpose:'SANDBOX_INTERNAL_MOVEMENT',lines:pageLines});
  const page=await history(a);assert.equal(page.status,200);assert.equal(page.body.data.entries.length,50);assert.ok(page.body.data.next_cursor);
  const next=await history(a,page.body.data.next_cursor);assert.equal(next.status,200);assert.equal(next.body.data.next_cursor,null);
  const seqs=[...page.body.data.entries,...next.body.data.entries].map(e=>e.seq);assert.equal(new Set(seqs).size,seqs.length);
  assert.equal(page.body.data.entries.some(e=>e.account_id||e.business_reference||e.actor_id),false);
  assert.ok((await history(b)).body.data.entries.every(e=>e.seq&&!seqs.includes(e.seq)));
  await owner.query("UPDATE identity.user_account SET status='RESTRICTED' WHERE id=$1",[a.id]);
  assert.equal((await read(a)).status,200);assert.equal((await initialize(a,key)).body.error.code,'ACTIVE_ACCOUNT_REQUIRED');
  await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[a.id]);
  const altered=terms[1];await owner.query(`INSERT INTO identity.rule_document(rule_type,version,effective_from,content_ref,content_hash,required) VALUES ($1,$2,clock_timestamp(),'test-only://new',$3,true)`,[altered.ruleType,altered.ruleVersion+'-new',altered.contentHash]);
  const text=(await owner.query('SELECT content FROM identity.rule_document_content WHERE rule_type=$1 AND rule_version=$2',[altered.ruleType,altered.ruleVersion])).rows[0].content;
  await owner.query('INSERT INTO identity.rule_document_content(rule_type,rule_version,content_hash,content) VALUES ($1,$2,$3,$4)',[altered.ruleType,altered.ruleVersion+'-new',altered.contentHash,text]);
  await assert.rejects(walletService.initialize(a.authorization,key,correlation),{code:'REQUIRED_RULE_NOT_ACCEPTED'},'Idempotent replay cannot bypass updated terms');
  await owner.query("UPDATE identity.user_account SET status='TEMPORARILY_SUSPENDED' WHERE id=$1",[a.id]);assert.equal((await read(a)).body.error.code,'ACCOUNT_SUSPENDED');
  await owner.query("UPDATE identity.user_account SET status='PERMANENTLY_BANNED' WHERE id=$1",[a.id]);assert.equal((await read(a)).body.error.code,'ACCOUNT_BANNED');
  assert.equal((await http.post('/api/v1/auth/logout').set('Authorization',b.authorization)).status,200);assert.equal((await history(b)).status,401);
  await exceptionLedgerCases({context,owner,store,actor:a.id});
});
