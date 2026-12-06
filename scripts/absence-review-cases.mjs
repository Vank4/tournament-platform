import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {FoundationStore} from '../apps/api/src/infrastructure/persistence/foundation-store.ts';
import {AbsenceReviewService} from '../apps/api/src/modules/tournament/infrastructure/absence-review-service.ts';
import {LocalAuthService} from '../apps/api/src/modules/identity/infrastructure/local-auth-service.ts';
import {SandboxExceptionService} from '../apps/api/src/modules/wallet/infrastructure/sandbox-exception-service.ts';
import {WalkoverNoticePort} from '../apps/api/src/modules/notification/application/walkover-notice-port.ts';
import {ExceptionReviewPort} from '../apps/api/src/modules/moderation/application/exception-review-port.ts';
import {exceptionCaseCases} from './exception-case-cases.mjs';

export async function absenceReviewCases({run,owner,app,http,post,actor,ready,accept,create,join,life,waitDue,maker,reviewer}){
 const people=[];for(let n=0;n<4;n++)people.push(await actor({funds:false}));const [a,b,c,d]=people,operator=await actor({staff:true,funds:false});
 const q=await ready({fee:'0',size:2,finance:true,deadlineSeconds:2,startSeconds:8,attendance:s=>({policy_version:'TEST-review-attendance',opens_at:s.final_lock_at.toISOString(),closes_at:s.starts_at.toISOString(),grace_seconds:10,required_contact_attempts:3,contact_interval_seconds:1}),noShowReview:{policy_version:'TEST-review-v1',critical_channels:['IN_APP','PUSH'],review_mode:'ASSIGNED_OPERATOR_INDEPENDENT_STAFF'},noShowOutcome:{policy_version:'TEST-two-entry',scope:'TWO_ENTRY_FINAL',required_players:'FULL_ROSTER'},exceptionSettlement:{policy_version:'TEST-future-prizes',eligibility:'PRESENT_ONLY_EXCLUDE_RESPONSIBLE',split:'EQUAL_USER_ID_ASC'},walkoverFinality:{policy_version:'TEST-future-24h',appeal_window_seconds:86400,starts_at:'DECISION_NOTIFICATION_DELIVERED'}});
 for(const who of people)await accept(q,who);await join(q,(await create(q,a)).body.team_id,b);await join(q,(await create(q,c)).body.team_id,d);assert.equal((await life(q,'approve')).status,200);await waitDue(q);assert.equal((await life(q,'final-lock')).status,200);
 const assignment=randomUUID();await owner.query("INSERT INTO operation.operator_profile(user_id,status) VALUES ($1,'ACTIVE')",[operator.id]);await owner.query("INSERT INTO operation.operator_assignment(id,tournament_instance_id,operator_user_id,state) VALUES ($1,$2,$3,'ACTIVE')",[assignment,q.instance,operator.id]);
 const service=app.get(AbsenceReviewService),roster={};for(const who of people)roster[who.id]=(await http.get(`/api/v1/tournaments/instances/${q.instance}/attendance`).set('Authorization',who.authorization)).body.data.roster_member_id;
 assert.equal((await post(`tournaments/instances/${q.instance}/attendance/check-in`,{},a)).status,200);
 const get=(path,who)=>http.get('/api/v1/'+path).set('Authorization',who.authorization),inbox=who=>get('users/me/critical-notifications',who);
 const evidence=(who,subject=b)=>get(`operator/tournaments/instances/${q.instance}/absence-evidence/${roster[subject.id]}`,who);
 const propose=(who,subject,classification,rationale='TEST private rationale',key=randomUUID())=>post(`operator/tournaments/instances/${q.instance}/absence-reviews`,{roster_member_id:roster[subject.id],classification,rationale},who,key);
 const confirm=(who,r,hash=r.evidence_hash,key=randomUUID())=>post(`admin/tournaments/instances/${q.instance}/absence-reviews/${r.id}/confirm`,{evidence_hash:hash},who,key);
 const read=(who,r)=>get(`admin/tournaments/instances/${q.instance}/absence-reviews/${r.id}`,who);
 const total=async table=>(await owner.query(`SELECT count(*)::int n FROM ${table} WHERE instance_id=$1`,[q.instance])).rows[0].n;
 const until=async time=>new Promise(r=>setTimeout(r,Math.max(0,time-Date.now()+80)));
 await run('CCR023 no proxy delivery endpoint or early absence review; evidence requires current assignment',async()=>{
  assert.equal((await propose(operator,b,'PLAYER_FAULT')).body.error.code,'NO_SHOW_GUARD_NOT_MET');assert.equal((await propose(a,b,'PLAYER_FAULT')).status,403);assert.equal((await evidence(a)).status,403);
  assert.equal((await inbox(b).query({user_id:c.id})).status,400);assert.equal((await http.post('/api/v1/users/me/critical-notifications').set('Authorization',b.authorization).send({status:'DELIVERED'})).status,404);assert.deepEqual((await inbox(b)).body.data.items,[]);
 });
 await run('CCR023 critical intents/inbox/attempts rollback together; concurrent due evaluation records true IN_APP and FAILED PUSH once',async()=>{
  await until(Date.parse(q.terms.document.attendance.closes_at));const original=FoundationStore.prototype.appendOutbox;FoundationStore.prototype.appendOutbox=async function(tx,e){if(e.eventType==='CRITICAL_NOTIFICATION_DELIVERY_RECORDED')throw new Error('TEST critical outbox rollback');return original.call(this,tx,e);};
  try{await assert.rejects(service.evaluateDue(q.instance,randomUUID()),/TEST critical outbox rollback/);}finally{FoundationStore.prototype.appendOutbox=original;}
  assert.equal(await total('notification.critical_intent'),0);
  const results=await Promise.all([service.evaluateDue(q.instance,randomUUID()),service.evaluateDue(q.instance,randomUUID())]);assert.equal(results.reduce((n,r)=>n+r.requested,0),6);assert.equal(results.reduce((n,r)=>n+r.delivered,0),3);assert.equal(results.reduce((n,r)=>n+r.failed,0),3);
  const board=await evidence(operator);assert.equal(board.status,200,JSON.stringify(board.body));assert.equal(board.body.data.evidence.deliveries.find(d=>d.channel==='IN_APP').status,'DELIVERED');assert.equal(board.body.data.evidence.deliveries.find(d=>d.channel==='PUSH').failure_code,'PUSH_NOT_CONFIGURED');
  assert.equal((await inbox(a)).body.data.items.length,0);const mine=(await inbox(b)).body.data.items;assert.equal(mine.length,1);assert.equal(mine[0].roster_member_id,roster[b.id]);assert.equal(JSON.stringify((await inbox(c)).body).includes(mine[0].id),false);
  const batch=await service.runDueBatch(randomUUID());assert.ok(batch.items.some(r=>r.instance_id===q.instance&&r.status==='PROCESSED'));assert.equal(await total('notification.critical_intent'),6);
  const push=board.body.data.evidence.deliveries.find(d=>d.channel==='PUSH').intent_id;
  await assert.rejects(owner.query("INSERT INTO notification.critical_delivery_attempt(id,intent_id,sequence,status) VALUES ($1,$2,2,'DELIVERED')",[randomUUID(),push]),/Unverified delivery/);
  for(let n=0;n<3;n++){const r=await post(`operator/tournaments/instances/${q.instance}/attendance/contacts`,{roster_member_id:roster[b.id],expected_attempts:n,channel:'PHONE',outcome:'NO_RESPONSE',evidence_note:'TEST private contact '+n},operator);assert.equal(r.status,200,JSON.stringify(r.body));if(n<2)await until(Date.parse(r.body.data.occurred_at)+1000);}
 });
 let fault,excused,unresolved;
 await run('CCR023 review proposal Audit failure rolls back; snapshot/rationale remain private with safe receipts and event references',async()=>{
  await until(Date.parse(q.terms.document.attendance.closes_at)+10000);const original=FoundationStore.prototype.appendAudit,key=randomUUID(),note='TEST VERY PRIVATE rationale '+randomUUID();
  FoundationStore.prototype.appendAudit=async function(tx,a){if(a.action==='ABSENCE_REVIEW_PROPOSED')throw new Error('TEST proposal rollback');return original.call(this,tx,a);};
  try{assert.equal((await propose(operator,b,'PLAYER_FAULT',note,key)).status,500);}finally{FoundationStore.prototype.appendAudit=original;}
  assert.equal(await total('tournament.absence_review'),0);const r=await propose(operator,b,'PLAYER_FAULT',note,key);assert.equal(r.status,200,JSON.stringify(r.body));fault=r.body.data;assert.deepEqual((await propose(operator,b,'PLAYER_FAULT',note,key)).body.data,fault);assert.equal(fault.rationale,undefined);assert.equal(fault.financial_effects_authorized,false);assert.equal(fault.result_effects_authorized,false);
  const privateRead=await read(reviewer,fault);assert.equal(privateRead.status,200,JSON.stringify(privateRead.body));assert.equal(privateRead.body.data.rationale,note);assert.equal(privateRead.body.data.evidence.contacts.length,3);assert.equal((await read(operator,fault)).status,403);assert.equal((await read(a,fault)).status,403);
  const generic=(await owner.query("SELECT response_body data FROM infra.idempotency_record WHERE command LIKE 'ABSENCE_%' UNION ALL SELECT metadata FROM audit.audit_log WHERE action LIKE 'ABSENCE_%' UNION ALL SELECT payload FROM infra.outbox_event WHERE event_type LIKE 'ABSENCE_%'")).rows;assert.equal(JSON.stringify(generic).includes(note),false);assert.equal(JSON.stringify(generic).includes('TEST private contact'),false);
 });
 await run('CCR023 three contacts + expired grace never suffice for PLAYER_FAULT when PUSH delivery missing',async()=>{
  assert.equal((await confirm(operator,fault)).status,403);assert.equal((await confirm(reviewer,fault,'0'.repeat(64))).body.error.code,'NO_SHOW_REVIEW_CONFLICT');
  assert.equal((await confirm(reviewer,fault)).body.error.code,'NO_SHOW_GUARD_NOT_MET');assert.equal((await owner.query('SELECT 1 FROM tournament.absence_confirmation WHERE review_id=$1',[fault.id])).rowCount,0);
  assert.equal((await owner.query('SELECT 1 FROM wallet.penalty_obligation WHERE instance_id=$1',[q.instance])).rowCount,0);assert.equal((await owner.query("SELECT 1 FROM tournament.competition_entry WHERE tournament_instance_id=$1 AND status='DISQUALIFIED'",[q.instance])).rowCount,0);
  assert.equal((await owner.query('SELECT 1 FROM wallet.ledger_transaction WHERE business_reference LIKE $1',['%'+q.instance+'%'])).rowCount,0);
 });
 await run('CCR023 independent EXCUSED confirmation is immutable/retry-safe, rolls back on outbox error and creates no money',async()=>{
  const p=await propose(operator,c,'EXCUSED');assert.equal(p.status,200);excused=p.body.data;const original=FoundationStore.prototype.appendOutbox,key=randomUUID();FoundationStore.prototype.appendOutbox=async function(tx,e){if(e.eventType==='ABSENCE_REVIEW_CONFIRMED')throw new Error('TEST confirmation rollback');return original.call(this,tx,e);};
  try{assert.equal((await confirm(reviewer,excused,excused.evidence_hash,key)).status,500);}finally{FoundationStore.prototype.appendOutbox=original;}
  assert.equal((await owner.query('SELECT 1 FROM tournament.absence_confirmation WHERE review_id=$1',[excused.id])).rowCount,0);
  const r=await Promise.all([confirm(reviewer,excused,excused.evidence_hash,key),confirm(maker,excused)]);assert.deepEqual(r.map(r=>r.status),[200,200]);assert.deepEqual(r[0].body.data,r[1].body.data);assert.equal(r[0].body.data.confirmed,true);
  assert.equal((await read(reviewer,excused)).body.data.confirmed,true);assert.equal((await read(reviewer,fault)).body.data.confirmed,false);
  await assert.rejects(owner.query("UPDATE tournament.absence_review SET classification='PLAYER_FAULT' WHERE id=$1",[excused.id]),/immutable/);await assert.rejects(owner.query('DELETE FROM tournament.absence_confirmation WHERE review_id=$1',[excused.id]),/immutable/);
  assert.equal((await owner.query('SELECT 1 FROM wallet.penalty_obligation WHERE instance_id=$1',[q.instance])).rowCount,0);
 });
 await run('CCR023 UNRESOLVED cannot be confirmed; superseded proposal conflicts; no caller amount or delivered override',async()=>{
  const first=(await propose(operator,d,'SYSTEM_FAULT')).body.data;unresolved=(await propose(operator,d,'UNRESOLVED')).body.data;
  assert.equal((await confirm(reviewer,first)).body.error.code,'NO_SHOW_REVIEW_CONFLICT');assert.equal((await confirm(reviewer,unresolved)).body.error.code,'NO_SHOW_GUARD_NOT_MET');
  const newer=(await propose(operator,d,'GAME_PROVIDER_FAULT')).body.data;assert.equal((await confirm(reviewer,newer)).status,200);
  for(const extra of [{amount_v:'50'},{push_delivered:true},{actor_id:reviewer.id}])assert.equal((await post(`operator/tournaments/instances/${q.instance}/absence-reviews`,{roster_member_id:roster[b.id],classification:'PLAYER_FAULT',rationale:'TEST strict',...extra},operator)).status,400);
  assert.equal((await propose(operator,a,'PLAYER_FAULT')).body.error.code,'NO_SHOW_GUARD_NOT_MET');
 });
 await exceptionCaseCases({run,owner,app,actor,subject:c,outsider:b,review:excused,instance:q.instance,http,post});
 await run('CCR023 current assignment/MFA remain required before receipt replay and private evidence access',async()=>{
  await owner.query("UPDATE operation.operator_assignment SET state='REMOVED' WHERE id=$1",[assignment]);assert.equal((await evidence(operator)).status,403);assert.equal((await confirm(reviewer,excused)).status,403);await owner.query("UPDATE operation.operator_assignment SET state='ACTIVE' WHERE id=$1",[assignment]);
  const session=(await owner.query("SELECT session_id FROM identity.local_staff_session WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)",[reviewer.id])).rows[0];
  await owner.query("UPDATE identity.local_staff_session SET verified_until=clock_timestamp()-interval '1 second' WHERE session_id=$1",[session.session_id]);assert.equal((await read(reviewer,fault)).status,403);
  const listed=await get(`operator/tournaments/instances/${q.instance}/absence-reviews`,operator);assert.equal(listed.status,200);assert.equal(JSON.stringify(listed.body).includes('TEST VERY PRIVATE'),false);
 });
 await run('CCR024 runtime outcome remains blocked without verified Player fault; no winner/amount/clock injection or SQL shortcut',async()=>{
  const path=`operator/tournaments/instances/${q.instance}/no-show-outcome`;
  assert.equal((await get(path,a)).status,403);assert.equal((await get(path,operator)).body.error.code,'NO_SHOW_OUTCOME_NOT_READY');
  for(const value of [{winner_entry_id:randomUUID()},{amount_v:'50'},{confirmed:true},{occurred_at:new Date().toISOString()}])assert.equal((await post(path,value,operator)).status,400);
  const key=randomUUID();for(let n=0;n<2;n++)assert.equal((await post(path,{},operator,key)).body.error.code,'NO_SHOW_GUARD_NOT_MET');assert.equal(await total('tournament.no_show_outcome'),0);
  const entries=(await owner.query('SELECT id FROM tournament.competition_entry WHERE tournament_instance_id=$1 ORDER BY id',[q.instance])).rows;
  await assert.rejects(owner.query('INSERT INTO tournament.no_show_outcome(id,instance_id,terms_id,winner_entry_id,loser_entry_id,source,source_hash,receipt,operator_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',[randomUUID(),q.instance,q.terms.id,entries[0].id,entries[1].id,{},'a'.repeat(64),{},operator.id]),/required|missing/);
  assert.equal((await owner.query('SELECT 1 FROM wallet.penalty_obligation WHERE instance_id=$1',[q.instance])).rowCount,0);assert.equal((await owner.query('SELECT 1 FROM tournament.match WHERE tournament_instance_id=$1',[q.instance])).rowCount,0);
 });
 await run('CCR025 Wallet cannot settle/read/reconcile from missing sealed outcome; no arbitrary debt or clearing-account capability',async()=>{
  const path=`admin/wallet/sandbox/tournaments/${q.instance}/no-show`;
  assert.equal((await get(path,a)).status,403);assert.equal((await get(path,maker)).body.error.code,'NO_SHOW_OUTCOME_NOT_READY');
  for(const action of ['settle','reconcile']){const r=await post(path+'/'+action,{},maker);assert.equal(r.body.error.code,'NO_SHOW_OUTCOME_NOT_READY');for(const extra of [{amount_v:'50'},{user_id:b.id},{outcome_id:randomUUID()}])assert.equal((await post(path+'/'+action,extra,maker)).status,400);}
  const auth=app.get(LocalAuthService);await assert.rejects(auth.withSystemTransaction(tx=>tx.query('SELECT wallet.provision_no_show_revenue($1)',[randomUUID()])),/Creation transaction required/);await assert.rejects(auth.withSystemTransaction(tx=>tx.query('SELECT wallet.issue_no_show_obligation($1,$2)',[randomUUID(),roster[b.id]])),/Creation transaction required/);
  const rights=await auth.withSystemTransaction(tx=>tx.query("SELECT has_table_privilege(current_user,'wallet.penalty_obligation','INSERT') AS arbitrary_debt,has_table_privilege(current_user,'wallet.no_show_revenue_account','INSERT') AS account_mapping"));assert.equal(rights.rows[0].arbitrary_debt,false);assert.equal(rights.rows[0].account_mapping,false);
  await assert.rejects(owner.query('INSERT INTO wallet.no_show_settlement(id,instance_id,outcome_id,source,source_hash) VALUES ($1,$2,$3,$4,$5)',[randomUUID(),q.instance,randomUUID(),{},'a'.repeat(64)]),/Sealed paid no-show source required/);
  assert.equal(await total('wallet.no_show_settlement'),0);assert.equal((await owner.query('SELECT 1 FROM wallet.penalty_obligation WHERE instance_id=$1',[q.instance])).rowCount,0);
 });
 await run('CCR026 future prize policy is snapshotted; no plan/source bypass or caller stats mutation',async()=>{
  assert.deepEqual(q.terms.document.walkover_finality,{policy_version:'TEST-future-24h',appeal_window_seconds:86400,starts_at:'DECISION_NOTIFICATION_DELIVERED'});
  assert.equal(q.terms.document.exception_settlement.eligibility,'PRESENT_ONLY_EXCLUDE_RESPONSIBLE');const path=`admin/wallet/sandbox/tournaments/${q.instance}/walkover-distribution`;
  assert.equal((await get(path,a)).status,403);assert.equal((await post(path,{},maker)).body.error.code,'NO_SHOW_OUTCOME_NOT_READY');assert.equal((await post(path,{amount_v:'1'},maker)).status,400);assert.equal((await owner.query('SELECT 1 FROM wallet.walkover_prize_plan WHERE instance_id=$1',[q.instance])).rowCount,0);
  const stats=await actor({staff:true,funds:false});await owner.query("UPDATE identity.local_staff SET capabilities=array_append(capabilities,'SEASON_MANAGEMENT') WHERE user_id=$1",[stats.id]);
  const before=(await owner.query('SELECT count(*)::int n FROM engagement.competitive_stat_transaction')).rows[0].n;
  for(const name of ['match-outcome','tournament-outcome']){assert.equal((await post('admin/seasons/'+name,{winnerSubjectId:a.id,championSubjectId:a.id},a)).status,403);const r=await post('admin/seasons/'+name,{seasonId:randomUUID(),gameId:randomUUID(),matchId:randomUUID(),tournamentInstanceId:q.instance,winnerSubjectId:a.id,championSubjectId:a.id},stats);assert.equal(r.body.error.code,'CANONICAL_SOURCE_REQUIRED');}
  assert.equal((await owner.query('SELECT count(*)::int n FROM engagement.competitive_stat_transaction')).rows[0].n,before);
  await assert.rejects(owner.query('INSERT INTO wallet.walkover_prize_plan(id,instance_id,outcome_id,no_show_settlement_id,source_hash,policy_version,awards,plan_hash,receipt) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',[randomUUID(),q.instance,randomUUID(),randomUUID(),'a'.repeat(64),'TEST-future-prizes','[]','b'.repeat(64),{}]),/Original future-terms prize policy required/);
 });
 await run('CCR023 terminal cancellation suppresses all later due work/proposals without creating outcomes or liabilities',async()=>{
  const before=await total('tournament.absence_review');assert.equal((await life(q,'cancel',{reason:'TEST stop review'})).status,200);assert.deepEqual(await service.evaluateDue(q.instance,randomUUID()),{requested:0,delivered:0,failed:0});assert.equal((await propose(operator,b,'PLAYER_FAULT')).status,403);assert.equal(await total('tournament.absence_review'),before);
  assert.equal((await owner.query('SELECT 1 FROM wallet.penalty_obligation WHERE instance_id=$1',[q.instance])).rowCount,0);
 });
 await run('CCR028 concrete internal adapters are wired; missing true source cannot create execution/finality/correction',async()=>{
  const service=app.get(SandboxExceptionService),auth=app.get(LocalAuthService);
  await assert.rejects(service.settle(a.authorization,q.instance,randomUUID(),randomUUID()),{status:403});
  await assert.rejects(service.settle(maker.authorization,q.instance,randomUUID(),randomUUID()),{code:'NO_SHOW_OUTCOME_NOT_READY'});
  await assert.rejects(auth.withSystemTransaction(tx=>app.get(WalkoverNoticePort).deliveredWithin(tx,randomUUID(),[],new Date())),{code:'EXCEPTION_NOTICE_REQUIRED'});
  await assert.rejects(auth.withSystemTransaction(tx=>app.get(ExceptionReviewPort).waiverWithin(tx,randomUUID(),a.id)),{code:'EXCEPTION_APPEAL_REQUIRED'});
  const rights=await auth.withSystemTransaction(tx=>tx.query("SELECT has_table_privilege(current_user,'notification.walkover_notice_proof','INSERT') notice,has_table_privilege(current_user,'moderation.walkover_clearance','INSERT') clearance,has_table_privilege(current_user,'moderation.obligation_waiver_evidence','INSERT') waiver,has_table_privilege(current_user,'wallet.exception_fund_account','INSERT') accounts"));
  assert.deepEqual(rights.rows[0],{notice:false,clearance:false,waiver:false,accounts:false});
  await assert.rejects(auth.withSystemTransaction(tx=>tx.query('SELECT wallet.provision_exception_accounts($1)',[q.instance])),/Verified exception creation transaction required/);
  await assert.rejects(auth.withSystemTransaction(tx=>tx.query('INSERT INTO tournament.walkover_finality(id,instance_id,outcome_id,notice_id,clearance_id,source_hash,finality_hash,revision) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[randomUUID(),q.instance,randomUUID(),randomUUID(),randomUUID(),'a'.repeat(64),'b'.repeat(64),'1'])),{code:'P0028'});
  await assert.rejects(auth.withSystemTransaction(tx=>tx.query('INSERT INTO wallet.exception_execution(instance_id,finality_id,plan_id) VALUES($1,$2,$3)',[q.instance,randomUUID(),randomUUID()])),{code:'P0028'});
  await assert.rejects(auth.withSystemTransaction(tx=>tx.query('INSERT INTO wallet.obligation_compensation(obligation_id,decision_id,user_id,plan_hash,write_off_v,refund_v,refund_base_v,refund_surplus_v,receipt) VALUES($1,$2,$3,$4,1,0,0,0,$5)',[randomUUID(),randomUUID(),a.id,'a'.repeat(64),{}])),{code:'P0028'});
  await assert.rejects(auth.withSystemTransaction(tx=>tx.query('INSERT INTO notification.walkover_notice_proof(id,outcome_id,delivered_at,covered_users,provider_reference,evidence_hash) VALUES($1,$2,clock_timestamp(),$3,$4,$5)',[randomUUID(),randomUUID(),'[]','TEST_REJECTED_'+randomUUID(),'a'.repeat(64)])),{code:'42501'});
  for(const table of ['wallet.exception_execution','wallet.exception_execution_receipt','wallet.obligation_compensation','tournament.walkover_finality','tournament.walkover_terminal','engagement.unplayed_outcome_effect'])assert.equal((await owner.query(`SELECT 1 FROM ${table}`)).rowCount,0);
 });
}
