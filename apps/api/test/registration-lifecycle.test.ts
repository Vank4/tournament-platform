import assert from 'node:assert/strict';
import test from 'node:test';
import {RegistrationLifecycle} from '../src/modules/tournament/infrastructure/registration-lifecycle.js';
import {TournamentFinancialFinalityPort} from '../src/modules/wallet/application/tournament-financial-finality-port.js';

// Pure read-adapter fixture. Real transaction/race/permissions coverage lives in the isolated PG suite.
function bracket(){
  const old=new Date(Date.now()-60000);
  const rows=[['m1','m3','e1','e2'],['m2','m3','e3','e4'],['m3',null,'e1','e3']].map(([id,next,winner,loser])=>({id,next_match_id:next,winner_entry_id:winner,loser_entry_id:loser,state:'FINAL',status:'FINAL',dispute_closes_at:old,finalized_at:old,result_id:'r'+id,score_a:1,score_b:0,decided_by:'MUTUAL_SUBMISSION'}));
  const participants:Record<string,Array<{entry_id:string;slot:string}>>={m1:[{entry_id:'e1',slot:'A'},{entry_id:'e2',slot:'B'}],m2:[{entry_id:'e3',slot:'A'},{entry_id:'e4',slot:'B'}],m3:[{entry_id:'e1',slot:'A'},{entry_id:'e3',slot:'B'}]};
  const fixture={rows,participants,disputes:false,reviewedHead:false,effectsMissing:false};
  const tx={query:async(sql:string,params:unknown[]=[])=>{
    if(sql.includes('SELECT clock_timestamp()'))return {rows:[{now:new Date()}]};
    if(sql.includes("document ? 'head_to_head'"))return {rowCount:fixture.reviewedHead?1:0};
    if(sql.includes('NOT EXISTS(SELECT 1 FROM tournament.final_result_effect'))return {rowCount:fixture.effectsMissing?1:0};
    if(sql.includes('FROM tournament.match m'))return {rows:fixture.rows};
    if(sql.includes('FROM tournament.match_dispute'))return {rowCount:fixture.disputes?1:0};
    if(sql.includes('count(*)'))return {rows:[{n:fixture.participants[String(params[0])]!.length}]};
    if(sql.includes('FROM tournament.match_participant p'))return {rows:fixture.participants[String(params[0])]};
    if(sql.includes('FROM tournament.competition_entry'))return {rows:['e1','e2','e3','e4'].map(id=>({id}))};
    throw new Error('Unexpected query');
  }};
  const service=new RegistrationLifecycle(...Array(12).fill({}) as [any,any,any,any,any,any,any,any,any,any,any,any]);
  return {...fixture,fixture,run:(capacity=4,format='SINGLE_ELIMINATION')=>(service as any).resultFinalityWithin(tx,'instance',capacity,format)};
}
test('Canonical finality hashes a balanced FINAL bracket deterministically',async()=>{
  const b=bracket(),hash=await b.run();assert.match(hash,/^[a-f0-9]{64}$/);assert.equal(await b.run(),hash);
  b.rows[0]!.score_a=2;assert.notEqual(await b.run(),hash);
});
test('Finality rejects legacy completion, provisional/reversed results and missing/unexpired disputes',async()=>{
  for(const [field,value] of [['state','COMPLETED'],['status','PROVISIONAL'],['status','REVERSED'],['dispute_closes_at',null],['dispute_closes_at',new Date(Date.now()+60000)],['finalized_at',null]] as const){
    const b=bracket();(b.rows[0] as any)[field]=value;await assert.rejects(b.run(),{code:'LIFECYCLE_TRANSITION_INVALID'});
  }
  const b=bracket();b.fixture.disputes=true;await assert.rejects(b.run(),{code:'LIFECYCLE_TRANSITION_INVALID'});
});
test('Finality rejects cycles, false advancement, duplicate leaves and fabricated scores',async()=>{
  const cycle=bracket();cycle.rows[0]!.next_match_id='m1';await assert.rejects(cycle.run(),{code:'LIFECYCLE_TRANSITION_INVALID'});
  const advance=bracket();advance.participants.m3![0]!.entry_id='e2';advance.rows[2]!.winner_entry_id='e2';await assert.rejects(advance.run(),{code:'LIFECYCLE_TRANSITION_INVALID'});
  const duplicate=bracket();duplicate.participants.m2![1]!.entry_id='e2';duplicate.rows[1]!.loser_entry_id='e2';await assert.rejects(duplicate.run(),{code:'LIFECYCLE_TRANSITION_INVALID'});
  const score=bracket();score.rows[0]!.score_a=0;await assert.rejects(score.run(),{code:'LIFECYCLE_TRANSITION_INVALID'});
  const extra=bracket();extra.participants.m1!.push({entry_id:'e3',slot:'C'});await assert.rejects(extra.run(),{code:'LIFECYCLE_TRANSITION_INVALID'});
});
test('Unsupported formats/capacity cannot silently get single-elimination finality',async()=>{
  const b=bracket();for(const [n,f] of [[4,'SWISS'],[4,'FREE_FOR_ALL'],[3,'SINGLE_ELIMINATION'],[256,'SINGLE_ELIMINATION']] as const)await assert.rejects(b.run(n,f),{code:'CANONICAL_SOURCE_REQUIRED'});
});

test('Reviewed head terms require consumed FINAL effect proofs before completion',async()=>{
  const b=bracket();b.fixture.reviewedHead=true;b.fixture.effectsMissing=true;
  await assert.rejects(b.run(),{code:'CANONICAL_SOURCE_REQUIRED'});
  b.fixture.effectsMissing=false;assert.match(await b.run(),/^[a-f0-9]{64}$/);
});
test('Wallet finality never trusts legacy SETTLED flags for paid completion',async()=>{
  const port=new TournamentFinancialFinalityPort({} as any);let queries=0;
  const tx={query:async()=>{queries++;return {rowCount:0,rows:[]};}} as any;
  await assert.rejects(port.assertWithin(tx,'instance','queue','20'),{code:'FINANCIAL_FINALITY_REQUIRED'});assert.equal(queries,0);
  await port.assertWithin(tx,'instance','queue','0');assert.ok(queries>0);
  await assert.rejects(port.assertWithin({query:async()=>({rowCount:1})} as any,'instance','queue','0'),{code:'FINANCIAL_FINALITY_REQUIRED'});
});
