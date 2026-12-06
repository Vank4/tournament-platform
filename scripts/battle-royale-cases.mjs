import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {FoundationStore} from '../apps/api/src/infrastructure/persistence/foundation-store.ts';
import {FinalResultEffectsService} from '../apps/api/src/modules/tournament/application/final-result-effects-service.ts';
export async function battleRoyaleCases({app,run,owner,http,post,actor,queue,draft,approve,publish,accept,create,life,waitDue,maker,b,c}){
 const q=await queue({fee:'0',size:1,deadlineSeconds:5});await owner.query("UPDATE tournament.tournament_template SET format='BATTLE_ROYALE' WHERE id=$1",[q.template]);
 q.source.battle_royale_policy={policy_version:'test-br-only',entry_count:2,scoring:'POINTS',rank_points:[12,6],kill_points:2,max_kills:100,penalty_rules:[{code:'TEST_DEDUCTION',points:4,max_count:1}],tie_break:['TOTAL_POINTS_DESC','KILLS_DESC','PLACEMENT_ASC'],dispute_seconds:1,review_required:true};
 await publish(await approve(await draft(q)));for(const who of [b,c]){await accept(q,who);await create(q,who);}assert.equal((await life(q,'approve')).status,200);await waitDue(q);assert.equal((await life(q,'final-lock')).status,200);
 const entries=(await owner.query('SELECT id FROM tournament.competition_entry WHERE tournament_instance_id=$1 ORDER BY entry_number',[q.instance])).rows;
 const operator=await actor({funds:false}),checker=await actor({staff:true,funds:false}),match=randomUUID();await owner.query("UPDATE identity.local_staff SET capabilities=array_append(capabilities,'MODERATION') WHERE user_id=$1",[checker.id]);
 await owner.query("INSERT INTO operation.operator_profile(user_id,status) VALUES ($1,'ACTIVE')",[operator.id]);await owner.query("INSERT INTO operation.operator_assignment(id,tournament_instance_id,operator_user_id,state) VALUES ($1,$2,$3,'ACTIVE')",[randomUUID(),q.instance,operator.id]);
 // TEST-only simulated session participants; scoring/review/finalization below use real authenticated commands.
 await owner.query("UPDATE tournament.tournament_instance SET status='IN_PROGRESS' WHERE id=$1",[q.instance]);await owner.query("INSERT INTO tournament.match(id,tournament_instance_id,match_no,round,round_name,state) VALUES($1,$2,1,1,'BR lobby','IN_PROGRESS')",[match,q.instance]);
 for(const [i,e]of entries.entries())await owner.query('INSERT INTO tournament.match_participant(id,match_id,slot,entry_id) VALUES($1,$2,$3,$4)',[randomUUID(),match,String(i+1),e.id]);
 const path=`tournaments/matches/${match}/br-placements`,get=who=>http.get('/api/v1/'+path).set('Authorization',who.authorization),rows=entries.map((e,i)=>({entry_id:e.id,placement:i+1,kills:i===0?0:3,penalties:[]}));let receipt;
 await run('CCR031 original reviewed BR policy survives publication; draft rejects forged actor, totals and incomplete permutation',async()=>{
  const view=await get(operator);assert.equal(view.status,200,JSON.stringify(view.body));assert.equal(view.body.data.scoringReady,true);assert.equal(view.body.data.revision,'0');
  const body={expected_revision:'0',placements:rows,evidence_statement:'TEST private human review evidence, no provider claim.'};
  assert.equal((await post(path,body,b)).status,403);for(const placements of [rows.slice(0,1),[rows[0],rows[0]],[{...rows[0],totalPoints:999},rows[1]],[{...rows[0],kills:101},rows[1]]])assert.equal((await post(path,{...body,placements},operator)).status,400);
  const key=randomUUID(),r=await post(path,body,operator,key);assert.equal(r.status,200,JSON.stringify(r.body));receipt=r.body.data;assert.equal(receipt.computed[0].entry_id,entries[1].id);assert.deepEqual((await post(path,body,operator,key)).body.data,receipt);assert.equal((await post(path,body,operator)).status,409);
 });
 await run('CCR031 BR Audit failure rolls back draft; CAS race wins once and old submission cannot finalize a correction',async()=>{
  const input={expected_revision:'1',placements:rows,evidence_statement:'TEST further private review'},key=randomUUID(),old=FoundationStore.prototype.appendAudit;
  FoundationStore.prototype.appendAudit=async function(tx,a){if(a.action==='BR_RESULT_DRAFT')throw new Error('TEST BR rollback');return old.call(this,tx,a);};try{assert.equal((await post(path,input,operator,key)).status,500);}finally{FoundationStore.prototype.appendAudit=old;}
  assert.equal((await get(operator)).body.data.revision,'1');const r=await Promise.all([post(path,input,operator,key),post(path,input,operator)]);assert.deepEqual(r.map(r=>r.status).sort(),[200,409]);receipt=r.find(r=>r.status===200).body.data;
  assert.equal((await post(path+'/submit',{expected_revision:'1'},operator)).status,409);assert.equal((await post(path+'/submit',{expected_revision:receipt.revision},operator)).status,200);
 });
 await run('CCR031 independent review starts original server deadline; unresolved disputes prevent FINAL',async()=>{
  const review=`admin/tournaments/matches/${match}/br-placements/review`,final=`admin/tournaments/matches/${match}/br-placements/finalize`;
  assert.equal((await post(review,{expected_revision:receipt.revision,evidence_statement:'Self approval'},operator)).status,403);
  assert.equal((await post(final,{},maker)).status,422);const r=await post(review,{expected_revision:receipt.revision,evidence_statement:'TEST independent check of submitted standings'},checker);assert.equal(r.status,200,JSON.stringify(r.body));assert.ok(r.body.data.dispute_closes_at);
  assert.equal((await post(final,{winner_entry_id:entries[0].id},maker)).status,400);assert.equal((await post(final,{},maker)).status,422);
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,Date.parse(r.body.data.dispute_closes_at)-Date.now()+30)));
  const dispute=randomUUID();await owner.query("INSERT INTO tournament.match_dispute(id,match_id,disputant_user_id,disputant_entry_id,reason) VALUES($1,$2,$3,$4,'TEST pending dispute')",[dispute,match,b.id,entries[0].id]);assert.equal((await post(final,{},maker)).status,422);await owner.query("UPDATE tournament.match_dispute SET status='RESOLVED' WHERE id=$1",[dispute]);
  const old=FoundationStore.prototype.appendOutbox,key=randomUUID();FoundationStore.prototype.appendOutbox=async function(tx,e){if(e.eventType==='BATTLE_ROYALE_RESULT_CHANGED'&&e.payload.stage==='FINAL')throw new Error('TEST BR final rollback');return old.call(this,tx,e);};try{assert.equal((await post(final,{},maker,key)).status,500);}finally{FoundationStore.prototype.appendOutbox=old;}
  assert.equal((await owner.query('SELECT 1 FROM tournament.br_final WHERE match_id=$1',[match])).rowCount,0);
  const result=await Promise.all([post(final,{},maker,key),post(final,{},maker)]);assert.deepEqual(result.map(r=>r.status),[200,200]);assert.equal((await get(operator)).body.data.state,'FINAL');
  assert.equal((await post(path,{expected_revision:receipt.revision,placements:rows,evidence_statement:'Cannot change final'},operator)).status,409);
  assert.equal((await owner.query("SELECT 1 FROM infra.command_job WHERE command='FINAL_RESULT_EFFECTS' AND scope_id=$1",[match])).rowCount,1);assert.equal((await owner.query('SELECT 1 FROM tournament.match_result WHERE match_id=$1',[match])).rowCount,0);
  const generic=(await owner.query("SELECT metadata AS body FROM audit.audit_log WHERE resource_type='BATTLE_ROYALE_RESULT' UNION ALL SELECT payload FROM infra.outbox_event WHERE aggregate_type='BATTLE_ROYALE_RESULT'")).rows;assert.equal(JSON.stringify(generic).includes('TEST private human'),false);
 });
 await run('CCR033 BR FINAL effects roll back atomically, replay once and never create played wins',async()=>{
  const effects=app.get(FinalResultEffectsService),old=FoundationStore.prototype.appendAudit;
  FoundationStore.prototype.appendAudit=async function(tx,a){if(a.action==='CANONICAL_FINAL_RESULT_APPLIED')throw new Error('TEST effects rollback');return old.call(this,tx,a);};
  try{await assert.rejects(effects.consume(match),/TEST effects rollback/);}finally{FoundationStore.prototype.appendAudit=old;}
  assert.equal((await owner.query('SELECT 1 FROM tournament.final_result_effect WHERE match_id=$1',[match])).rowCount,0);
  assert.equal((await owner.query('SELECT 1 FROM engagement.canonical_result_fact WHERE match_id=$1',[match])).rowCount,0);
  const results=await Promise.all([effects.consume(match),effects.consume(match)]);assert.deepEqual(results[0],results[1]);assert.equal(results[0].bracket_advanced,false);
  const facts=(await owner.query('SELECT played,wins,losses,br_sessions FROM engagement.canonical_result_fact WHERE match_id=$1',[match])).rows;
  assert.equal(facts.length,2);for(const f of facts)assert.deepEqual(f,{played:0,wins:0,losses:0,br_sessions:1});
  await assert.rejects(owner.query('UPDATE tournament.match_participant SET entry_id=NULL WHERE match_id=$1',[match]),/immutable/);
  const finalize=await life(q,'finalize');assert.equal(finalize.status,200,JSON.stringify(finalize.body));
  const complete=await life(q,'complete');assert.equal(complete.status,200,JSON.stringify(complete.body));
 });
 return {instance:q.instance,match};
}
