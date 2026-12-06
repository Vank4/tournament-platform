import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {FoundationStore} from '../apps/api/src/infrastructure/persistence/foundation-store.ts';
import {ReadinessService} from '../apps/api/src/modules/tournament/infrastructure/readiness-service.ts';

export async function readinessCases({run,owner,app,http,post,actor,ready,accept,create,life,waitDue,maker}){
 const service=app.get(ReadinessService),x=await actor(),y=await actor(),operator=await actor({funds:false});
 const q=await ready({fee:'0',size:1,deadlineSeconds:3,startSeconds:70,readiness:{policy_version:'TEST-readiness-v1',reminder_minutes_before_start:[1]}});
 for(const user of [x,y]){await accept(q,user);await create(q,user);}assert.equal((await life(q,'approve')).status,200);await waitDue(q);
 const get=(instance,user)=>http.get(`/api/v1/tournaments/instances/${instance}/readiness`).set('Authorization',user.authorization);
 const send=(user,input,key=randomUUID(),instance=q.instance)=>post(`tournaments/instances/${instance}/readiness/responses`,input,user,key);
 const attention=user=>http.get(`/api/v1/operator/tournaments/instances/${q.instance}/readiness-attention`).set('Authorization',user.authorization);
 const total=async table=>(await owner.query(`SELECT count(*)::int n FROM ${table} WHERE instance_id=$1`,[q.instance])).rows[0].n;
 let xRead,yRead;
 await run('CCR021 final-lock notification failure rolls back window/roster/intents; retry initializes exactly once',async()=>{
  const original=FoundationStore.prototype.appendOutbox,key=randomUUID();FoundationStore.prototype.appendOutbox=async function(tx,event){if(event.eventType==='NOTIFICATION_INTENT_CREATED')throw new Error('TEST readiness notification failure');return original.call(this,tx,event);};
  try{assert.equal((await life(q,'final-lock',{},maker,key)).status,500);}finally{FoundationStore.prototype.appendOutbox=original;}
  assert.equal(await total('tournament.readiness_window'),0);assert.equal(await total('notification.readiness_intent'),0);assert.equal((await owner.query('SELECT 1 FROM tournament.competition_entry WHERE tournament_instance_id=$1',[q.instance])).rowCount,0);
  const a=await life(q,'final-lock',{},maker,key),b=await life(q,'final-lock');assert.equal(a.status,200,JSON.stringify(a.body));assert.deepEqual(a.body.data,b.body.data);assert.equal(await total('notification.readiness_intent'),2);
  xRead=(await get(q.instance,x)).body.data;yRead=(await get(q.instance,y)).body.data;assert.equal(xRead.state,'PENDING');assert.equal(yRead.state,'PENDING');
 });
 await run('CCR021 owner-only response rejects Captain proxy, forged clock/key/query and foreign membership',async()=>{
  assert.equal((await get(q.instance,maker)).status,404);assert.equal((await get(randomUUID(),maker)).status,404);
  for(const extra of [{user_id:y.id},{roster_member_id:yRead.roster_member_id},{responded_at:new Date().toISOString()}])assert.equal((await send(x,{state:'READY_CONFIRMED',expected_revision:0,...extra})).status,400);
  assert.equal((await http.post(`/api/v1/tournaments/instances/${q.instance}/readiness/responses`).set('Authorization',x.authorization).send({state:'READY_CONFIRMED',expected_revision:0})).status,400);
  assert.equal((await get(q.instance,x).query({user_id:y.id})).status,400);assert.equal((await attention(x)).status,403);
 });
 await run('CCR021 response append is retry/CAS safe and never changes attendance, money or generic private data',async()=>{
  const note='TEST PRIVATE readiness issue '+randomUUID(),key=randomUUID(),body={state:'ISSUE_REPORTED',expected_revision:0,issue_reason:'network',note};
  const first=await send(x,body,key);assert.equal(first.status,200,JSON.stringify(first.body));assert.deepEqual((await send(x,body,key)).body.data,first.body.data);assert.equal(first.body.data.note,undefined);assert.equal((await get(q.instance,x)).body.data.note,note);
  const r=await Promise.all([send(x,{state:'READY_CONFIRMED',expected_revision:1}),send(x,{state:'ISSUE_REPORTED',expected_revision:1,issue_reason:'device'})]);assert.deepEqual(r.map(r=>r.status).sort(),[200,409]);
  assert.equal((await owner.query('SELECT 1 FROM tournament.tournament_roster_member WHERE id=ANY($1::uuid[]) AND checked_in_at IS NOT NULL',[[xRead.roster_member_id,yRead.roster_member_id]])).rowCount,0);
  assert.equal((await owner.query("SELECT 1 FROM wallet.ledger_transaction WHERE business_reference LIKE $1",['%'+q.instance+'%'])).rowCount,0);
  const generic=(await owner.query("SELECT response_body data FROM infra.idempotency_record WHERE command LIKE 'READINESS_%' UNION ALL SELECT metadata FROM audit.audit_log WHERE action LIKE 'READINESS_%' UNION ALL SELECT payload FROM infra.outbox_event WHERE event_type LIKE 'READINESS_%'")).rows;assert.equal(JSON.stringify(generic).includes(note),false);
 });
 await run('CCR021 response Audit failure rolls back history/revision/outbox and permits same-key retry',async()=>{
  const original=FoundationStore.prototype.appendAudit,key=randomUUID(),body={state:'ISSUE_REPORTED',expected_revision:0,issue_reason:'other',note:'TEST private rollback'};
  FoundationStore.prototype.appendAudit=async function(tx,a){if(a.action==='READINESS_RESPONSE_RECORDED')throw new Error('TEST readiness audit failure');return original.call(this,tx,a);};
  try{assert.equal((await send(y,body,key)).status,500);}finally{FoundationStore.prototype.appendAudit=original;}
  assert.equal((await get(q.instance,y)).body.data.revision,0);assert.equal((await send(y,body,key)).status,200);
  await assert.rejects(owner.query("UPDATE tournament.readiness_response SET note='changed' WHERE roster_member_id=$1",[yRead.roster_member_id]),/immutable/);
 });
 await run('CCR021 assigned Operator attention excludes notes/UID; removed or unrelated Operator cannot read',async()=>{
  await owner.query("INSERT INTO operation.operator_profile(user_id,status) VALUES ($1,'ACTIVE')",[operator.id]);const assignment=randomUUID();await owner.query("INSERT INTO operation.operator_assignment(id,tournament_instance_id,operator_user_id,state) VALUES ($1,$2,$3,'ACTIVE')",[assignment,q.instance,operator.id]);
  const r=await attention(operator);assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.data.attendance_confirmed,false);assert.ok(r.body.data.items.length>=1);
  for(const item of r.body.data.items)for(const key of ['note','user_id','game_account_uid','ign','email'])assert.equal(item[key],undefined);
  await owner.query("UPDATE operation.operator_assignment SET state='REMOVED' WHERE id=$1",[assignment]);assert.equal((await attention(operator)).status,403);
 });
 await run('CCR021 due reminders are policy-bound and idempotent; cancellation suppresses all later work',async()=>{
  const current=(await get(q.instance,x)).body.data;if(current.state==='READY_CONFIRMED')assert.equal((await send(x,{state:'ISSUE_REPORTED',expected_revision:current.revision,issue_reason:'late'})).status,200);
  const due=Date.parse(q.terms.document.scheduling.starts_at)-60000;await new Promise(r=>setTimeout(r,Math.max(0,due-Date.now()+100)));
  const original=FoundationStore.prototype.appendOutbox;FoundationStore.prototype.appendOutbox=async function(tx,event){if(event.eventType==='NOTIFICATION_INTENT_CREATED')throw new Error('TEST reminder outbox failure');return original.call(this,tx,event);};
  try{await assert.rejects(service.evaluateDue(q.instance,randomUUID()),/TEST reminder outbox failure/);}finally{FoundationStore.prototype.appendOutbox=original;}
  assert.equal(await total('notification.readiness_intent'),2);
  const r=await Promise.all([service.evaluateDue(q.instance,randomUUID()),service.evaluateDue(q.instance,randomUUID())]);assert.equal(r.reduce((n,r)=>n+r.reminders,0),2);assert.equal(await total('notification.readiness_intent'),4);
  let release,entered;const arrival=new Promise(r=>entered=r),latch=new Promise(r=>release=r),audit=FoundationStore.prototype.appendAudit;
  FoundationStore.prototype.appendAudit=async function(tx,a){if(a.action==='TOURNAMENT_CANCELLED'&&a.resourceId===q.instance){entered();await latch;}return audit.call(this,tx,a);};
  let cancelling,response;try{cancelling=life(q,'cancel',{reason:'TEST stop readiness'}).then(r=>r);await Promise.race([arrival,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Cancel latch timeout')),3000))]);response=send(y,{state:'READY_CONFIRMED',expected_revision:1}).then(r=>r);release();assert.equal((await cancelling).status,200);assert.equal((await response).body.error.code,'READINESS_CLOSED');}finally{release();FoundationStore.prototype.appendAudit=audit;await Promise.allSettled([cancelling,response].filter(Boolean));}
  assert.deepEqual(await service.evaluateDue(q.instance,randomUUID()),{reminders:0,no_responses:0});
  assert.equal((await send(y,{state:'READY_CONFIRMED',expected_revision:1})).body.error.code,'READINESS_CLOSED');assert.equal(await total('notification.readiness_intent'),4);
 });
 await run('CCR021 old published terms are never retrofitted with a readiness policy or notification intents',async()=>{
  const legacy=await ready({fee:'0',size:1,deadlineSeconds:2});for(const user of [x,y]){await accept(legacy,user);await create(legacy,user);}assert.equal((await life(legacy,'approve')).status,200);await waitDue(legacy);assert.equal((await life(legacy,'final-lock')).status,200);
  assert.equal((await get(legacy.instance,x)).body.error.code,'READINESS_POLICY_REQUIRED');assert.equal((await send(x,{state:'READY_CONFIRMED',expected_revision:0},randomUUID(),legacy.instance)).body.error.code,'READINESS_POLICY_REQUIRED');
  assert.equal((await owner.query('SELECT 1 FROM notification.readiness_intent WHERE instance_id=$1',[legacy.instance])).rowCount,0);
 });
 await run('CCR021 deadline creates NO_RESPONSE facts, never no-show/DQ/obligation, and legacy check-in cannot bypass',async()=>{
  const a=await actor(),b=await actor(),expired=await ready({fee:'0',size:1,deadlineSeconds:2,startSeconds:7,readiness:{policy_version:'TEST-no-reminders',reminder_minutes_before_start:[]}});
  for(const user of [a,b]){await accept(expired,user);await create(expired,user);}assert.equal((await life(expired,'approve')).status,200);await waitDue(expired);assert.equal((await life(expired,'final-lock')).status,200);
  const before=(await get(expired.instance,a)).body.data,entry=(await owner.query('SELECT competition_entry_id FROM tournament.tournament_roster_member WHERE id=$1',[before.roster_member_id])).rows[0].competition_entry_id;
  assert.equal((await post(`tournaments/entries/${entry}/check-in`,{},a)).body.error.code,'CANONICAL_SOURCE_REQUIRED');
  await new Promise(r=>setTimeout(r,Math.max(0,Date.parse(expired.terms.document.scheduling.starts_at)-Date.now()+100)));
  assert.equal((await get(expired.instance,a)).body.data.state,'NO_RESPONSE');const original=FoundationStore.prototype.appendOutbox;
  FoundationStore.prototype.appendOutbox=async function(tx,e){if(e.eventType==='READINESS_NO_RESPONSE_RECORDED')throw new Error('TEST no response outbox failure');return original.call(this,tx,e);};
  try{await assert.rejects(service.evaluateDue(expired.instance,randomUUID()),/TEST no response outbox failure/);}finally{FoundationStore.prototype.appendOutbox=original;}
  assert.equal((await owner.query('SELECT 1 FROM tournament.readiness_deadline_fact WHERE instance_id=$1',[expired.instance])).rowCount,0);
  const evaluated=await service.evaluateDue(expired.instance,randomUUID());assert.deepEqual(evaluated,{reminders:0,no_responses:2});assert.deepEqual(await service.evaluateDue(expired.instance,randomUUID()),{reminders:0,no_responses:0});
  assert.equal((await send(a,{state:'READY_CONFIRMED',expected_revision:0},randomUUID(),expired.instance)).body.error.code,'READINESS_CLOSED');
  assert.equal((await owner.query("SELECT 1 FROM tournament.competition_entry WHERE tournament_instance_id=$1 AND status='DISQUALIFIED'",[expired.instance])).rowCount,0);assert.equal((await owner.query('SELECT 1 FROM wallet.penalty_obligation WHERE instance_id=$1',[expired.instance])).rowCount,0);
 });
}
