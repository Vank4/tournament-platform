import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {ExceptionCaseService} from '../apps/api/src/modules/moderation/infrastructure/exception-case-service.ts';
import {FoundationStore} from '../apps/api/src/infrastructure/persistence/foundation-store.ts';
export async function exceptionCaseCases({run,owner,app,actor,subject,outsider,review,instance,http,post}){
 const service=app.get(ExceptionCaseService),correlation=randomUUID(),privateNote='TEST_CASE_PRIVATE_'+randomUUID();
 const maker=await actor({staff:true,funds:false}),checker=await actor({staff:true,funds:false});
 for(const p of [maker,checker])await owner.query("UPDATE identity.local_staff SET capabilities=array_append(capabilities,'MODERATION') WHERE user_id=$1",[p.id]);
 let c,proposal;
 await run('CCR029 actual confirmed EXCUSED source supports owned appeal without fake PUSH/PF, proxy or public evidence leak',async()=>{
  await assert.rejects(service.open(outsider.authorization,review.id,privateNote,randomUUID(),correlation),{status:403});
  const key=randomUUID(),rows=await Promise.all([service.open(subject.authorization,review.id,privateNote,key,correlation),service.open(subject.authorization,review.id,privateNote,key,correlation)]);assert.deepEqual(rows[0],rows[1]);c=rows[0];assert.equal(c.revision,'1');assert.equal(c.closed,false);
  assert.equal((await owner.query("SELECT 1 FROM moderation.exception_case WHERE review_id=$1 AND kind='APPEAL'",[review.id])).rowCount,1);
  await assert.rejects(service.read(outsider.authorization,c.case_id,correlation),{status:403});assert.equal((await service.read(subject.authorization,c.case_id,correlation)).evidence[0].statement,privateNote);
  const generic=(await owner.query("SELECT metadata data FROM audit.audit_log WHERE resource_type='EXCEPTION_CASE' UNION ALL SELECT payload FROM infra.outbox_event WHERE aggregate_type='EXCEPTION_CASE'")).rows;assert.equal(JSON.stringify(generic).includes(privateNote),false);
 });
 await run('CCR029 evidence CAS, source-bound proposal and independent reviewer prohibit stale/self approval',async()=>{
  const rows=await Promise.allSettled([1,2].map(n=>service.evidence(subject.authorization,c.case_id,{expected_revision:'1',statement:'Private supporting statement '+n},randomUUID(),correlation)));assert.equal(rows.filter(r=>r.status==='fulfilled').length,1);assert.equal(rows.filter(r=>r.status==='rejected').length,1);c=rows.find(r=>r.status==='fulfilled').value;
  const stale=await service.propose(maker.authorization,c.case_id,{expected_revision:c.revision,action:'UPHOLD'},randomUUID(),correlation);c=await service.evidence(subject.authorization,c.case_id,{expected_revision:stale.revision,statement:'Further evidence, not provider delivery.'},randomUUID(),correlation);
  await assert.rejects(service.approve(checker.authorization,stale.proposal_id,randomUUID(),correlation),{code:'EXCEPTION_CASE_CONFLICT'});
  await assert.rejects(service.propose(maker.authorization,c.case_id,{expected_revision:c.revision,action:'WAIVE_ADDITIONAL_OBLIGATION'},randomUUID(),correlation),{code:'EXCEPTION_APPEAL_REQUIRED'});
  proposal=await service.propose(maker.authorization,c.case_id,{expected_revision:c.revision,action:'UPHOLD'},randomUUID(),correlation);
  await assert.rejects(service.approve(maker.authorization,proposal.proposal_id,randomUUID(),correlation),{status:403});
 });
 await run('CCR029 PostgreSQL approval rolls back resolution/key/audit, then concurrent retry resolves once without money/results',async()=>{
  const original=FoundationStore.prototype.appendAudit,key=randomUUID();FoundationStore.prototype.appendAudit=async function(tx,a){if(a.action==='EXCEPTION_RESOLUTION_APPROVED')throw new Error('TEST_CASE_APPROVAL_ROLLBACK');return original.call(this,tx,a);};
  try{await assert.rejects(service.approve(checker.authorization,proposal.proposal_id,key,correlation),/TEST_CASE_APPROVAL_ROLLBACK/);}finally{FoundationStore.prototype.appendAudit=original;}
  assert.equal((await owner.query('SELECT 1 FROM moderation.exception_case_resolution WHERE case_id=$1',[c.case_id])).rowCount,0);
  const rows=await Promise.all([service.approve(checker.authorization,proposal.proposal_id,key,correlation),service.approve(checker.authorization,proposal.proposal_id,randomUUID(),correlation)]);assert.deepEqual(rows[0],rows[1]);assert.equal(rows[0].effect,'APPLIED');assert.equal(rows[0].source_id,null);
  assert.equal((await service.read(subject.authorization,c.case_id,correlation)).closed,true);await assert.rejects(service.evidence(subject.authorization,c.case_id,{expected_revision:String(rows[0].revision),statement:'Cannot edit closed evidence'},randomUUID(),correlation),{code:'EXCEPTION_CASE_CONFLICT'});
  assert.equal((await owner.query('SELECT 1 FROM wallet.penalty_obligation WHERE instance_id=$1',[instance])).rowCount,0);assert.equal((await owner.query('SELECT 1 FROM wallet.exception_execution WHERE instance_id=$1',[instance])).rowCount,0);assert.equal((await owner.query('SELECT 1 FROM tournament.match WHERE tournament_instance_id=$1',[instance])).rowCount,0);
  assert.equal((await owner.query('SELECT 1 FROM moderation.obligation_waiver_evidence WHERE appeal_id=$1',[c.case_id])).rowCount,0);await assert.rejects(owner.query("UPDATE moderation.exception_case_evidence SET statement='rewritten' WHERE case_id=$1",[c.case_id]),/immutable/);
 });
 await run('CCR032 HTTP exposes the same private case authority, strict bodies and closed evidence guards',async()=>{
  const path=`/api/v1/exception-cases/${c.case_id}`,view=await http.get(path).set('Authorization',subject.authorization);assert.equal(view.status,200);assert.equal(view.headers['cache-control'],'no-store');assert.equal(view.body.data.closed,true);assert.ok(view.body.data.evidence.some(e=>e.statement===privateNote));
  assert.equal((await http.get(path)).status,401);assert.equal((await http.get(path).set('Authorization',outsider.authorization)).status,403);
  assert.equal((await post(`users/me/absence-reviews/${review}/appeal`,{statement:'forged owner',user_id:subject.id},outsider)).status,400);
  assert.equal((await post(`exception-cases/${c.case_id}/evidence`,{expected_revision:view.body.data.revision,statement:'Closed case cannot be rewritten'},subject)).status,409);
  assert.equal((await post(`admin/moderation/exception-proposals/${proposal.proposal_id}/approve`,{amount_v:'1'},checker)).status,400);
 });
 await run('CCR035 staff triage is redacted; private evidence pagination remains owner/source-authorized',async()=>{
  const queue='/api/v1/admin/moderation/exception-cases',history=`/api/v1/exception-cases/${c.case_id}/evidence`;
  assert.equal((await http.get(queue).set('Authorization',subject.authorization)).status,403);
  const listing=await http.get(queue+'?state=CLOSED&limit=100').set('Authorization',checker.authorization);assert.equal(listing.status,200,JSON.stringify(listing.body));assert.equal(listing.headers['cache-control'],'no-store');assert.ok(listing.body.data.items.some(x=>x.id===c.case_id));assert.equal(JSON.stringify(listing.body).includes(privateNote),false);
  assert.equal((await http.get(queue+'?user_id='+subject.id).set('Authorization',checker.authorization)).status,400);
  assert.equal((await http.get(history).set('Authorization',outsider.authorization)).status,403);
  const first=await http.get(history+'?limit=1').set('Authorization',subject.authorization);assert.equal(first.status,200);assert.equal(first.body.data.items[0].statement,privateNote);assert.equal(first.body.data.has_more,true);
  const second=await http.get(history+'?limit=100&after='+first.body.data.next_after).set('Authorization',checker.authorization);assert.equal(second.status,200);assert.ok(second.body.data.items.every(x=>x.sequence>first.body.data.next_after));assert.equal(second.body.data.has_more,false);assert.equal(second.body.data.next_after,null);
  for(const query of ['after=-1','after=1.5','limit=101','limit=1&limit=2','actor_id='+subject.id])assert.equal((await http.get(history+'?'+query).set('Authorization',subject.authorization)).status,400);
 });
 await run('CCR036 finance adapter cannot create a refund from EXCUSED appeal, missing finality or injected amount',async()=>{
  const path=`admin/finance/exception-cases/${c.case_id}/compensation-plan`;
  assert.equal((await post(path,{},subject)).status,403);
  assert.equal((await post(path,{refund_v:'100'},checker)).status,400);
  const denied=await post(path,{},checker);assert.equal(denied.status,422,JSON.stringify(denied.body));
  assert.equal((await owner.query('SELECT count(*)::int n FROM wallet.post_compensation_plan WHERE case_id=$1',[c.case_id])).rows[0].n,0);
  assert.equal((await owner.query('SELECT count(*)::int n FROM wallet.post_compensation_execution WHERE instance_id=$1',[instance])).rows[0].n,0);
  await assert.rejects(owner.query("SELECT wallet.read_post_compensation_source($1)",[c.case_id]),/Resolved independent post-execution waiver/);
  assert.equal((await post('admin/leaderboards',{},subject)).status,403);
  assert.equal((await post(`admin/leaderboards/${randomUUID()}/rebuild`,{},subject)).status,403);
 });
}
