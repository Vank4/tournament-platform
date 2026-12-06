import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {FoundationStore} from '../apps/api/src/infrastructure/persistence/foundation-store.ts';
import {FinalResultEffectsService} from '../apps/api/src/modules/tournament/application/final-result-effects-service.ts';
import {DurableCommandQueue} from '../apps/api/src/infrastructure/persistence/durable-command-queue.ts';

export async function headResultCases({app,run,owner,http,post,actor,queue,draft,approve,publish,accept,create,life,waitDue,maker}){
 let paidBudget;
 const a=await actor({funds:false}),b=await actor({funds:false}),c=await actor({funds:false}),d=await actor({funds:false});
 const correctionMaker=await actor({staff:true,funds:false}),correctionChecker=await actor({staff:true,funds:false});
 for(const p of [correctionMaker,correctionChecker])await owner.query("UPDATE identity.local_staff SET capabilities=array_append(capabilities,'MODERATION') WHERE user_id=$1",[p.id]);
 const q=await queue({fee:'0',size:1,deadlineSeconds:5});
 await owner.query('UPDATE tournament.tournament_template SET required_entries=4 WHERE id=$1',[q.template]);
 await owner.query('UPDATE tournament.queue SET max_entries=4 WHERE id=$1',[q.id]);
 for(const n of [3,4])await owner.query('INSERT INTO tournament.queue_team_slot(id,queue_id,slot_number) VALUES($1,$2,$3)',[randomUUID(),q.id,n]);
 q.source.head_to_head_policy={policy_version:'test-head-only',dispute_seconds:1,evidence_source:'DUAL_CAPTAIN_SUBMISSIONS'};
 await publish(await approve(await draft(q)));for(const who of [a,b,c,d]){await accept(q,who);await create(q,who);}
 assert.equal((await life(q,'approve')).status,200);await waitDue(q);assert.equal((await life(q,'final-lock')).status,200);
 const entries=(await owner.query('SELECT id,captain_user_id FROM tournament.competition_entry WHERE tournament_instance_id=$1 ORDER BY entry_number',[q.instance])).rows;
 const players=new Map([a,b,c,d].map(p=>[p.id,p])),ids=[randomUUID(),randomUUID(),randomUUID()],effects=app.get(FinalResultEffectsService);
 // Only the match-start boundary is simulated. Original registration, authenticated captain reports,
 // policy clock, FINAL decision, transaction effects and completion use actual application commands.
 await owner.query("UPDATE tournament.tournament_instance SET status='IN_PROGRESS' WHERE id=$1",[q.instance]);
 await owner.query("INSERT INTO tournament.match(id,tournament_instance_id,match_no,round,round_name) VALUES($1,$2,3,2,'TEST final')",[ids[2],q.instance]);
 for(const i of [0,1]){
  await owner.query("INSERT INTO tournament.match(id,tournament_instance_id,match_no,round,round_name,state,started_at,next_match_id,next_match_slot) VALUES($1,$2,$3,1,'TEST semifinal','IN_PROGRESS',clock_timestamp()-interval '1 second',$4,$5)",[ids[i],q.instance,i+1,ids[2],i===0?'A':'B']);
  for(const j of [0,1])await owner.query('INSERT INTO tournament.match_participant(id,match_id,slot,entry_id) VALUES($1,$2,$3,$4)',[randomUUID(),ids[i],j===0?'A':'B',entries[i*2+j].id]);
  await owner.query("INSERT INTO tournament.match_participant(id,match_id,slot,source_type,source_match_id) VALUES($1,$2,$3,'MATCH_RESULT_WINNER',$4)",[randomUUID(),ids[2],i===0?'A':'B',ids[i]]);
 }
 const submit=(id,p,body,key)=>post(`tournaments/matches/${id}/submit-result`,body,p,key);
 const finalize=(id,body={},p=maker)=>post(`admin/tournaments/matches/${id}/finalize-result`,body,p);
 const score=e=>({claimed_winner_entry_id:e.id,score_a:2,score_b:0});
 async function provisional(id,left,right){const body=score(left),key=randomUUID(),first=await submit(id,players.get(left.captain_user_id),body,key);assert.equal(first.status,200,JSON.stringify(first.body));assert.deepEqual((await submit(id,players.get(left.captain_user_id),body,key)).body.data,first.body.data);const second=await submit(id,players.get(right.captain_user_id),body);assert.equal(second.status,200,JSON.stringify(second.body));return second.body.data;}
 async function final(id,p){await new Promise(r=>setTimeout(r,Math.max(0,Date.parse(p.disputeClosesAt)-Date.now()+30)));const result=await finalize(id);assert.equal(result.status,200,JSON.stringify(result.body));}
 let pending;
 await run('CCR033 original captain reports and original policy deadline are required before head FINAL',async()=>{
  await owner.query("UPDATE tournament.tournament_instance SET status='CANCELLED' WHERE id=$1",[q.instance]);
  assert.equal((await submit(ids[0],players.get(entries[0].captain_user_id),score(entries[0]))).status,422);
  await owner.query("UPDATE tournament.tournament_instance SET status='IN_PROGRESS' WHERE id=$1",[q.instance]);
  assert.equal((await submit(ids[0],maker,score(entries[0]))).status,403);
  assert.equal((await submit(ids[0],a,{...score(entries[0]),winner_user_id:a.id})).status,400);
  assert.equal((await finalize(ids[0])).status,422);
  pending=await provisional(ids[0],entries[0],entries[1]);assert.equal(pending.matchState,'PROVISIONAL');
  await assert.rejects(effects.consume(ids[0]),e=>e.code==='CANONICAL_SOURCE_REQUIRED');
  if(Date.parse(pending.disputeClosesAt)>Date.now()+100)assert.equal((await finalize(ids[0])).status,422);
  assert.equal((await finalize(ids[0],{winner_entry_id:entries[1].id})).status,400);
  assert.equal((await owner.query('SELECT entry_id FROM tournament.match_participant WHERE match_id=$1 AND slot=\'A\'',[ids[2]])).rows[0].entry_id,null);
  await final(ids[0],pending);
  const queue=app.get(DurableCommandQueue);await queue.runOne({PROCESS_NOTIFICATION_RECEIPT:async()=>{throw new Error('No callback expected');}});
  const job=(await owner.query("SELECT state,attempts FROM infra.command_job WHERE command='FINAL_RESULT_EFFECTS' AND scope_id=$1",[ids[0]])).rows[0];assert.deepEqual(job,{state:'PENDING',attempts:0});
 });
 await run('CCR033 FINAL effects rollback, reject started dependents and survive concurrent retry once',async()=>{
  const old=FoundationStore.prototype.appendAudit;
  FoundationStore.prototype.appendAudit=async function(tx,audit){if(audit.action==='CANONICAL_FINAL_RESULT_APPLIED')throw new Error('TEST head effects rollback');return old.call(this,tx,audit);};
  try{await assert.rejects(effects.consume(ids[0]),/TEST head effects rollback/);}finally{FoundationStore.prototype.appendAudit=old;}
  assert.equal((await owner.query('SELECT 1 FROM tournament.final_result_effect WHERE match_id=$1',[ids[0]])).rowCount,0);
  assert.equal((await owner.query('SELECT 1 FROM engagement.canonical_result_fact WHERE match_id=$1',[ids[0]])).rowCount,0);
  await owner.query("UPDATE tournament.match SET state='IN_PROGRESS',started_at=clock_timestamp() WHERE id=$1",[ids[2]]);
  await assert.rejects(effects.consume(ids[0]),/Started dependent/);
  await owner.query("UPDATE tournament.match SET state='PENDING',started_at=NULL WHERE id=$1",[ids[2]]);
  const replay=await Promise.all([effects.consume(ids[0]),effects.consume(ids[0])]);assert.deepEqual(replay[0],replay[1]);assert.equal(replay[0].bracket_advanced,true);
  assert.equal((await owner.query('SELECT count(*)::int n FROM engagement.canonical_result_fact WHERE match_id=$1',[ids[0]])).rows[0].n,2);
  await assert.rejects(owner.query('UPDATE tournament.match_result SET score_a=99 WHERE match_id=$1',[ids[0]]),/immutable/);
  await assert.rejects(owner.query("UPDATE tournament.match_participant SET match_id=$2,slot='C' WHERE match_id=$1 AND slot='A'",[ids[0],ids[1]]),/immutable/);
 });
 await run('CCR038 unstarted feeder replacement and compensating reversal preserve original parent history',async()=>{
  const original=(await effects.consume(ids[0])).source_hash,body={expected_source_hash:original,score_a:0,score_b:2,statement:'TEST independently reviewed unstarted feeder correction'};
  const propose=who=>post(`admin/tournaments/matches/${ids[0]}/corrections`,body,who);
  const first=await propose(correctionMaker),stale=await propose(correctionMaker);assert.equal(first.status,200,JSON.stringify(first.body));assert.equal(stale.status,200,JSON.stringify(stale.body));
  // TEST-only simulated issued-lobby boundary; no real room/provider credentials.
  await owner.query("UPDATE tournament.match SET custom_room_id='TEST-NOT-A-REAL-ROOM' WHERE id=$1",[ids[2]]);
  assert.equal((await post(`admin/tournaments/result-corrections/${first.body.data.proposal_id}/approve`,{},correctionChecker)).status,422);
  assert.equal((await owner.query('SELECT count(*)::int n FROM tournament.result_correction WHERE match_id=$1',[ids[0]])).rows[0].n,0);
  await owner.query('UPDATE tournament.match SET custom_room_id=NULL WHERE id=$1',[ids[2]]);
  const approved=await post(`admin/tournaments/result-corrections/${first.body.data.proposal_id}/approve`,{},correctionChecker);assert.equal(approved.status,200,JSON.stringify(approved.body));
  assert.equal((await owner.query("SELECT entry_id FROM tournament.match_participant WHERE match_id=$1 AND slot='A'",[ids[2]])).rows[0].entry_id,entries[1].id);
  assert.equal((await owner.query('SELECT winner_entry_id FROM tournament.match_result WHERE match_id=$1',[ids[0]])).rows[0].winner_entry_id,entries[0].id);
  assert.equal((await post(`admin/tournaments/result-corrections/${stale.body.data.proposal_id}/approve`,{},correctionChecker)).status,409);
  const replacement=(await effects.consume(ids[0])).source_hash,restore=await post(`admin/tournaments/matches/${ids[0]}/corrections`,{...body,expected_source_hash:replacement,score_a:2,score_b:0},correctionMaker);assert.equal(restore.status,200,JSON.stringify(restore.body));
  const restored=await post(`admin/tournaments/result-corrections/${restore.body.data.proposal_id}/approve`,{},correctionChecker);assert.equal(restored.status,200,JSON.stringify(restored.body));
  assert.equal((await owner.query("SELECT entry_id FROM tournament.match_participant WHERE match_id=$1 AND slot='A'",[ids[2]])).rows[0].entry_id,entries[0].id);
  assert.equal((await owner.query('SELECT count(*)::int n FROM engagement.result_correction_fact WHERE match_id=$1',[ids[0]])).rows[0].n,4);
 });
 await run('CCR033 two semifinals feed one final; source-derived statistics and lifecycle cover multiple rounds',async()=>{
  const p=await provisional(ids[1],entries[2],entries[3]);await final(ids[1],p);await effects.consume(ids[1]);
  const child=(await owner.query('SELECT state FROM tournament.match WHERE id=$1',[ids[2]])).rows[0];assert.equal(child.state,'SCHEDULED');
  await owner.query("UPDATE tournament.match SET state='IN_PROGRESS',started_at=clock_timestamp() WHERE id=$1",[ids[2]]);
  const last=await provisional(ids[2],entries[0],entries[2]);await final(ids[2],last);await effects.consume(ids[2]);await effects.consume(ids[0]);await effects.consume(ids[2]);
  const view=await http.get('/api/v1/users/me/competitive-results').set('Authorization',players.get(entries[0].captain_user_id).authorization);assert.equal(view.status,200,JSON.stringify(view.body));
  const fact=view.body.data.items.find(x=>x.mode_id===q.mode);assert.ok(fact,JSON.stringify(view.body));assert.equal(fact.played_matches,'2');assert.equal(fact.wins,'2');assert.equal(fact.losses,'0');assert.equal(fact.current_win_streak,2);assert.equal(fact.max_win_streak,2);assert.equal(fact.br_sessions,'0');
  assert.equal(view.body.data.season_points_ready,false);
  const finalize=await life(q,'finalize');assert.equal(finalize.status,200,JSON.stringify(finalize.body));const complete=await life(q,'complete');assert.equal(complete.status,200,JSON.stringify(complete.body));
 });
 await run('CCR038 independent FINAL correction is append-only, rolls back statistics and rebuilds effective streaks',async()=>{
  const hash=(await effects.consume(ids[2])).source_hash,body={expected_source_hash:hash,score_a:0,score_b:2,statement:'TEST private independent final correction'};
  const proposal=await post(`admin/tournaments/matches/${ids[2]}/corrections`,body,correctionMaker);assert.equal(proposal.status,200,JSON.stringify(proposal.body));
  const path=`admin/tournaments/result-corrections/${proposal.body.data.proposal_id}/approve`;
  assert.equal((await post(path,{},correctionMaker)).status,403);
  const old=FoundationStore.prototype.appendAudit,key=randomUUID();FoundationStore.prototype.appendAudit=async function(tx,a){if(a.action==='RESULT_CORRECTION_APPROVE')throw new Error('TEST correction rollback');return old.call(this,tx,a);};
  try{assert.equal((await post(path,{},correctionChecker,key)).status,500);}finally{FoundationStore.prototype.appendAudit=old;}
  assert.equal((await owner.query('SELECT 1 FROM tournament.result_correction WHERE match_id=$1',[ids[2]])).rowCount,0);
  assert.equal((await owner.query("SELECT 1 FROM infra.outbox_event WHERE event_type='HEAD_RESULT_CORRECTED' AND aggregate_id=$1",[ids[2]])).rowCount,0);
  const race=await Promise.all([post(path,{},correctionChecker,key),post(path,{},correctionChecker)]);for(const r of race)assert.equal(r.status,200,JSON.stringify(r.body));assert.deepEqual(race[0].body.data,race[1].body.data);
  const replay=await effects.consume(ids[2]);assert.equal(replay.source_hash,race[0].body.data.source_hash);
  assert.equal((await owner.query("SELECT 1 FROM infra.outbox_event WHERE event_type='HEAD_RESULT_CORRECTED' AND aggregate_id=$1",[ids[2]])).rowCount,1);
  const oldResult=(await owner.query('SELECT winner_entry_id FROM tournament.match_result WHERE match_id=$1',[ids[2]])).rows[0];assert.equal(oldResult.winner_entry_id,entries[0].id);
  const effective=(await owner.query('SELECT winner_entry_id FROM tournament.effective_match_result WHERE match_id=$1',[ids[2]])).rows[0];assert.equal(effective.winner_entry_id,entries[2].id);
  const freshFinal=await finalize(ids[2]);assert.equal(freshFinal.status,200,JSON.stringify(freshFinal.body));assert.equal(freshFinal.body.data.winnerEntryId,entries[2].id);assert.equal(freshFinal.body.data.scoreA,0);assert.equal(freshFinal.body.data.scoreB,2);
  const bracket=await http.get(`/api/v1/tournaments/instances/${q.instance}/bracket`).set('Authorization',a.authorization);assert.equal(bracket.status,200,JSON.stringify(bracket.body));const finalView=bracket.body.data.rounds.flatMap(r=>r.matches).find(m=>m.id===ids[2]);assert.equal(finalView.participants.find(p=>p.entryId===entries[2].id).result,'WIN');assert.equal(finalView.participants.find(p=>p.entryId===entries[0].id).result,'LOSS');
  const view=await http.get('/api/v1/users/me/competitive-results').set('Authorization',players.get(entries[0].captain_user_id).authorization),stat=view.body.data.items.find(x=>x.mode_id===q.mode);assert.equal(stat.played_matches,'2');assert.equal(stat.wins,'1');assert.equal(stat.losses,'1');assert.equal(stat.current_win_streak,0);assert.equal(stat.max_win_streak,1);
  assert.equal((await owner.query('SELECT count(*)::int n FROM engagement.result_correction_fact WHERE match_id=$1',[ids[2]])).rows[0].n,2);
  await assert.rejects(owner.query('UPDATE tournament.result_correction SET revision=2 WHERE match_id=$1',[ids[2]]),/immutable/);
  const source=(await effects.consume(ids[0])).source_hash,parent=await post(`admin/tournaments/matches/${ids[0]}/corrections`,{...body,expected_source_hash:source},correctionMaker);assert.equal(parent.status,200,JSON.stringify(parent.body));assert.equal((await post(`admin/tournaments/result-corrections/${parent.body.data.proposal_id}/approve`,{},correctionChecker)).status,422);
 });
 await run('CCR034 durable FINAL consumer recovers after commit-before-ack and fences expired leases',async()=>{
  const jobs=app.get(DurableCommandQueue),first=await jobs.claim(['FINAL_RESULT_EFFECTS']);assert.ok(first);
  await effects.consume(first.scope_id);
  await owner.query("UPDATE infra.command_job SET lease_until=clock_timestamp()-interval '1 second',due_at=clock_timestamp()-interval '1 hour' WHERE id=$1",[first.id]);
  const second=await jobs.claim(['FINAL_RESULT_EFFECTS']);assert.equal(second.id,first.id);assert.notEqual(second.lease_id,first.lease_id);assert.equal(second.attempts,first.attempts+1);
  await assert.rejects(jobs.finish(first),e=>e.code==='COMMAND_LEASE_LOST');await effects.consume(second.scope_id);assert.equal((await jobs.finish(second)).state,'DONE');
  const handlers={FINAL_RESULT_EFFECTS:async job=>{await effects.consume(job.scope_id);}};
  for(let i=0;i<4;i++)await Promise.all([jobs.runOne(handlers),jobs.runOne(handlers)]);
  const rows=(await owner.query("SELECT state FROM infra.command_job WHERE command='FINAL_RESULT_EFFECTS' AND scope_id=ANY($1::uuid[])",[ids])).rows;assert.equal(rows.length,3);assert.ok(rows.every(r=>r.state==='DONE'));
  assert.equal((await owner.query('SELECT count(*)::int n FROM engagement.canonical_result_fact WHERE match_id=ANY($1::uuid[])',[ids])).rows[0].n,6);
 });
 await run('CCR043 paid final assessment derives original-policy shares from actual held/captured sandbox funds without correcting or paying',async()=>{
  const left=await actor(),right=await actor(),paid=await queue({fee:'10',size:1,finance:true,prize:'8',platform:'12',positions:[{position_from:1,position_to:1,amount_v:'8'}],deadlineSeconds:3,startSeconds:5});
  paid.source.head_to_head_policy={policy_version:'test-paid-head',dispute_seconds:1,evidence_source:'DUAL_CAPTAIN_SUBMISSIONS'};
  await publish(await approve(await draft(paid)));for(const who of [left,right]){await accept(paid,who);await create(paid,who);}
  assert.equal((await life(paid,'approve')).status,200);await waitDue(paid);assert.equal((await life(paid,'final-lock')).status,200);
  const entries=(await owner.query('SELECT id,captain_user_id FROM tournament.competition_entry WHERE tournament_instance_id=$1 ORDER BY entry_number',[paid.instance])).rows,id=randomUUID();
  await new Promise(r=>setTimeout(r,Math.max(0,Date.parse(paid.terms.document.scheduling.starts_at)-Date.now()+30)));
  // TEST-only start fixture; all registration, holds, capture, reports and assessment below use actual application commands.
  await owner.query("UPDATE tournament.tournament_instance SET status='IN_PROGRESS' WHERE id=$1",[paid.instance]);
  await owner.query("INSERT INTO tournament.match(id,tournament_instance_id,match_no,round,round_name,state,started_at) VALUES($1,$2,1,1,'TEST paid final','IN_PROGRESS',clock_timestamp())",[id,paid.instance]);
  for(const [i,e]of entries.entries())await owner.query('INSERT INTO tournament.match_participant(id,match_id,slot,entry_id) VALUES($1,$2,$3,$4)',[randomUUID(),id,i?'B':'A',e.id]);
  for(const action of ['capture','allocate']){const r=await post(`admin/wallet/sandbox/tournaments/${paid.instance}/${action}`,{},maker);assert.equal(r.status,200,JSON.stringify(r.body));}
  const body={claimed_winner_entry_id:entries[0].id,score_a:2,score_b:0};
  for(const who of [left,right]){const r=await post(`tournaments/matches/${id}/submit-result`,body,who);assert.equal(r.status,200,JSON.stringify(r.body));if(r.body.data.disputeClosesAt)await new Promise(resolve=>setTimeout(resolve,Math.max(0,Date.parse(r.body.data.disputeClosesAt)-Date.now()+30)));}
  assert.equal((await post(`admin/tournaments/matches/${id}/finalize-result`,{},maker)).status,200);await effects.consume(id);assert.equal((await life(paid,'finalize')).status,200);
  const hash=(await effects.consume(id)).source_hash,proposal=await post(`admin/tournaments/matches/${id}/corrections`,{expected_source_hash:hash,score_a:0,score_b:2,statement:'TEST paid final independent evidence'},correctionMaker);assert.equal(proposal.status,200,JSON.stringify(proposal.body));
  const path=`/api/v1/admin/finance/result-corrections/${proposal.body.data.proposal_id}/assessment`,get=who=>{const r=http.get(path);return who?r.set('Authorization',who.authorization):r;};
  assert.equal((await get(null)).status,401);assert.equal((await get(left)).status,403);assert.equal((await get(maker)).status,403);assert.equal((await http.get(path+'?amount_v=1').set('Authorization',correctionChecker.authorization)).status,400);
  const before=(await owner.query('SELECT count(*)::int n FROM wallet.ledger_transaction')).rows[0].n;
  const views=await Promise.all([get(correctionChecker),get(correctionChecker)]);for(const view of views){assert.equal(view.status,200,JSON.stringify(view.body));assert.equal(view.headers['cache-control'],'no-store');assert.equal(view.body.data.payment_stage,'ALLOCATED');assert.equal(view.body.data.execution_allowed,false);assert.equal(view.body.data.additional_funding_required_v,'0');assert.equal(view.body.data.recipients.find(p=>p.user_id===entries[0].captain_user_id).original_v,'8');assert.equal(view.body.data.recipients.find(p=>p.user_id===entries[1].captain_user_id).proposed_v,'8');}
  assert.equal((await post(`admin/tournaments/result-corrections/${proposal.body.data.proposal_id}/approve`,{},correctionChecker)).status,422);
  assert.equal((await owner.query('SELECT count(*)::int n FROM wallet.ledger_transaction')).rows[0].n,before);assert.equal((await owner.query('SELECT 1 FROM tournament.result_correction WHERE match_id=$1',[id])).rowCount,0);assert.equal((await owner.query('SELECT 1 FROM wallet.sandbox_payment p JOIN wallet.sandbox_entitlement e ON e.id=p.entitlement_id WHERE e.instance_id=$1',[paid.instance])).rowCount,0);
  paidBudget={paid,id,proposal:proposal.body.data.proposal_id,left,right};
 });
 await run('CCR045 verified settled sandbox source supports independent budget approval, race, release and rollback without compensation payment',async()=>{
  const {paid,id,proposal,left}=paidBudget,base=`admin/finance/result-corrections/${proposal}/plans`;
  // Actual original-policy FAKE_V settlement, not injected positive finality/PUSH evidence.
  const settlement=await post(`admin/wallet/sandbox/tournaments/${paid.instance}/settle`,{},maker);assert.equal(settlement.status,200,JSON.stringify(settlement.body));
  const account=(await owner.query("SELECT account_id FROM wallet.sandbox_fund_account WHERE instance_id=$1 AND bucket='PLATFORM'",[paid.instance])).rows[0].account_id;
  const assessment=await http.get(`/api/v1/admin/finance/result-corrections/${proposal}/assessment`).set('Authorization',correctionChecker.authorization);assert.equal(assessment.status,200,JSON.stringify(assessment.body));assert.equal(assessment.body.data.additional_funding_required_v,'8');assert.equal(assessment.body.data.original_proof_hash,settlement.body.data.proof_hash);
  assert.equal((await post(base,{funding_account_id:account},left)).status,403);assert.equal((await post(base,{funding_account_id:account,amount_v:'1'},correctionMaker)).status,400);
  assert.equal((await post(base,{funding_account_id:left.wallet},correctionMaker)).status,422);
  const count=(await owner.query('SELECT count(*)::int n FROM wallet.ledger_transaction')).rows[0].n;
  const key=randomUUID(),first=await post(base,{funding_account_id:account},correctionMaker,key);assert.equal(first.status,200,JSON.stringify(first.body));assert.equal(first.body.data.amount_v,'8');assert.deepEqual((await post(base,{funding_account_id:account},correctionMaker,key)).body.data,first.body.data);
  const current=(await effects.consume(id)).source_hash;
  const otherProposal=await post(`admin/tournaments/matches/${id}/corrections`,{expected_source_hash:current,score_a:0,score_b:3,statement:'TEST separately reviewed alternative requiring the same verified fund'},correctionMaker);assert.equal(otherProposal.status,200,JSON.stringify(otherProposal.body));
  const second=await post(`admin/finance/result-corrections/${otherProposal.body.data.proposal_id}/plans`,{funding_account_id:account},correctionMaker);assert.equal(second.status,200,JSON.stringify(second.body));const p1=first.body.data.plan_id,p2=second.body.data.plan_id,approvePlan=p=>post(`admin/finance/result-correction-plans/${p}/approve`,{},correctionChecker);
  assert.equal((await post(`admin/finance/result-correction-plans/${p1}/approve`,{},correctionMaker)).status,403);
  const original=FoundationStore.prototype.appendAudit;FoundationStore.prototype.appendAudit=async function(tx,a){if(a.action==='PAID_CORRECTION_APPROVE')throw new Error('TEST budget rollback');return original.call(this,tx,a);};
  try{assert.equal((await approvePlan(p1)).status,500);}finally{FoundationStore.prototype.appendAudit=original;}
  assert.equal((await owner.query('SELECT 1 FROM wallet.paid_correction_budget_approval WHERE plan_id=$1',[p1])).rowCount,0);
  const race=await Promise.all([approvePlan(p1),approvePlan(p2)]);assert.deepEqual(race.map(r=>r.status).sort(),[200,422],JSON.stringify(race.map(r=>r.body)));
  const won=race[0].status===200?p1:p2,lost=won===p1?p2:p1;assert.equal((await approvePlan(won)).status,200);
  const released=await post(`admin/finance/result-correction-plans/${won}/release`,{},correctionChecker);assert.equal(released.status,200,JSON.stringify(released.body));assert.equal(released.body.data.execution_allowed,false);assert.equal((await approvePlan(won)).status,409);assert.equal((await approvePlan(lost)).status,200);
  await assert.rejects(owner.query("UPDATE wallet.paid_correction_plan SET amount_v=1 WHERE id=$1",[lost]),/immutable/);
  assert.equal((await owner.query('SELECT count(*)::int n FROM wallet.ledger_transaction')).rows[0].n,count);assert.equal((await owner.query('SELECT 1 FROM tournament.result_correction WHERE match_id=$1',[id])).rowCount,0);assert.equal((await post(`admin/tournaments/result-corrections/${proposal}/approve`,{},correctionChecker)).status,422);
  paidBudget.activePlan=lost;
 });
 await run('CCR046 paid correction journals, competitive facts, lifecycle and financial revision roll back atomically then retry once',async()=>{
  const {paid,id,activePlan,right}=paidBudget,path=`admin/finance/result-correction-plans/${activePlan}/execute`,key=randomUUID();
  delete process.env.LOCAL_PAID_CORRECTION_EXECUTION;assert.equal((await post(path,{},correctionChecker,key)).status,422);
  process.env.LOCAL_PAID_CORRECTION_EXECUTION='true';
  try{
   const before=(await owner.query('SELECT count(*)::int n FROM wallet.ledger_transaction')).rows[0].n,original=(await owner.query('SELECT proof_hash FROM wallet.sandbox_financial_finality WHERE instance_id=$1',[paid.instance])).rows[0].proof_hash;
   const audit=FoundationStore.prototype.appendAudit;FoundationStore.prototype.appendAudit=async function(tx,a){if(a.action==='PAID_CORRECTION_EXECUTED')throw new Error('TEST paid execution rollback');return audit.call(this,tx,a);};
   try{assert.equal((await post(path,{},correctionChecker,key)).status,500);}finally{FoundationStore.prototype.appendAudit=audit;}
   assert.equal((await owner.query('SELECT count(*)::int n FROM wallet.ledger_transaction')).rows[0].n,before);assert.equal((await owner.query('SELECT 1 FROM tournament.result_correction WHERE match_id=$1',[id])).rowCount,0);assert.equal((await owner.query('SELECT 1 FROM wallet.paid_correction_execution WHERE instance_id=$1',[paid.instance])).rowCount,0);
   const rows=await Promise.all([post(path,{},correctionChecker,key),post(path,{},correctionChecker)]);for(const row of rows){assert.equal(row.status,200,JSON.stringify(row.body));assert.equal(row.body.data.compensation_v,'8');assert.equal(row.body.data.original_proof_hash,original);assert.notEqual(row.body.data.proof_hash,original);}assert.deepEqual(rows[0].body.data,rows[1].body.data);
   assert.equal((await owner.query('SELECT count(*)::int n FROM wallet.ledger_transaction')).rows[0].n,before+1);assert.equal((await owner.query('SELECT proof_hash FROM wallet.sandbox_financial_finality WHERE instance_id=$1',[paid.instance])).rows[0].proof_hash,original);
   const rec=await post(`admin/wallet/sandbox/tournaments/${paid.instance}/reconcile`,{},maker);assert.equal(rec.status,200,JSON.stringify(rec.body));assert.equal(rec.body.data.financially_final,true);assert.equal(rec.body.data.balances.PLATFORM,'4');assert.equal(rec.body.data.proof_hash,rows[0].body.data.proof_hash);
   assert.equal((await life(paid,'complete')).status,200);assert.equal((await post(`admin/finance/result-correction-plans/${activePlan}/release`,{},correctionChecker)).status,409);
   const profile=await http.get('/api/v1/users/me/competitive-results').set('Authorization',right.authorization);assert.equal(profile.status,200);assert.equal(profile.body.data.items.find(r=>r.mode_id===paid.mode).wins,'1');
  }finally{delete process.env.LOCAL_PAID_CORRECTION_EXECUTION;}
 });
}
