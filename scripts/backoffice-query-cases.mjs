import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
export async function backofficeQueryCases({run,owner,http,actor,queue,maker,a}){
 const get=(path,who=maker)=>{const r=http.get('/api/v1/'+path);return who?r.set('Authorization',who.authorization):r;};
 const routes=['admin/tournaments/instances','admin/finance/ledger-entries','admin/operators','admin/dashboard/overview-metrics','operator/me/overview-kpis','operator/me/attention-queue','operator/me/assignments','operator/open-shifts',`tournaments/instances/${randomUUID()}/checkin-status`,`tournaments/matches/${randomUUID()}/br-placements`];
 const operator=await actor({funds:false}),q=await queue({fee:'0'}),other=await queue({fee:'0'}),assignment=randomUUID();
 await run('CCR044 season freezes are immutable and legacy check-in/finalize cannot invent DQ or finality',async()=>{
  await owner.query("UPDATE identity.local_staff SET capabilities=array_append(capabilities,'SEASON_MANAGEMENT') WHERE user_id=$1",[maker.id]);
  const season=randomUUID(),board=randomUUID(),game=(await owner.query('SELECT game_id FROM game.game_mode WHERE id=$1',[q.mode])).rows[0].game_id;
  await owner.query("INSERT INTO engagement.season(id,code,name,starts_at,ends_at) VALUES($1,$2,'TEST immutable ranking',clock_timestamp()-interval '1 day',clock_timestamp()+interval '1 day')",[season,'S_'+season]);
  await owner.query("INSERT INTO engagement.leaderboard_definition(id,season_id,board_key,display_name,game_id,participant_type,primary_metric) VALUES($1,$2,'test-wins','TEST Wins',$3,'PLAYER','MATCH_WINS')",[board,season,game]);
  const post=path=>http.post('/api/v1/'+path).set('Authorization',maker.authorization).send({});
  assert.equal((await post(`admin/seasons/${season}/activate`)).status,400);
  // TEST-only existing ACTIVE season configuration, not an activation/policy approval proof.
  await owner.query("UPDATE engagement.season SET status='ACTIVE' WHERE id=$1",[season]);assert.equal((await post(`admin/seasons/${season}/freeze`)).status,400);
  assert.equal((await post(`admin/seasons/${season}/close`)).status,200);assert.equal((await post(`admin/seasons/${season}/freeze`)).status,200);
  assert.equal((await post(`admin/leaderboards/${board}/rebuild`)).status,400);assert.equal((await post(`admin/seasons/${season}/activate`)).status,400);assert.equal((await post(`admin/seasons/${season}/finalize`)).status,422);
  await assert.rejects(owner.query("UPDATE engagement.leaderboard_snapshot SET entries='[]' WHERE season_id=$1",[season]),/immutable/);
  await assert.rejects(owner.query("INSERT INTO engagement.leaderboard_entry(id,leaderboard_id,subject_id,subject_name,rank) VALUES($1,$2,$3,'TEST forged frozen rank',1)",[randomUUID(),board,a.id]),/frozen/);
  assert.equal((await post(`admin/tournaments/instances/${q.instance}/finalize-check-in`)).status,422);
  assert.equal((await owner.query("SELECT 1 FROM tournament.competition_entry WHERE tournament_instance_id=$1 AND status='DISQUALIFIED'",[q.instance])).rowCount,0);
 });
 await run('CCR042 private legacy finance reads deny unrelated players and legacy cash commands remain source-gated',async()=>{
  for(const path of [`tournaments/instances/${q.instance}/settlement-summary`,`admin/tournaments/instances/${q.instance}/reconcile-fund`])assert.equal((await get(path,a)).status,403,path);
  for(const action of ['capture-revenue','finalize-settlement']){const r=await http.post(`/api/v1/admin/tournaments/instances/${q.instance}/${action}`).set('Authorization',maker.authorization).send({});assert.equal(r.status,422,JSON.stringify(r.body));assert.equal(r.body.error.code,'FINANCIAL_FINALITY_REQUIRED');}
  assert.equal((await owner.query('SELECT 1 FROM wallet.tournament_fund WHERE tournament_instance_id=$1',[q.instance])).rowCount,0);
 });
 await owner.query("INSERT INTO operation.operator_profile(user_id,status,trust_tier) VALUES ($1,'ACTIVE','QUALIFIED')",[operator.id]);
 await owner.query("UPDATE tournament.tournament_instance SET status='APPROVED' WHERE id=ANY($1::uuid[])",[[q.instance,other.instance]]);
 await owner.query("INSERT INTO operation.operator_assignment(id,tournament_instance_id,operator_user_id,state) VALUES ($1,$2,$3,'ACTIVE')",[assignment,q.instance,operator.id]);
 await run('CCR030 all ten queries require sessions and reject forged authority/pagination',async()=>{
  for(const route of routes)assert.equal((await get(route,null)).status,401,route);
  for(const route of routes.slice(0,4))assert.equal((await get(route,a)).status,403,route);
  for(const route of routes.slice(4,8))assert.equal((await get(route,a)).status,403,route);
  for(const path of ['operator/me/assignments?user_id='+operator.id,'admin/tournaments/instances?limit=101'])assert.equal((await get(path,operator)).status,400);
 });
 await run('CCR039 discovery and queue reads expose configured facts with decimal V and closed admission',async()=>{
  const discovery=await get('tournaments',null);assert.equal(discovery.status,200,JSON.stringify(discovery.body));const item=discovery.body.data.find(i=>i.id===q.instance);assert.ok(item);assert.equal(item.entryFee,'0');assert.equal(typeof item.prizePool,'string');assert.equal(item.canRegister,false);assert.equal(item.format,'SINGLE_ELIMINATION');
  assert.equal((await get('tournaments?user_id='+a.id,null)).status,400);
  assert.equal((await get(`queues/${q.id}/teams`,null)).status,401);
  const teams=await get(`queues/${q.id}/teams`,a);assert.equal(teams.status,200);assert.deepEqual(teams.body.data,[]);
  assert.equal((await get(`queues/${q.id}/teams?user_id=${a.id}`,a)).status,400);
  assert.equal((await get('queues/invalid-id/teams',a)).status,400);
 });
 await run('CCR030 instance and ledger pages preserve totals, stored facts and balanced decimal amounts',async()=>{
  const list=await get('admin/tournaments/instances?status=APPROVED&limit=100');assert.equal(list.status,200,JSON.stringify(list.body));assert.ok(list.body.data.items.some(i=>i.id===q.instance&&i.operators.some(o=>o.id===operator.id)));assert.equal(list.headers['cache-control'],'no-store');
  const one=await get('admin/tournaments/instances?status=ALL&limit=1');assert.equal(one.body.data.items.length,1);assert.ok(BigInt(one.body.data.total)>1n);
  const beyond=await get('admin/tournaments/instances?status=ALL&page=100000');assert.equal(beyond.body.data.items.length,0);assert.equal(beyond.body.data.total,one.body.data.total);
  assert.equal((await get('admin/tournaments/instances?status=FORGED')).status,400);
  const ledger=await get('admin/finance/ledger-entries?limit=100');assert.equal(ledger.status,200,JSON.stringify(ledger.body));assert.ok(ledger.body.data.items.length);
  for(const journal of ledger.body.data.items){const sum=lines=>lines.reduce((n,l)=>n+BigInt(l.amount),0n);assert.equal(sum(journal.debits),sum(journal.credits));assert.match(journal.requestHash,/^[a-f0-9]{64}$/);assert.equal(journal.status,'COMMITTED');}
  assert.equal((await get('admin/finance/ledger-entries?referenceType=NOT_A_PURPOSE')).body.data.total,'0');
 });
 await run('CCR030 directory and metrics require exact capabilities and fresh MFA; missing SLA is null',async()=>{
  const originalCapabilities=(await owner.query('SELECT capabilities FROM identity.local_staff WHERE user_id=$1',[maker.id])).rows[0].capabilities;
  try{
   await owner.query("UPDATE identity.local_staff SET capabilities=ARRAY['FINANCE','TOURNAMENT_OPERATIONS'] WHERE user_id=$1",[maker.id]);
   assert.equal((await get('admin/operators')).status,403);assert.equal((await get('admin/dashboard/overview-metrics')).status,403);
   await owner.query("UPDATE identity.local_staff SET capabilities=ARRAY['FINANCE','TOURNAMENT_OPERATIONS','MODERATION','OPERATOR_ASSIGNMENT'] WHERE user_id=$1",[maker.id]);
   const directory=await get('admin/operators?limit=100');assert.equal(directory.status,200,JSON.stringify(directory.body));const item=directory.body.data.items.find(i=>i.id===operator.id);assert.ok(item);assert.equal(item.reliabilityRate,null);assert.equal(item.ratingScore,null);assert.equal(JSON.stringify(item).includes('email'),false);
   const metrics=await get('admin/dashboard/overview-metrics');assert.equal(metrics.status,200,JSON.stringify(metrics.body));assert.ok(BigInt(metrics.body.data.kpiCounters.activeTournaments)>=2n);assert.deepEqual(metrics.body.data.hourlyEngagement,[]);
   await owner.query("UPDATE identity.local_staff_session SET verified_until=clock_timestamp()-interval '1 second' WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)",[maker.id]);assert.equal((await get('admin/finance/ledger-entries')).status,403);
  }finally{await owner.query('UPDATE identity.local_staff SET capabilities=$2 WHERE user_id=$1',[maker.id,originalCapabilities]);await owner.query("UPDATE identity.local_staff_session SET verified_until=clock_timestamp()+interval '10 minutes' WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)",[maker.id]);}
 });
 await run('CCR030 own shifts, attention and KPI stay scoped; open candidates do not grant eligibility',async()=>{
  const mine=await get('operator/me/assignments',operator);assert.equal(mine.status,200,JSON.stringify(mine.body));assert.deepEqual(mine.body.data.items.map(i=>i.id),[assignment]);
  const kpi=await get('operator/me/overview-kpis',operator);assert.equal(kpi.status,200,JSON.stringify(kpi.body));assert.equal(kpi.body.data.activeAssignments,'1');assert.equal(kpi.body.data.slaRate,null);
  const match=randomUUID();await owner.query("INSERT INTO tournament.match(id,tournament_instance_id,match_no,round,round_name,state) VALUES ($1,$2,1,1,'TEST round','READY')",[match,q.instance]);
  const attention=await get('operator/me/attention-queue',operator);assert.equal(attention.status,200,JSON.stringify(attention.body));assert.equal(attention.body.data.items[0].matchId,match);assert.equal(attention.body.data.items[0].kind,'LOBBY_REQUIRED');
  const version='query-'+randomUUID();await owner.query("INSERT INTO operation.assignment_policy(version,minimum_tier,minimum_reliability_bp,reliability_policy_version,require_identity,require_age,require_payout,allow_probation_manual_low_risk) VALUES ($1,'QUALIFIED',0,'v1',true,true,true,false)",[version]);
  for(const instance of [q.instance,other.instance])await owner.query("INSERT INTO operation.assignment_scope(instance_id,policy_version,rule_version,busy_start,busy_end,high_risk) VALUES ($1,$2,'test-rule',clock_timestamp(),clock_timestamp()+interval '1 hour',false)",[instance,version]);
  const shifts=await get('operator/open-shifts',operator);assert.equal(shifts.status,200,JSON.stringify(shifts.body));assert.ok(shifts.body.data.items.some(i=>i.id===other.instance));assert.equal(shifts.body.data.items.some(i=>i.id===q.instance),false);assert.ok(shifts.body.data.items.every(i=>i.canAccept===false&&i.eligibilityVerified===false));
  await owner.query("UPDATE operation.operator_profile SET status='SUSPENDED',version=version+1 WHERE user_id=$1",[operator.id]);assert.equal((await get('operator/me/assignments',operator)).status,403);await owner.query("UPDATE operation.operator_profile SET status='ACTIVE',version=version+1 WHERE user_id=$1",[operator.id]);
 });
 await run('CCR030 BR reads placements without invented kills, and rechecks assignment',async()=>{
  const match=(await owner.query('SELECT id FROM tournament.match WHERE tournament_instance_id=$1',[q.instance])).rows[0].id;
  assert.equal((await get(`tournaments/matches/${match}/br-placements`,operator)).status,400);await owner.query("UPDATE tournament.tournament_template SET format='BATTLE_ROYALE' WHERE id=$1",[q.template]);
  const entry=randomUUID();await owner.query("INSERT INTO tournament.competition_entry(id,tournament_instance_id,entry_number,participant_type,team_name,captain_user_id) VALUES ($1,$2,1,'TEAM','Query squad',$3)",[entry,q.instance,a.id]);await owner.query("INSERT INTO tournament.match_participant(id,match_id,slot,entry_id,placement,score) VALUES ($1,$2,'1',$3,1,42)",[randomUUID(),match,entry]);
  const br=await get(`tournaments/matches/${match}/br-placements`,operator);assert.equal(br.status,200,JSON.stringify(br.body));assert.equal(br.body.data.canSubmit,false);assert.equal(br.body.data.items[0].storedScore,42);assert.equal(br.body.data.items[0].kills,null);assert.equal(br.body.data.items[0].totalPoints,null);assert.equal((await get(`tournaments/matches/${match}/br-placements`,a)).status,403);
  await owner.query("UPDATE operation.operator_assignment SET state='REMOVED',revision=revision+1 WHERE id=$1",[assignment]);assert.equal((await get(`tournaments/matches/${match}/br-placements`,operator)).status,403);
 });
}
