import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {TournamentDeadlineService} from '../apps/api/src/modules/tournament/application/tournament-deadline-service.ts';
import {DurableCommandQueue} from '../apps/api/src/infrastructure/persistence/durable-command-queue.ts';
export async function deadlineCases({app,run,owner,actor,queue,draft,approve,publish,accept,create,life,waitDue}){
 const x=await actor({funds:false}),y=await actor({funds:false}),q=await queue({fee:'0',size:1,deadlineSeconds:3,startSeconds:65,readiness:{policy_version:'TEST-durable-readiness',reminder_minutes_before_start:[1]}});
 await publish(await approve(await draft(q)));for(const p of [x,y]){await accept(q,p);await create(q,p);}assert.equal((await life(q,'approve')).status,200);
 const scheduler=app.get(TournamentDeadlineService),jobs=app.get(DurableCommandQueue);
 await run('CCR037 deadline jobs derive server due time, survive discovery replay and execute canonical final-lock',async()=>{
  await owner.query("INSERT INTO infra.command_job(id,command,scope_id,detail,due_at) VALUES($1,'FINAL_LOCK_DEADLINE',$2,'',clock_timestamp()-interval '1 day')",[randomUUID(),q.instance]);
  const before=(await owner.query("SELECT j.due_at=s.final_lock_at AS exact FROM infra.command_job j JOIN tournament.tournament_instance i ON i.id=j.scope_id JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id WHERE j.command='FINAL_LOCK_DEADLINE' AND j.scope_id=$1",[q.instance])).rows[0];assert.equal(before.exact,true);
  await waitDue(q);await scheduler.discover();await scheduler.discover();
  const job=(await owner.query("SELECT id,command,scope_id,detail FROM infra.command_job WHERE command='FINAL_LOCK_DEADLINE' AND scope_id=$1",[q.instance])).rows[0];
  await scheduler.execute(job);await scheduler.execute(job);
  assert.equal((await owner.query('SELECT status FROM tournament.tournament_instance WHERE id=$1',[q.instance])).rows[0].status,'ROSTER_LOCKED');
  assert.equal((await owner.query("SELECT count(*)::int n FROM tournament.registration_lifecycle_transition WHERE instance_id=$1 AND action='FINAL_LOCK'",[q.instance])).rows[0].n,1);
  assert.equal((await owner.query("SELECT count(*)::int n FROM infra.command_job WHERE command='FINAL_LOCK_DEADLINE' AND scope_id=$1",[q.instance])).rows[0].n,1);
  await assert.rejects(owner.query("INSERT INTO infra.command_job(id,command,scope_id,detail) VALUES($1,'READINESS_DEADLINE',$2,'REMINDER:999')",[randomUUID(),q.instance]),/Original readiness reminder/);
  const idle=await jobs.runOne({PROCESS_NOTIFICATION_RECEIPT:async()=>{throw new Error('Not a callback');}});assert.equal(idle.state,'IDLE');
 });
 await run('CCR037 readiness reminder is original-policy-bound and repeated execution creates no duplicate notification or attendance',async()=>{
  const due=(await owner.query("SELECT closes_at-interval '1 minute' AS at FROM tournament.readiness_window WHERE instance_id=$1",[q.instance])).rows[0].at;
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,due.getTime()-Date.now()+40)));await scheduler.discover();await scheduler.discover();
  const row=(await owner.query("SELECT * FROM infra.command_job WHERE command='READINESS_DEADLINE' AND scope_id=$1 AND detail='REMINDER:1'",[q.instance])).rows[0];assert.ok(row);assert.equal(row.due_at.getTime(),due.getTime());
  await scheduler.execute(row);await scheduler.execute(row);
  assert.equal((await owner.query("SELECT count(*)::int n FROM notification.readiness_intent WHERE instance_id=$1 AND kind='READINESS_REMINDER' AND offset_minutes=1",[q.instance])).rows[0].n,2);
  assert.equal((await owner.query('SELECT count(*)::int n FROM tournament.attendance_fact WHERE instance_id=$1',[q.instance])).rows[0].n,0);
  assert.equal((await owner.query('SELECT count(*)::int n FROM wallet.penalty_obligation WHERE instance_id=$1',[q.instance])).rows[0].n,0);
 });
}
