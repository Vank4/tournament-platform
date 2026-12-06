import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {canonicalWalkoverPlan,noShowOutcomePolicy,type WalkoverEntry} from '../src/modules/tournament/domain/canonical-walkover.js';
import {NoShowOutcomeService} from '../src/modules/tournament/infrastructure/no-show-outcome-service.js';
import {NoShowOutcomeSource} from '../src/modules/tournament/application/no-show-outcome-source.js';
import {registrationTermsHash} from '../src/modules/tournament/application/registration-terms-hash.js';

function entries():WalkoverEntry[]{return [0,1].map(e=>({entry_id:'entry-'+e,team_id:'team-'+e,members:[0,1].map(n=>({roster_id:`r${e}${n}`,user_id:`u${e}${n}`,snapshot_id:`s${e}${n}`,hold_id:null,checked_in:e===0||n===0,review_id:e===1&&n===1?'review':null,classification:e===1&&n===1?'PLAYER_FAULT':null,confirmed:e===1&&n===1,proof_valid:e===1&&n===1}))}));}
test('Canonical outcome policy is explicit fixed scope, never arbitrary format/roster overrides',()=>{const p={policy_version:'v1',scope:'TWO_ENTRY_FINAL',required_players:'FULL_ROSTER'};assert.deepEqual(noShowOutcomePolicy(p),p);for(const extra of [{scope:'ANY_BRACKET'},{required_players:1},{winner:'client'},{policy_version:'v\n1'}])assert.throws(()=>noShowOutcomePolicy({...p,...extra}));});
test('Synthetic verified two-entry source derives winner/loser and nonplayed placement, not a runtime grant',()=>{const p=canonicalWalkoverPlan(entries(),2);assert.equal(p.winner_entry_id,'entry-0');assert.equal(p.loser_entry_id,'entry-1');assert.deepEqual(p.responsible,[{roster_id:'r11',review_id:'review'}]);assert.equal(p.played_match,false);assert.equal(p.add_match_win,false);assert.equal(p.add_win_streak,false);});
test('Canonical planning rejects missing proof, exempt/unresolved classification, partial opponents and forged duplicate identities',()=>{
 for(const change of [(e:WalkoverEntry[])=>{e[1]!.members[1]!.proof_valid=false;},(e:WalkoverEntry[])=>{e[1]!.members[1]!.classification='EXCUSED';},(e:WalkoverEntry[])=>{e[0]!.members[0]!.checked_in=false;},(e:WalkoverEntry[])=>{e[1]!.members[1]!.user_id=e[0]!.members[0]!.user_id;},(e:WalkoverEntry[])=>{e[1]!.members[1]!.snapshot_id=e[0]!.members[0]!.snapshot_id;},(e:WalkoverEntry[])=>{e[1]!.members[1]!.review_id=null;}]){const e=entries();change(e);assert.throws(()=>canonicalWalkoverPlan(e,2));}
 assert.throws(()=>canonicalWalkoverPlan(entries().slice(0,1),2));assert.throws(()=>canonicalWalkoverPlan(entries(),3));
});
function commandFixture(){
 const instance=randomUUID(),data={source:{instance_id:instance,terms_id:randomUUID(),entries:entries(),plan:canonicalWalkoverPlan(entries(),2)},source_hash:'a'.repeat(64)},state={row:null as any,writes:0,audits:0,events:0};
 const tx={query:async(sql:string,params:any[])=>{if(sql.startsWith('SELECT source_hash,receipt'))return {rows:state.row?[state.row]:[]};if(sql.startsWith('SELECT captured_at'))return {rows:[{captured_at:new Date(),game_id:randomUUID()}]};if(sql.startsWith('INSERT INTO tournament.no_show_outcome')){state.writes++;state.row={source_hash:params[6],receipt:params[7]};return {rows:[]};}throw new Error('Unexpected query');}};
 const store={executeOnceWithin:async(_tx:any,_input:any,work:()=>any)=>work(),appendAudit:async()=>{state.audits++;},appendOutbox:async()=>{state.events++;}};
 const auth={withSessionActor:async(_a:any,work:any)=>work(tx,'operator',store),withSessionActors:async(_a:any,_u:any,work:any)=>work(tx,'operator',store),requireVerifiedActiveActor:async()=>{},limit:async()=>{}};
 const source={discoverWithin:async()=>entries().flatMap(e=>e.members.map(m=>m.user_id)).sort(),factsWithin:async()=>data};
 const service=new NoShowOutcomeService(auth as any,source as any,{allowedLockedWithin:async()=>true} as any,{blockedWithin:async()=>false} as any,{assertWithin:async()=>{}} as any);
 return {instance,state,service,data};
}
test('Application wiring writes one private source + redacted Audit/event; new-key retry is a source-bound no-op (unit adapter only)',async()=>{
 const f=commandFixture(),a=await f.service.record('session',f.instance,{},randomUUID(),randomUUID()),b=await f.service.record('session',f.instance,{},randomUUID(),randomUUID());assert.deepEqual(a,b);assert.equal(f.state.writes,1);assert.equal(f.state.audits,1);assert.equal(f.state.events,1);assert.equal(a.financial_effects_authorized,false);
 f.state.row.source_hash='b'.repeat(64);await assert.rejects(f.service.record('session',f.instance,{},randomUUID(),randomUUID()),{code:'NO_SHOW_OUTCOME_CONFLICT'});
});
test('Outcome command rejects client winner/penalty/clock rather than accepting a preview as capability',async()=>{const f=commandFixture();for(const body of [{winner_entry_id:'entry-0'},{amount_v:'1'},{occurred_at:new Date().toISOString()},{confirmed:true}])await assert.rejects(f.service.record('session',f.instance,body,randomUUID(),randomUUID()));assert.equal(f.state.writes,0);});
test('Wallet-facing source port refuses missing/rewritten/mismatched sealed sources (synthetic read adapter only)',async()=>{
 const port=new NoShowOutcomeSource({} as any,{} as any),source={instance_id:randomUUID(),plan:canonicalWalkoverPlan(entries(),2)},hash=registrationTermsHash(source);let row:any={id:randomUUID(),source,source_hash:hash,receipt:{financial_effects_authorized:false}};
 (port as any).factsWithin=async()=>({source,source_hash:hash});const tx={query:async()=>({rows:row?[row]:[]})};const sealed=await port.sealedWithin(tx as any,source.instance_id);assert.equal(sealed.source_hash,hash);
 row.source_hash='0'.repeat(64);await assert.rejects(port.sealedWithin(tx as any,source.instance_id),{code:'NO_SHOW_OUTCOME_CONFLICT'});row=null;await assert.rejects(port.sealedWithin(tx as any,source.instance_id),{code:'NO_SHOW_OUTCOME_NOT_READY'});
});
