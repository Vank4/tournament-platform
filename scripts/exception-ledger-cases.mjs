import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {exceptionJournals,reconcileExceptionExecution} from '../apps/api/src/modules/wallet/domain/exception-journals.ts';
import {SandboxLedgerPort} from '../apps/api/src/modules/wallet/infrastructure/sandbox-ledger-port.ts';
import {penaltyPayment} from '../apps/api/src/modules/wallet/domain/penalty-payment.ts';
import {ExceptionPgLedger} from '../apps/api/src/modules/wallet/infrastructure/exception-pg-ledger.ts';

// PostgreSQL ledger-mechanics harness ONLY: no fake notification, PF, outcome, finality,
// obligation or canonical payout source is inserted. Test-owner provisions isolated accounts.
export async function exceptionLedgerCases({context,owner,store,actor}){
 const instance=randomUUID(),user1=randomUUID(),user2=randomUUID(),accounts={revenue:randomUUID(),prize:randomUUID(),operator:randomUUID(),platform:randomUUID(),losing_base:randomUUID(),losing_surplus:randomUUID(),users:{[user1]:randomUUID(),[user2]:randomUUID()}},mint=randomUUID();
 for(const user of [user1,user2])await owner.query("INSERT INTO identity.user_account(id,canonical_email,status) VALUES($1,$2,'ACTIVE')",[user,`mechanics-${user}@example.test`]);
 for(const [user,id] of Object.entries(accounts.users))await owner.query("INSERT INTO wallet.wallet_account(id,user_id,account_type) VALUES($1,$2,'USER')",[id,user]);
 for(const id of [mint,accounts.revenue,accounts.prize,accounts.operator,accounts.platform,accounts.losing_base,accounts.losing_surplus])await owner.query("INSERT INTO wallet.wallet_account(id,account_type) VALUES($1,'SANDBOX_CLEARING')",[id]);
 const port=new SandboxLedgerPort(),correlation=randomUUID();
 const post=(tx,j)=>port.postWithin(tx,store,actor,correlation,j);
 await store.transaction(async tx=>{
  await post(tx,{reference:'TEST_EX_FUND:'+instance,purpose:'SANDBOX_TEST_FUNDING',lines:[{accountId:mint,bucket:'AVAILABLE',direction:'DEBIT',amountV:'40'},{accountId:accounts.users[user1],bucket:'AVAILABLE',direction:'CREDIT',amountV:'20'},{accountId:accounts.losing_base,bucket:'AVAILABLE',direction:'CREDIT',amountV:'20'}]});
  await post(tx,{reference:'TEST_EX_HOLD:'+instance,purpose:'SANDBOX_INTERNAL_MOVEMENT',lines:[{accountId:accounts.users[user1],bucket:'AVAILABLE',direction:'DEBIT',amountV:'20'},{accountId:accounts.users[user1],bucket:'HELD',direction:'CREDIT',amountV:'20'}]});
 });
 const plan={captures:[{hold_id:randomUUID(),user_id:user1,team_id:randomUUID(),amount_v:'20'}],awards:[{kind:'PRIZE',source_id:randomUUID(),user_id:user1,amount_v:'16',placement:1},{kind:'OPERATOR',source_id:randomUUID(),user_id:user2,amount_v:'7',placement:null}],losing_base_transfer_v:'20',gross_v:'40',prize_v:'16',operator_v:'7',platform_v:'17',retained_penalty_surplus_v:'0'};
 const manifest=exceptionJournals(instance,plan,accounts),requestHash=createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),scope={actorId:actor,command:'TEST_EX_BATCH:'+instance,key:instance,requestHash};
 async function balances(tx){const rows=(await tx.query("SELECT account_id,COALESCE(sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END),0)::text amount FROM wallet.ledger_entry WHERE account_id=ANY($1::uuid[]) AND bucket='AVAILABLE' GROUP BY account_id",[[accounts.revenue,accounts.prize,accounts.operator,accounts.platform,accounts.losing_base,accounts.losing_surplus]])).rows;return Object.fromEntries([accounts.revenue,accounts.prize,accounts.operator,accounts.platform,accounts.losing_base,accounts.losing_surplus].map(id=>[id,rows.find(r=>r.account_id===id)?.amount??'0']));}
 async function batch(tx,fail=false){
  for(const j of manifest)await post(tx,j);
  const actual=[];for(const j of manifest)actual.push(await new ExceptionPgLedger().journal(tx,j.reference));
  const proof=reconcileExceptionExecution(manifest,actual,accounts,plan,await balances(tx));
  await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'TEST_EX_BATCH',resourceType:'TEST',resourceId:instance,correlationId:correlation,metadata:{}});
  await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'TEST_EX_BATCH',eventVersion:1,aggregateType:'TEST',aggregateId:instance,aggregateVersion:'1',correlationId:correlation,occurredAt:new Date().toISOString(),payload:{instance_id:instance}});
  if(fail)throw new Error('TEST final audit/outbox failure');return {status:200,body:{instance_id:instance,journal_count:proof.journal_ids.length}};
 }
 await context.test('CCR027 ledger mechanics: rollback entire capture/allocation/payment batch with audit/outbox/key',async()=>{
  const before=(await owner.query('SELECT version FROM wallet.wallet_account WHERE id=$1',[accounts.users[user1]])).rows[0].version;
  await assert.rejects(store.executeOnce(scope,tx=>batch(tx,true)),/TEST final/);
  assert.equal((await owner.query('SELECT 1 FROM wallet.ledger_transaction WHERE business_reference=ANY($1::text[])',[manifest.map(j=>j.reference)])).rowCount,0);
  assert.equal((await owner.query("SELECT 1 FROM infra.outbox_event WHERE aggregate_id=$1",[instance])).rowCount,0);
  assert.equal((await owner.query("SELECT 1 FROM audit.audit_log WHERE resource_id=$1",[instance])).rowCount,0);
  assert.equal((await owner.query('SELECT 1 FROM infra.idempotency_record WHERE key=$1',[instance])).rowCount,0);
  assert.equal((await owner.query('SELECT version FROM wallet.wallet_account WHERE id=$1',[accounts.users[user1]])).rows[0].version,before);
 });
 await context.test('CCR027 ledger mechanics: concurrent batch retries commit one manifest and exact reserved balances',async()=>{
  const replies=await Promise.all(Array.from({length:3},()=>store.executeOnce(scope,tx=>batch(tx))));for(const r of replies)assert.deepEqual(r,replies[0]);
  assert.equal((await owner.query('SELECT 1 FROM wallet.ledger_transaction WHERE business_reference=ANY($1::text[])',[manifest.map(j=>j.reference)])).rowCount,manifest.length);
  assert.equal((await owner.query("SELECT 1 FROM infra.outbox_event WHERE aggregate_id=$1",[instance])).rowCount,1);
  const expected={[accounts.revenue]:'0',[accounts.prize]:'0',[accounts.operator]:'0',[accounts.platform]:'17',[accounts.losing_base]:'0',[accounts.losing_surplus]:'0'};assert.deepEqual(await balances(owner),expected);
  await assert.rejects(store.executeOnce({...scope,requestHash:'f'.repeat(64)},tx=>batch(tx)),{code:'IDEMPOTENCY_KEY_REUSED'});
  await assert.rejects(store.transaction(tx=>post(tx,{...manifest[0],lines:manifest[0].lines.map(l=>({...l,amountV:'1'}))})),{code:'SANDBOX_JOURNAL_CONFLICT'});
 });
 await context.test('CCR027 ledger mechanics: partial AVAILABLE transfer is base-first; overdebit cannot commit',async()=>{
  // Independent balance/payment primitives, not a canonical obligation payment API fixture.
  const payment=penaltyPayment('7','10','6');assert.deepEqual(payment,{amount_v:'7',base_v:'6',penalty_surplus_v:'1',remaining_v:'3'});
  await store.transaction(tx=>post(tx,{reference:'TEST_EX_PARTIAL:'+instance,purpose:'SANDBOX_INTERNAL_MOVEMENT',lines:[{accountId:accounts.users[user2],bucket:'AVAILABLE',direction:'DEBIT',amountV:'7'},{accountId:accounts.losing_base,bucket:'AVAILABLE',direction:'CREDIT',amountV:'6'},{accountId:accounts.losing_surplus,bucket:'AVAILABLE',direction:'CREDIT',amountV:'1'}]}));
  const ref='TEST_EX_OVER:'+instance;await assert.rejects(store.transaction(tx=>post(tx,{reference:ref,purpose:'SANDBOX_INTERNAL_MOVEMENT',lines:[{accountId:accounts.users[user2],bucket:'AVAILABLE',direction:'DEBIT',amountV:'1'},{accountId:accounts.losing_base,bucket:'AVAILABLE',direction:'CREDIT',amountV:'1'}]})),/negative/);
  assert.equal((await owner.query('SELECT 1 FROM wallet.ledger_transaction WHERE business_reference=$1',[ref])).rowCount,0);
 });
}
