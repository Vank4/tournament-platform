import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {FoundationStore} from '../apps/api/src/infrastructure/persistence/foundation-store.ts';
import {SandboxLedgerPort} from '../apps/api/src/modules/wallet/infrastructure/sandbox-ledger-port.ts';
import {RegistrationRestrictionPort} from '../apps/api/src/modules/moderation/application/registration-restriction-port.ts';

/** Explicit owner fixtures on disposable *_test only. NOT a canonical no-show producer. */
export async function participationRestrictionCases({run,owner,app,auth,http,post,actor,ready,accept,create,join,withdraw,balances,wallets,game,maker,counts,life,waitDue}){
 const guard=app.get(RegistrationRestrictionPort),source=await ready({fee:'0',size:1}),clearing=randomUUID();
 await owner.query("INSERT INTO wallet.wallet_account(id,account_type) VALUES ($1,'SANDBOX_CLEARING')",[clearing]);
 const who=await actor({funds:false});who.wallet=(await wallets.initialize(who.authorization,randomUUID(),randomUUID())).body.id;
 const pay=(id,user=who,key=randomUUID(),body={})=>post(`users/me/penalty-obligations/${id}/payments`,body,user,key);
 const get=(path,user=who)=>http.get('/api/v1/users/me/'+path).set('Authorization',user.authorization);
 const status=(user=who,query={})=>get('participation-restrictions',user).query(query);
 const fund=async(amount,user=who)=>auth.withSessionActor(user.authorization,(tx,id,store)=>new SandboxLedgerPort().postWithin(tx,store,id,randomUUID(),{reference:'TEST_CCR019_'+randomUUID(),purpose:'SANDBOX_TEST_FUNDING',lines:[{accountId:clearing,bucket:'AVAILABLE',direction:'DEBIT',amountV:amount},{accountId:user.wallet,bucket:'AVAILABLE',direction:'CREDIT',amountV:amount}]}));
 const debt=async(user=who,amount='10',base='4',q=source,connection=owner)=>{const id=randomUUID();await connection.query(`INSERT INTO wallet.penalty_obligation(id,user_id,instance_id,terms_id,policy_version,source_kind,source_ref,principal_v,base_due_v,penalty_surplus_due_v,base_account_id,penalty_account_id)
 VALUES ($1,$2,$3,$4,'TEST_FIXTURE_ONLY','CONFIRMED_PLAYER_FAULT_NO_SHOW',$5,$6,$7,$8,$9,$10)`,[id,user.id,q.instance,q.terms.id,randomUUID(),amount,base,(BigInt(amount)-BigInt(base)).toString(),base==='0'?null:clearing,amount===base?null:clearing]);return id;};
 const context={game_id:game,instance_id:source.instance};
 const assertEligible=(user,ctx=context)=>auth.withSessionActor(user.authorization,(tx,id)=>guard.assertWithin(tx,id,ctx));
 const claim=async(user)=>{const c=randomUUID(),v=randomUUID();await owner.query("INSERT INTO moderation.moderation_case(id,case_number,subject_user_id,summary) VALUES ($1,$3,$2,'TEST scoped restriction')",[c,user.id,c]);await owner.query("INSERT INTO moderation.violation(id,case_id,subject_user_id,violation_type,severity,decision_actor_id) VALUES ($1,$2,$3,'RULE_INFRACTION','LOW',$4)",[v,c,user.id,maker.id]);return {caseId:c,violationId:v,subjectUserId:user.id};};
 const sanction=async(user,type='TOURNAMENT_SUSPENSION',scope=null,resource=null,state='ACTIVE')=>{const c=await claim(user),id=randomUUID();await owner.query(`INSERT INTO moderation.sanction(id,case_id,violation_id,subject_user_id,sanction_type,state,reason,appeal_deadline,issued_by_id,participation_scope,participation_game_id,participation_instance_id)
 VALUES ($1,$2,$3,$4,$5,$6,'TEST private reason',clock_timestamp()+interval '1 day',$7,$8,$9,$10)`,[id,c.caseId,c.violationId,user.id,type,state,maker.id,scope,scope==='GAME'?resource:null,scope==='TOURNAMENT'?resource:null]);return id;};
 const revoke=id=>owner.query("UPDATE moderation.sanction SET state='REVOKED' WHERE id=$1",[id]);
 let initial;
 await run('CCR019 personal obligations are private, strictly validated and insufficient AVAILABLE has no effects',async()=>{
  initial=await debt();const r=await get('penalty-obligations');assert.equal(r.status,200);assert.equal(r.headers['cache-control'],'no-store');assert.equal(r.body.data.items[0].remaining_v,'10');
  for(const k of ['user_id','base_account_id','source_ref','terms_id'])assert.equal(r.body.data.items[0][k],undefined);
  assert.equal((await get('penalty-obligations/'+initial,maker)).status,404);assert.equal((await get('penalty-obligations/'+randomUUID(),maker)).status,404);
  assert.equal((await http.get('/api/v1/users/me/penalty-obligations')).status,401);
  for(const path of ['penalty-obligations?user_id='+who.id,'penalty-obligations?cursor=bad','participation-restrictions?eligible=true'])assert.equal((await get(path)).status,400);
  for(const body of [{amount_v:'1'},{user_id:maker.id},{recipient:clearing}])assert.equal((await pay(initial,who,randomUUID(),body)).status,400);
  assert.equal((await pay(initial)).body.error.code,'INSUFFICIENT_V');assert.equal((await owner.query('SELECT 1 FROM wallet.penalty_obligation_payment WHERE obligation_id=$1',[initial])).rowCount,0);
  assert.equal((await status()).body.data.unpaid_obligation,true);assert.equal((await balances(who)).held_v,'0');
 });
 await run('CCR019 partial/full payment is base-first and retries never debit twice or overpay',async()=>{
  await fund('3');const key=randomUUID(),first=await pay(initial,who,key);assert.equal(first.status,200,JSON.stringify(first.body));assert.equal(first.body.data.obligation.remaining_v,'7');assert.equal(first.body.data.participation_restricted,true);
  assert.deepEqual((await pay(initial,who,key)).body.data,first.body.data);
  await fund('12');const results=await Promise.all([pay(initial),pay(initial),pay(initial)]);assert.ok(results.every(r=>r.status===200),JSON.stringify(results.map(r=>r.body)));
  assert.equal(results.filter(r=>r.body.data.payment!==null).length,1);assert.equal((await balances(who)).available_v,'5');
  const rows=(await owner.query('SELECT amount_v::text,base_v::text,penalty_surplus_v::text FROM wallet.penalty_obligation_payment WHERE obligation_id=$1 ORDER BY sequence',[initial])).rows;
  assert.deepEqual(rows,[{amount_v:'3',base_v:'3',penalty_surplus_v:'0'},{amount_v:'7',base_v:'1',penalty_surplus_v:'6'}]);
  assert.equal((await status()).body.data.restricted,false);
  assert.equal((await owner.query("SELECT 1 FROM infra.outbox_event WHERE aggregate_id=$1 AND event_type='RESTRICTION_CLEARED'",[initial])).rowCount,1);
  await assert.rejects(owner.query('UPDATE wallet.penalty_obligation SET principal_v=20 WHERE id=$1',[initial]),/immutable/);
  await assert.rejects(owner.query('DELETE FROM wallet.penalty_obligation_payment WHERE obligation_id=$1',[initial]),/immutable/);
 });
 await run('CCR019 runtime cannot manufacture an obligation and FK/scope null semantics fail closed',async()=>{
  const runtime=new pg.Client({connectionString:process.env.DATABASE_URL});await runtime.connect();try{await assert.rejects(debt(who,'1','1',source,runtime),{code:'42501'});}finally{await runtime.end();}
  const c=await claim(who);await assert.rejects(owner.query(`INSERT INTO moderation.sanction(id,case_id,violation_id,subject_user_id,sanction_type,state,reason,appeal_deadline,issued_by_id,participation_game_id) VALUES ($1,$2,$3,$4,'FEATURE_RESTRICTION','ACTIVE','TEST invalid',clock_timestamp(),$5,$6)`,[randomUUID(),c.caseId,c.violationId,who.id,maker.id,game]),{code:'23514'});
 });
 await run('CCR019 all debts must be paid, and paying debt never clears another active sanction',async()=>{
  const a=await debt(who,'1','1'),b=await debt(who,'1','0');assert.equal((await pay(a)).body.data.participation_restricted,true);
  assert.equal((await owner.query("SELECT 1 FROM infra.outbox_event WHERE aggregate_id=$1 AND event_type='RESTRICTION_CLEARED'",[a])).rowCount,0);
  const s=await sanction(who);try{const r=await pay(b);assert.equal(r.status,200);assert.equal(r.body.data.participation_restricted,true);assert.equal((await owner.query("SELECT 1 FROM infra.outbox_event WHERE aggregate_id=$1 AND event_type='RESTRICTION_CLEARED'",[b])).rowCount,0);}finally{await revoke(s);}
  assert.equal((await status()).body.data.restricted,false);
 });
 await run('CCR019 Audit/outbox failure rolls back payment, journal, clear event and receipt',async()=>{
  for(const method of ['appendAudit','appendOutbox']){const id=await debt(who,'1','1'),key=randomUUID(),before=await balances(who),original=FoundationStore.prototype[method];
   FoundationStore.prototype[method]=async function(tx,value){if(value.action==='PENALTY_OBLIGATION_PAYMENT'||value.eventType==='PENALTY_OBLIGATION_PAID')throw new Error('TEST CCR019 atomic failure');return original.call(this,tx,value);};
   try{assert.equal((await pay(id,who,key)).status,500);}finally{FoundationStore.prototype[method]=original;}
   assert.equal((await balances(who)).available_v,before.available_v);assert.equal((await owner.query('SELECT 1 FROM wallet.penalty_obligation_payment WHERE obligation_id=$1',[id])).rowCount,0);
   assert.equal((await owner.query('SELECT 1 FROM infra.idempotency_record WHERE actor_id=$1 AND key=$2',[who.id,key])).rowCount,0);assert.equal((await pay(id,who,key)).status,200);
  }
 });
 await run('CCR019 deferred database proof rejects a mismatched journal even if application attribution is forged',async()=>{
  await fund('2');const id=await debt(who,'1','1'),before=await balances(who);
  await assert.rejects(auth.withSessionActor(who.authorization,async(tx,user,store)=>{
   const journal=await new SandboxLedgerPort().postWithin(tx,store,user,randomUUID(),{reference:`PENALTY:${id}:1`,purpose:'SANDBOX_PENALTY_PAYMENT',lines:[{accountId:who.wallet,bucket:'AVAILABLE',direction:'DEBIT',amountV:'2'},{accountId:clearing,bucket:'AVAILABLE',direction:'CREDIT',amountV:'2'}]});
   await tx.query('INSERT INTO wallet.penalty_obligation_payment(id,obligation_id,user_id,sequence,amount_v,base_v,penalty_surplus_v,journal_id) VALUES ($1,$2,$3,1,1,1,0,$4)',[randomUUID(),id,user,journal.id]);
  }),/journal mismatch/);
  assert.equal((await balances(who)).available_v,before.available_v);assert.equal((await owner.query('SELECT 1 FROM wallet.penalty_obligation_payment WHERE obligation_id=$1',[id])).rowCount,0);assert.equal((await pay(id)).status,200);
 });
 await run('CCR019 new admission and receipt replay recheck debt; existing membership/withdrawal remain usable',async()=>{
  const q=await ready(),teammate=await actor();await accept(q,who);await fund('20');const key=randomUUID(),created=(await create(q,who,key)).body,id=await debt(who,'1','1');
  await assert.rejects(create(q,who,key),{code:'TOURNAMENT_RESTRICTED'});
  const other=await ready();await accept(other,who);const before=await counts(other);await assert.rejects(create(other,who),{code:'TOURNAMENT_RESTRICTED'});assert.deepEqual(await counts(other),before);
  await accept(q,teammate);assert.equal((await join(q,created.team_id,teammate)).body.team_status,'READY','Later debt does not retroactively invalidate captured membership');
  assert.equal((await withdraw(created.team_id,who)).body.hold.status,'RELEASED');assert.equal((await owner.query('SELECT status FROM identity.user_account WHERE id=$1',[who.id])).rows[0].status,'ACTIVE');
  await accept(other,maker);await accept(other,teammate);const leader=(await create(other,maker)).body,newDebt=await debt(teammate,'1','1'),beforeJoin=await counts(other);
  await assert.rejects(join(other,leader.team_id,teammate),{code:'TOURNAMENT_RESTRICTED'});assert.deepEqual(await counts(other),beforeJoin);
  assert.equal((await pay(newDebt,teammate)).status,200);assert.equal((await pay(id)).status,200);await withdraw(created.team_id,teammate);await withdraw(leader.team_id,maker);
 });
 await run('CCR019 scoped sanctions affect only matching game/instance; ambiguous legacy feature fails closed',async()=>{
  const otherGame=randomUUID();await owner.query("INSERT INTO game.game(id,code,name) VALUES ($1,$2,'TEST another game')",[otherGame,'X_'+otherGame.replaceAll('-','').toUpperCase()]);
  const q=await ready({fee:'0',size:1});await accept(q,who);
  for(const [type,scope,resource,expected] of [['FEATURE_RESTRICTION','NON_PARTICIPATION',null,'ALLOW'],['TOURNAMENT_SUSPENSION','GAME',otherGame,'ALLOW'],['TOURNAMENT_SUSPENSION','TOURNAMENT',source.instance,'ALLOW'],['TOURNAMENT_SUSPENSION','GAME',game,'TOURNAMENT_RESTRICTED'],['TOURNAMENT_SUSPENSION','TOURNAMENT',q.instance,'TOURNAMENT_RESTRICTED'],['FEATURE_RESTRICTION',null,null,'PARTICIPATION_RESTRICTION_SOURCE_REQUIRED']]){
   const s=await sanction(who,type,scope,resource);try{if(expected==='ALLOW'){const result=await create(q,who,randomUUID(),{name:'TEST scope '+randomUUID().slice(0,8)});await withdraw(result.body.team_id,who);}else await assert.rejects(create(q,who),{code:expected});}finally{await revoke(s);}
  }
  const s=await sanction(who,'TOURNAMENT_SUSPENSION','GAME',game);try{assert.equal((await status()).body.data.unknown_scope,true);assert.equal((await status(who,{game_id:game})).body.data.restricted,true);assert.equal((await status(who,{game_id:otherGame})).body.data.restricted,false);await assert.rejects(owner.query("UPDATE moderation.sanction SET participation_scope='PLATFORM',participation_game_id=NULL WHERE id=$1",[s]),/immutable/);}finally{await revoke(s);}
 });
 await run('CCR019 state and database-clock windows, not just sanction row existence, control eligibility',async()=>{
  const s=await sanction(who);for(const state of ['DRAFT','REVOKED','EXPIRED']){await owner.query('UPDATE moderation.sanction SET state=$2 WHERE id=$1',[s,state]);await assertEligible(who);}
  for(const state of ['ACTIVE','APPEALED','UPHELD','REDUCED']){await owner.query('UPDATE moderation.sanction SET state=$2 WHERE id=$1',[s,state]);await assert.rejects(assertEligible(who),{code:'TOURNAMENT_RESTRICTED'});}
  await owner.query("UPDATE moderation.sanction SET effective_from=clock_timestamp()+interval '1 hour' WHERE id=$1",[s]);await assertEligible(who);
  await owner.query("UPDATE moderation.sanction SET effective_from=clock_timestamp()-interval '2 hour',expires_at=clock_timestamp()-interval '1 hour' WHERE id=$1",[s]);await assertEligible(who);await revoke(s);
 });
 await run('CCR019 staff-scoped authoring requires MFA/capability, strict source linkage/key and preserves immutable scope',async()=>{
  const c=await claim(who),input={...c,sanctionType:'FEATURE_RESTRICTION',reason:'TEST PRIVATE DO NOT COPY INTO RECEIPT',participationScope:{kind:'GAME',gameId:game}};
  assert.equal((await post('admin/moderation/sanctions',input,who)).status,403);
  await owner.query("UPDATE identity.local_staff SET capabilities=array_append(capabilities,'MODERATION') WHERE user_id=$1",[maker.id]);
  assert.equal((await post('admin/moderation/sanctions',{...input,subjectUserId:maker.id},maker)).status,400);
  assert.equal((await post('admin/moderation/sanctions',{...input,participationScope:{kind:'GAME',gameId:randomUUID()}},maker)).status,404);
  assert.equal((await http.post('/api/v1/admin/moderation/sanctions').set('Authorization',maker.authorization).send(input)).status,400);
  const key=randomUUID(),r=await Promise.all([post('admin/moderation/sanctions',input,maker,key),post('admin/moderation/sanctions',input,maker,key)]);for(const v of r)assert.equal(v.status,201,JSON.stringify(v.body));assert.deepEqual(r[0].body.data,r[1].body.data);assert.equal(r[0].body.data.reason,undefined);
  await assert.rejects(assertEligible(who),{code:'TOURNAMENT_RESTRICTED'});await revoke(r[0].body.data.id);
 });
 // A bounded latch holds a real registration transaction while an owner-only liability insert waits.
 await run('CCR019 liability insert waits for registration Identity lock and cannot backdate its restriction',async()=>{
  const q=await ready(),teammate=await actor();await accept(q,who);await accept(q,teammate);await fund('20');
  const writer=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL});await writer.connect();const pid=(await writer.query('SELECT pg_backend_pid() id')).rows[0].id;
  let entered,release;const arrival=new Promise(r=>entered=r),latch=new Promise(r=>release=r),original=FoundationStore.prototype.appendAudit;
  FoundationStore.prototype.appendAudit=async function(tx,a){if(a.action==='TEAM_CREATED'&&a.actorId===who.id){entered();await latch;}return original.call(this,tx,a);};
  let registration,creating;try{
   registration=create(q,who);await Promise.race([arrival,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Registration latch timeout')),3000))]);
   creating=debt(who,'1','1',q,writer);let blocked=false;for(let i=0;i<100&&!blocked;i++){blocked=(await owner.query("SELECT wait_event_type='Lock' blocked FROM pg_stat_activity WHERE pid=$1",[pid])).rows[0]?.blocked===true;if(!blocked)await new Promise(r=>setTimeout(r,10));}assert.equal(blocked,true);release();
   const result=(await registration).body,id=await creating;
   assert.equal((await owner.query('SELECT o.created_at>s.captured_at AS later FROM wallet.penalty_obligation o,tournament.registration_identity_snapshot s WHERE o.id=$1 AND s.id=$2',[id,result.game_identity_snapshot_id])).rows[0].later,true);
   assert.equal((await join(q,result.team_id,teammate)).body.team_status,'READY');await assert.rejects(create(q,who),{code:'TOURNAMENT_RESTRICTED'});
   await withdraw(result.team_id,who);await withdraw(result.team_id,teammate);assert.equal((await pay(id)).status,200);
  }finally{release();FoundationStore.prototype.appendAudit=original;await Promise.allSettled([registration,creating].filter(Boolean));await writer.end();}
 });
 await run('CCR019 payment vs admission serializes: completed payment can admit without a stale pre-payment decision',async()=>{
  const q=await ready({fee:'0',size:1});await accept(q,who);const id=await debt(who,'1','1');
  let release,entered;const arrival=new Promise(r=>entered=r),latch=new Promise(r=>release=r),original=FoundationStore.prototype.appendAudit;
  FoundationStore.prototype.appendAudit=async function(tx,a){if(a.action==='PENALTY_OBLIGATION_PAYMENT'&&a.actorId===who.id){entered();await latch;}return original.call(this,tx,a);};
  let paying,registration;try{paying=pay(id).then(r=>{assert.equal(r.status,200);return r;});await Promise.race([arrival,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Payment latch timeout')),3000))]);registration=create(q,who);release();await paying;const created=(await registration).body;await withdraw(created.team_id,who);}finally{release();FoundationStore.prototype.appendAudit=original;await Promise.allSettled([paying,registration].filter(Boolean));}
 });
 await run('CCR019 debt committed before waiting admission denies every registration effect',async()=>{
  const q=await ready({fee:'0',size:1});await accept(q,who);const before=await counts(q);let id,attempt;
  await owner.query('BEGIN');try{
   id=await debt(who,'1','1');attempt=create(q,who).then(value=>({value}),error=>({error}));
   let waiting=false;for(let n=0;n<200&&!waiting;n++){await owner.query('SELECT pg_stat_clear_snapshot()');waiting=(await owner.query("SELECT 1 FROM pg_stat_activity WHERE usename='tournament_runtime' AND wait_event_type='Lock' AND query LIKE '%identity.user_account%' AND query LIKE '%FOR UPDATE%' LIMIT 1")).rowCount>0;if(!waiting)await new Promise(r=>setTimeout(r,10));}assert.equal(waiting,true);
   await owner.query('COMMIT');assert.equal((await attempt).error.code,'TOURNAMENT_RESTRICTED');assert.deepEqual(await counts(q),before);
  }finally{await owner.query('ROLLBACK');if(attempt)await attempt;}
  assert.equal((await pay(id)).status,200);
 });
 await run('CCR019 sanction activation committed before waiting admission is rechecked under the same Identity lock',async()=>{
  const q=await ready({fee:'0',size:1});await accept(q,who);const s=await sanction(who,'TOURNAMENT_SUSPENSION','GAME',game,'DRAFT'),before=await counts(q);let attempt;
  await owner.query('BEGIN');try{
   await owner.query("UPDATE moderation.sanction SET state='ACTIVE' WHERE id=$1",[s]);attempt=create(q,who).then(value=>({value}),error=>({error}));
   let waiting=false;for(let n=0;n<200&&!waiting;n++){await owner.query('SELECT pg_stat_clear_snapshot()');waiting=(await owner.query("SELECT 1 FROM pg_stat_activity WHERE usename='tournament_runtime' AND wait_event_type='Lock' AND query LIKE '%identity.user_account%' AND query LIKE '%FOR UPDATE%' LIMIT 1")).rowCount>0;if(!waiting)await new Promise(r=>setTimeout(r,10));}assert.equal(waiting,true);
   await owner.query('COMMIT');assert.equal((await attempt).error.code,'TOURNAMENT_RESTRICTED');assert.deepEqual(await counts(q),before);
  }finally{await owner.query('ROLLBACK');if(attempt)await attempt;await revoke(s);}
 });
 await run('CCR019 payment cannot consume HELD, partial payment still blocks new admission',async()=>{
  const user=await actor({funds:false});user.wallet=(await wallets.initialize(user.authorization,randomUUID(),randomUUID())).body.id;await fund('5',user);
  await auth.withSessionActor(user.authorization,(tx,id,store)=>new SandboxLedgerPort().postWithin(tx,store,id,randomUUID(),{reference:'TEST_CCR019_HOLD_'+randomUUID(),purpose:'SANDBOX_INTERNAL_MOVEMENT',lines:[{accountId:user.wallet,bucket:'AVAILABLE',direction:'DEBIT',amountV:'3'},{accountId:user.wallet,bucket:'HELD',direction:'CREDIT',amountV:'3'}]}));
  const id=await debt(user,'8','4'),result=await pay(id,user);assert.equal(result.status,200);assert.equal(result.body.data.payment.amount_v,'2');assert.equal(result.body.data.obligation.remaining_v,'6');assert.equal((await balances(user)).held_v,'3');
  const q=await ready({fee:'0',size:1});await accept(q,user);const before=await counts(q);await assert.rejects(create(q,user),{code:'TOURNAMENT_RESTRICTED'});assert.deepEqual(await counts(q),before);
 });
 await run('CCR019 final-lock preserves older committed membership with later debt but never ignores current sanctions',async()=>{
  const other=await actor(),q=await ready({fee:'0',size:1,deadlineSeconds:4});for(const user of [who,other]){await accept(q,user);await create(q,user);}
  const id=await debt(who,'1','1'),s=await sanction(who,'TOURNAMENT_SUSPENSION','GAME',game);assert.equal((await life(q,'approve')).status,200);await waitDue(q);
  try{assert.equal((await life(q,'final-lock')).body.error.code,'TOURNAMENT_RESTRICTED');}finally{await revoke(s);}
  const result=await life(q,'final-lock');assert.equal(result.status,200,JSON.stringify(result.body));assert.equal(result.body.data.status,'ROSTER_LOCKED');assert.equal((await status()).body.data.unpaid_obligation,true);
  assert.equal((await pay(id)).status,200);
 });
 await run('CCR019 participation debt does not become financial forfeiture or block owner read/payment when RESTRICTED',async()=>{
  const id=await debt(who,'1','1');await auth.withSessionActor(who.authorization,(tx,user)=>guard.assertFinancialReviewWithin(tx,user));
  await owner.query("UPDATE identity.user_account SET status='RESTRICTED' WHERE id=$1",[who.id]);try{assert.equal((await get('penalty-obligations/'+id)).status,200);assert.equal((await pay(id)).status,200);}finally{await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[who.id]);}
 });
 return {who,debt,pay};
}
