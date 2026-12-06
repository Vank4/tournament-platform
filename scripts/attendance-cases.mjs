import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {FoundationStore} from '../apps/api/src/infrastructure/persistence/foundation-store.ts';

export async function attendanceCases({run,owner,http,post,actor,ready,accept,create,join,life,waitDue,maker}){
 const players=[];for(let i=0;i<5;i++)players.push(await actor({funds:false}));const [a,b,c,d,operator]=players;
 const q=await ready({fee:'0',size:2,deadlineSeconds:3,startSeconds:12,readiness:{policy_version:'TEST-independent',reminder_minutes_before_start:[]},attendance:slot=>({policy_version:'TEST-attendance-v1',opens_at:slot.final_lock_at.toISOString(),closes_at:slot.starts_at.toISOString(),grace_seconds:12,required_contact_attempts:3,contact_interval_seconds:1})});
 const get=(who,instance=q.instance)=>http.get(`/api/v1/tournaments/instances/${instance}/attendance`).set('Authorization',who.authorization);
 const check=(who,body={},key=randomUUID(),instance=q.instance)=>post(`tournaments/instances/${instance}/attendance/check-in`,body,who,key);
 const board=who=>http.get(`/api/v1/operator/tournaments/instances/${q.instance}/attendance`).set('Authorization',who.authorization);
 const contact=(who,body,key=randomUUID())=>post(`operator/tournaments/instances/${q.instance}/attendance/contacts`,body,who,key);
 const total=async table=>(await owner.query(`SELECT count(*)::int n FROM ${table} WHERE instance_id=$1`,[q.instance])).rows[0].n;
 const until=async time=>new Promise(r=>setTimeout(r,Math.max(0,time-Date.now()+80)));
 for(const who of [a,b,c,d])await accept(q,who);
 await join(q,(await create(q,a)).body.team_id,b);await join(q,(await create(q,c)).body.team_id,d);
 assert.equal((await life(q,'approve')).status,200);await waitDue(q);
 let aa,bb,cc,dd,assignment;
 await run('CCR022 attendance window initializes atomically at final-lock and cannot be retrofitted',async()=>{
  const original=FoundationStore.prototype.appendAudit,key=randomUUID();FoundationStore.prototype.appendAudit=async function(tx,audit){if(audit.action==='ROSTER_LOCKED')throw new Error('TEST attendance lock rollback');return original.call(this,tx,audit);};
  try{assert.equal((await life(q,'final-lock',{},maker,key)).status,500);}finally{FoundationStore.prototype.appendAudit=original;}
  assert.equal(await total('tournament.attendance_window'),0);const lock=await life(q,'final-lock',{},maker,key);assert.equal(lock.status,200,JSON.stringify(lock.body));assert.equal(await total('tournament.attendance_window'),1);
  [aa,bb,cc,dd]=await Promise.all([a,b,c,d].map(async who=>(await get(who)).body.data));assert.equal(aa.phase,'AWAITING_CHECK_IN');
  await owner.query("INSERT INTO operation.operator_profile(user_id,status) VALUES ($1,'ACTIVE')",[operator.id]);assignment=randomUUID();await owner.query("INSERT INTO operation.operator_assignment(id,tournament_instance_id,operator_user_id,state) VALUES ($1,$2,$3,'ACTIVE')",[assignment,q.instance,operator.id]);
 });
 await run('CCR022 check-in is self only; forged proxy/time/query and unrelated Operator are rejected',async()=>{
  assert.equal((await get(maker)).status,404);assert.equal((await get(maker,randomUUID())).status,404);
  for(const body of [{user_id:b.id},{roster_member_id:bb.roster_member_id},{checked_in_at:new Date().toISOString()}])assert.equal((await check(a,body)).status,400);
  assert.equal((await http.post(`/api/v1/tournaments/instances/${q.instance}/attendance/check-in`).set('Authorization',a.authorization).send({})).status,400);
  assert.equal((await get(a).query({user_id:b.id})).status,400);assert.equal((await board(a)).status,403);
  const input={roster_member_id:bb.roster_member_id,expected_attempts:0,channel:'IN_APP',outcome:'NO_RESPONSE',evidence_note:'TEST private'};assert.equal((await contact(a,input)).status,403);assert.equal((await contact(operator,input)).body.error.code,'CONTACT_GUARD_NOT_MET');
 });
 await run('CCR022 check-in Audit failure rolls back; concurrent retry creates one immutable fact without Readiness',async()=>{
  const original=FoundationStore.prototype.appendAudit,key=randomUUID();FoundationStore.prototype.appendAudit=async function(tx,audit){if(audit.action==='TOURNAMENT_MEMBER_CHECKED_IN')throw new Error('TEST checkin rollback');return original.call(this,tx,audit);};
  try{assert.equal((await check(a,{},key)).status,500);}finally{FoundationStore.prototype.appendAudit=original;}
  assert.equal(await total('tournament.attendance_fact'),0);
  const r=await Promise.all([check(a,{},key),check(a)]);assert.deepEqual(r.map(r=>r.status),[200,200]);assert.deepEqual(r[0].body.data,r[1].body.data);assert.equal(r[0].body.data.timing,'ON_TIME');assert.equal(await total('tournament.attendance_fact'),1);
  await owner.query("UPDATE identity.user_account SET status='TEMPORARILY_SUSPENDED' WHERE id=$1",[a.id]);assert.equal((await check(a,{},key)).status,403);await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[a.id]);
  await assert.rejects(owner.query("UPDATE tournament.attendance_window SET grace_ends_at=grace_ends_at+interval '1 hour' WHERE instance_id=$1",[q.instance]),/immutable/);
  await assert.rejects(owner.query('DELETE FROM tournament.attendance_fact WHERE instance_id=$1',[q.instance]),/immutable/);
 });
 await run('CCR022 grace accepts NO_RESPONSE member; contact evidence is private, CAS/interval/retry safe',async()=>{
  await until(Date.parse(q.terms.document.attendance.closes_at));
  const readiness=await http.get(`/api/v1/tournaments/instances/${q.instance}/readiness`).set('Authorization',b.authorization);assert.equal(readiness.body.data.state,'NO_RESPONSE');
  const late=await check(b);assert.equal(late.status,200,JSON.stringify(late.body));assert.equal(late.body.data.timing,'DURING_GRACE');
  const note='TEST PRIVATE contact evidence '+randomUUID(),key=randomUUID(),body={roster_member_id:cc.roster_member_id,expected_attempts:0,channel:'PHONE',outcome:'NO_RESPONSE',evidence_note:note};
  const original=FoundationStore.prototype.appendOutbox;FoundationStore.prototype.appendOutbox=async function(tx,e){if(e.eventType==='TOURNAMENT_CONTACT_RECORDED')throw new Error('TEST contact outbox rollback');return original.call(this,tx,e);};
  try{assert.equal((await contact(operator,body,key)).status,500);}finally{FoundationStore.prototype.appendOutbox=original;}
  assert.equal(await total('tournament.attendance_contact'),0);
  const first=await contact(operator,body,key);assert.equal(first.status,200,JSON.stringify(first.body));assert.deepEqual((await contact(operator,body,key)).body.data,first.body.data);
  assert.equal((await contact(operator,{...body,evidence_note:'TEST changed payload'},key)).status,409);
  assert.equal((await contact(operator,{...body,expected_attempts:1})).body.error.code,'CONTACT_GUARD_NOT_MET');
  await until(Date.parse(first.body.data.occurred_at)+1000);
  const second=await Promise.all([contact(operator,{...body,expected_attempts:1}),contact(operator,{...body,expected_attempts:1})]);assert.deepEqual(second.map(r=>r.status).sort(),[200,409]);
  const secondOk=second.find(r=>r.status===200);await until(Date.parse(secondOk.body.data.occurred_at)+1000);assert.equal((await contact(operator,{...body,expected_attempts:2})).status,200);assert.equal(await total('tournament.attendance_contact'),3);
  const view=await board(operator);assert.equal(view.status,200);assert.equal(view.body.data.no_show_authorized,false);assert.equal(JSON.stringify(view.body).includes(note),false);
  const alias=await http.get(`/api/v1/tournaments/instances/${q.instance}/checkin-status`).set('Authorization',operator.authorization);assert.equal(alias.status,200);assert.deepEqual(alias.body.data.items,view.body.data.items);assert.equal(alias.body.data.teams.length,2);assert.equal(alias.body.data.teams.flatMap(t=>t.members).filter(m=>m.isCheckedIn).length,2);assert.ok(alias.body.data.teams.every(t=>t.totalMembers===2));assert.equal(JSON.stringify(alias.body).includes(note),false);
  assert.equal((await http.get(`/api/v1/tournaments/instances/${q.instance}/checkin-status`).set('Authorization',a.authorization)).status,403);
  const generic=(await owner.query("SELECT response_body data FROM infra.idempotency_record WHERE command LIKE 'ATTENDANCE_%' UNION ALL SELECT metadata FROM audit.audit_log WHERE action IN ('TOURNAMENT_CONTACT_RECORDED','TOURNAMENT_MEMBER_CHECKED_IN') UNION ALL SELECT payload FROM infra.outbox_event WHERE event_type IN ('TOURNAMENT_CONTACT_RECORDED','TOURNAMENT_MEMBER_CHECKED_IN')")).rows;assert.equal(JSON.stringify(generic).includes(note),false);
  await assert.rejects(owner.query("UPDATE tournament.attendance_contact SET evidence_note='changed' WHERE instance_id=$1",[q.instance]),/immutable/);
  assert.equal((await contact(operator,{...body,roster_member_id:bb.roster_member_id})).body.error.code,'CONTACT_GUARD_NOT_MET');
  await owner.query("UPDATE operation.operator_assignment SET state='REMOVED' WHERE id=$1",[assignment]);assert.equal((await board(operator)).status,403);assert.equal((await contact(operator,body,key)).status,403);await owner.query("UPDATE operation.operator_assignment SET state='ACTIVE' WHERE id=$1",[assignment]);
 });
 await run('CCR022 check-in serializes against contact; checked-in member cannot receive further contact attempts',async()=>{
  const body={roster_member_id:dd.roster_member_id,expected_attempts:0,channel:'IN_APP',outcome:'NO_RESPONSE',evidence_note:'TEST concurrent manual attestation'};
  let entered,release;const arrived=new Promise(r=>entered=r),latch=new Promise(r=>release=r),original=FoundationStore.prototype.appendAudit;
  FoundationStore.prototype.appendAudit=async function(tx,audit){if(audit.action==='TOURNAMENT_MEMBER_CHECKED_IN'&&audit.actorId===d.id){entered();await latch;}return original.call(this,tx,audit);};
  let checking,contacting;try{checking=check(d).then(r=>r);await Promise.race([arrived,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Checkin latch timeout')),3000))]);contacting=contact(operator,body).then(r=>r);release();assert.equal((await checking).status,200);assert.equal((await contacting).body.error.code,'CONTACT_GUARD_NOT_MET');}finally{release();FoundationStore.prototype.appendAudit=original;await Promise.allSettled([checking,contacting].filter(Boolean));}
 });
 await run('CCR022 grace expiry never creates no-show/DQ/debt; cancelled instance permits no new attendance',async()=>{
  await until(Date.parse(q.terms.document.attendance.closes_at)+12000);assert.equal((await get(c)).body.data.phase,'GRACE_EXPIRED');assert.equal((await check(c)).body.error.code,'ATTENDANCE_CLOSED');
  assert.equal((await contact(operator,{roster_member_id:cc.roster_member_id,expected_attempts:2,channel:'IN_APP',outcome:'NO_RESPONSE',evidence_note:'TEST late'})).body.error.code,'CONTACT_REVISION_CONFLICT');
  assert.equal((await owner.query('SELECT 1 FROM wallet.penalty_obligation WHERE instance_id=$1',[q.instance])).rowCount,0);assert.equal((await owner.query("SELECT 1 FROM tournament.competition_entry WHERE tournament_instance_id=$1 AND status='DISQUALIFIED'",[q.instance])).rowCount,0);
  assert.equal((await owner.query('SELECT 1 FROM wallet.ledger_transaction WHERE business_reference LIKE $1',['%'+q.instance+'%'])).rowCount,0);
  assert.equal((await life(q,'cancel',{reason:'TEST close attendance'})).status,200);assert.equal((await check(c)).body.error.code,'ATTENDANCE_CLOSED');assert.equal((await check(a)).status,200);
 });
 await run('CCR022 old reviewed terms never gain an attendance window implicitly',async()=>{
  const old=await ready({fee:'0',size:1,deadlineSeconds:2});for(const who of [a,b]){await accept(old,who);await create(old,who);}assert.equal((await life(old,'approve')).status,200);await waitDue(old);assert.equal((await life(old,'final-lock')).status,200);
  assert.equal((await get(a,old.instance)).body.error.code,'ATTENDANCE_POLICY_REQUIRED');assert.equal((await check(a,{},randomUUID(),old.instance)).body.error.code,'ATTENDANCE_POLICY_REQUIRED');
 });
 await run('CCR022 cancellation holding the instance lock rejects waiting new check-in before grace expiry',async()=>{
  const cancelled=await ready({fee:'0',size:1,deadlineSeconds:2,startSeconds:30,attendance:slot=>({policy_version:'TEST-cancel',opens_at:slot.final_lock_at.toISOString(),closes_at:slot.starts_at.toISOString(),grace_seconds:10,required_contact_attempts:3,contact_interval_seconds:1})});
  for(const who of [c,d]){await accept(cancelled,who);await create(cancelled,who);}assert.equal((await life(cancelled,'approve')).status,200);await waitDue(cancelled);assert.equal((await life(cancelled,'final-lock')).status,200);
  let entered,release;const arrived=new Promise(r=>entered=r),latch=new Promise(r=>release=r),original=FoundationStore.prototype.appendAudit;
  FoundationStore.prototype.appendAudit=async function(tx,audit){if(audit.action==='TOURNAMENT_CANCELLED'&&audit.resourceId===cancelled.instance){entered();await latch;}return original.call(this,tx,audit);};
  let cancelling,checking;try{cancelling=life(cancelled,'cancel',{reason:'TEST cancel active check-in window'}).then(r=>r);await Promise.race([arrived,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Attendance cancel latch timeout')),3000))]);checking=check(d,{},randomUUID(),cancelled.instance).then(r=>r);release();assert.equal((await cancelling).status,200);assert.equal((await checking).body.error.code,'ATTENDANCE_CLOSED');}finally{release();FoundationStore.prototype.appendAudit=original;await Promise.allSettled([cancelling,checking].filter(Boolean));}
  assert.equal((await owner.query('SELECT 1 FROM tournament.attendance_fact WHERE instance_id=$1',[cancelled.instance])).rowCount,0);
 });
}
