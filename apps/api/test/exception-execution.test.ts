import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash,randomUUID} from 'node:crypto';
import {exceptionSettlementPlan,type ExceptionSource,type CompletedCommission} from '../src/modules/wallet/domain/exception-settlement.js';
import {exceptionJournals,reconcileExceptionExecution,type ExceptionAccounts,type JournalFact} from '../src/modules/wallet/domain/exception-journals.js';
import {walkoverPrizePlan} from '../src/modules/wallet/domain/walkover-prize-plan.js';
import {finalWalkoverEffects} from '../src/modules/tournament/application/final-walkover-port.js';
import {ExecuteExceptionSettlement,type ExceptionAuthority,type ExceptionExecutionTransactions,type ExceptionReceipt} from '../src/modules/wallet/application/execute-exception-settlement.js';
import {obligationCompensationPlan,type ObligationCompensationSource,type IndependentAppealDecision} from '../src/modules/wallet/domain/obligation-compensation.js';
import {ApplyObligationCompensation,type CompensationTransactions} from '../src/modules/wallet/application/apply-obligation-compensation.js';
import {walkoverAppealWindow,walkoverFinalityPolicy} from '../src/modules/tournament/domain/walkover-appeal-window.js';
import {queueTermsDocument} from '../src/modules/tournament/domain/queue-terms-document.js';
import {termsFixture} from './fixtures/registration-terms.js';
const hash=(v:unknown):string=>{const sort=(x:any):any=>Array.isArray(x)?x.map(sort):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sort(x[k])])):x;return createHash('sha256').update(JSON.stringify(sort(v))).digest('hex');};
function fixture(){
 const instance=randomUUID(),entries=[0,1].map(e=>({entry_id:randomUUID(),team_id:randomUUID(),members:[0,1].map(n=>({roster_id:randomUUID(),user_id:randomUUID(),snapshot_id:randomUUID(),hold_id:randomUUID(),checked_in:e===0||n===0,review_id:e===1&&n===1?randomUUID():null,classification:e===1&&n===1?'PLAYER_FAULT':null,confirmed:e===1&&n===1,proof_valid:true}))}));
 const source:ExceptionSource={instance_id:instance,queue_id:randomUUID(),terms_id:randomUUID(),terms_hash:'a'.repeat(64),no_show_policy:{policy_version:'ns-v1'},pricing:{fee_v:'10',roster_size:2,required_entries:2,expected_gross_v:'40',prize_v:'16',operator_v:'7',platform_v:'17'},entries,plan:{winner_entry_id:entries[0]!.entry_id,loser_entry_id:entries[1]!.entry_id,responsible:[{roster_id:entries[1]!.members[1]!.roster_id,review_id:entries[1]!.members[1]!.review_id!}],placements:entries.map((e,i)=>({entry_id:e.entry_id,position:i+1}))},exception_settlement:{policy_version:'future-v1',eligibility:'PRESENT_ONLY_EXCLUDE_RESPONSIBLE',split:'EQUAL_USER_ID_ASC'},settlement:{prize_positions:[{position_from:1,position_to:1,amount_v:'11'},{position_from:2,position_to:2,amount_v:'5'}]}};
 const commission:CompletedCommission={assignment_id:randomUUID(),user_id:randomUUID(),policy_version:'assignment-v1',state:'COMPLETED',completion_ref:randomUUID()},collection={base_collected_v:'20',penalty_surplus_collected_v:'0',outstanding_v:'0'};
 source.walkover_finality={policy_version:'appeal-24h-v1',appeal_window_seconds:86400,starts_at:'DECISION_NOTIFICATION_DELIVERED'};
 const prize=walkoverPrizePlan(source),sourceHash=hash(source);
 const authority:ExceptionAuthority={instance_id:instance,outcome_id:randomUUID(),source_hash:sourceHash,plan_hash:hash({source_hash:sourceHash,policy:prize.policy,awards:prize.awards}),finality_hash:hash('final-owner-proof'),revision:'1',source,collection,commission,final:{instance_id:instance,outcome_id:'',source_hash:sourceHash,status:'FINAL',format:'SINGLE_ELIMINATION',required_entries:2,played_match:false,blocking_appeal_count:0,dependent_match_count:0,appeal:{policy:source.walkover_finality,decision_notice_id:randomUUID(),decision_at:'2026-10-25T00:00:00.000Z',delivered_at:'2026-10-25T01:00:00.000Z',server_now:'2026-10-26T01:00:00.000Z',blocking_appeal_count:0},placements:source.plan.placements}};authority.final.outcome_id=authority.outcome_id;
 const users=Object.fromEntries([...entries.flatMap(e=>e.members.map(m=>m.user_id)),commission.user_id].map(u=>[u,randomUUID()]));
 const accounts:ExceptionAccounts={revenue:randomUUID(),prize:randomUUID(),operator:randomUUID(),platform:randomUUID(),losing_base:randomUUID(),losing_surplus:randomUUID(),users};
 const plan=exceptionSettlementPlan(source,collection,commission);
 return {source,instance,authority,commission,collection,accounts,plan};
}
test('Exception budget derives original winner captures/prizes/operator/platform; never spends receivables or surplus',()=>{
 const f=fixture(),p=f.plan;assert.equal(p.captures.length,2);assert.equal(p.losing_base_transfer_v,'20');assert.equal(p.gross_v,'40');assert.equal(p.awards.reduce((n,a)=>n+BigInt(a.amount_v),0n),23n);assert.equal(p.awards.some(a=>a.user_id===f.source.entries[1]!.members[1]!.user_id),false);
 for(const c of [{...f.collection,outstanding_v:'1'},{...f.collection,base_collected_v:'19'},{...f.collection,penalty_surplus_collected_v:'1'}])assert.throws(()=>exceptionSettlementPlan(f.source,c,f.commission));
 for(const patch of [{prize_v:'17'},{expected_gross_v:'41'},{operator_v:'8'},{platform_v:'16'}])assert.throws(()=>exceptionSettlementPlan({...f.source,pricing:{...f.source.pricing,...patch}},f.collection,f.commission));
});
test('Positive commission requires completed independent assignment; zero commission cannot hide an assignment',()=>{
 const f=fixture();for(const c of [null,{...f.commission,state:'ACTIVE'},{...f.commission,completion_ref:''},{...f.commission,user_id:f.source.entries[0]!.members[0]!.user_id}])assert.throws(()=>exceptionSettlementPlan(f.source,f.collection,c as any));
 const zero={...f.source,pricing:{...f.source.pricing,operator_v:'0',platform_v:'24'}};assert.equal(exceptionSettlementPlan(zero,f.collection,null).awards.some(a=>a.kind==='OPERATOR'),false);assert.throws(()=>exceptionSettlementPlan(zero,f.collection,f.commission));
});
test('Verified surplus-only waiver does not block a fully funded original budget or turn waived base into cash',()=>{
 const f=fixture(),s=f.source;s.pricing={...s.pricing,roster_size:3,expected_gross_v:'60',platform_v:'37'};
 for(const entry of s.entries){const member={roster_id:randomUUID(),user_id:randomUUID(),snapshot_id:randomUUID(),hold_id:randomUUID(),checked_in:true,review_id:null,classification:null,confirmed:false,proof_valid:true};entry.members.push(member);}
 const loser=s.entries[1]!,missing=loser.members[0]!;Object.assign(missing,{checked_in:false,review_id:randomUUID(),classification:'PLAYER_FAULT',confirmed:true,proof_valid:true});s.plan.responsible=loser.members.filter(m=>!m.checked_in).map(m=>({roster_id:m.roster_id,review_id:m.review_id!}));
 const collection={base_collected_v:'30',penalty_surplus_collected_v:'10',outstanding_v:'0',waived_v:'20'},plan=exceptionSettlementPlan(s,collection,f.commission);
 assert.equal(plan.gross_v,'60');assert.equal(plan.retained_penalty_surplus_v,'10');assert.equal(plan.prize_v,'16');assert.equal(plan.operator_v,'7');
 assert.throws(()=>exceptionSettlementPlan(s,{...collection,base_collected_v:'20'},f.commission));assert.throws(()=>exceptionSettlementPlan(s,{...collection,waived_v:'19'},f.commission));assert.throws(()=>exceptionSettlementPlan(s,{...collection,outstanding_v:'1'},f.commission));
});
test('Manifest conserves original money, leaves penalty surplus alone and reconciles only exact lines and balances',()=>{
 const f=fixture(),manifest=exceptionJournals(f.instance,f.plan,f.accounts);assert.equal(manifest.length,8);assert.ok(manifest.every(j=>!j.lines.some(l=>l.accountId===f.accounts.losing_surplus)));
 const actual=manifest.map(j=>({...j,id:randomUUID(),lines:[...j.lines]})),balances={[f.accounts.revenue]:'0',[f.accounts.prize]:'0',[f.accounts.operator]:'0',[f.accounts.platform]:'17',[f.accounts.losing_base]:'0',[f.accounts.losing_surplus]:'0'};
 assert.equal(reconcileExceptionExecution(manifest,actual,f.accounts,f.plan,balances).platform_v,'17');
 for(const rows of [actual.slice(1),[...actual,actual[0]!],actual.map((j,i)=>i?j:{...j,lines:[...j.lines].reverse()}),actual.map((j,i)=>i?j:{...j,purpose:'SANDBOX_INTERNAL_MOVEMENT' as const})])assert.throws(()=>reconcileExceptionExecution(manifest,rows,f.accounts,f.plan,balances));
 assert.throws(()=>reconcileExceptionExecution(manifest,actual,f.accounts,f.plan,{...balances,[f.accounts.platform]:'18'}));
 assert.throws(()=>exceptionJournals(f.instance,f.plan,{...f.accounts,losing_base:f.accounts.prize}));
});
test('FINAL walkover carries placements, zero played matches/wins/losses/streaks/points and no dependent bracket writes',()=>{
 const f=fixture(),effect=finalWalkoverEffects(f.authority.final);assert.deepEqual(effect.match_results,[]);assert.equal(effect.played_wins,0);assert.equal(effect.played_losses,0);assert.equal(effect.streak_delta,0);assert.equal(effect.reset_streak,false);assert.equal(effect.season_points,0);
 for(const p of [{status:'PROVISIONAL'},{blocking_appeal_count:1},{dependent_match_count:1},{played_match:true},{required_entries:4}])assert.throws(()=>finalWalkoverEffects({...f.authority.final,...p} as any));
});
test('New 24h appeal policy starts at actual delivered decision, not decision creation; open appeal still blocks',()=>{
 const f=fixture(),clock=f.authority.final.appeal;
 assert.equal(walkoverAppealWindow(clock).closes_at,'2026-10-26T01:00:00.000Z');assert.equal(walkoverAppealWindow(clock).ready,true);
 assert.equal(walkoverAppealWindow({...clock,server_now:'2026-10-26T00:59:59.999Z'}).ready,false);assert.equal(walkoverAppealWindow({...clock,blocking_appeal_count:1}).ready,false);
 for(const value of [{...clock,delivered_at:''},{...clock,decision_notice_id:''},{...clock,delivered_at:'2026-10-24T00:00:00.000Z'},{...clock,blocking_appeal_count:-1}])assert.throws(()=>walkoverAppealWindow(value));
 for(const value of [undefined,{...clock.policy,appeal_window_seconds:0},{...clock.policy,starts_at:'REQUESTED'},{...clock.policy,override:true}])assert.throws(()=>walkoverFinalityPolicy(value));
 const old=termsFixture();assert.equal(queueTermsDocument(old).walkover_finality,undefined);assert.throws(()=>queueTermsDocument({...old,walkover_finality:clock.policy}),'Missing original dependencies cannot acquire finality');
});
function executionHarness(){
 const f=fixture(),funds:Record<string,string>={};for(const account of Object.values(f.accounts.users))funds[account+':AVAILABLE']='0';for(const id of [f.accounts.revenue,f.accounts.prize,f.accounts.operator,f.accounts.platform,f.accounts.losing_base,f.accounts.losing_surplus])funds[id+':AVAILABLE']='0';funds[f.accounts.losing_base+':AVAILABLE']='20';for(const m of f.source.entries[0]!.members)funds[f.accounts.users[m.user_id]+':HELD']='10';
 let state={funds,journals:[] as JournalFact[],captures:[] as string[],receipt:undefined as ExceptionReceipt|undefined,effects:null as any,commits:0},tail=Promise.resolve();const flags={failCommit:false,failPostAt:0,badBalance:false,authorityChanged:false,unauthorized:false,recipientBlocked:false,failCaptureProof:false,serialFailures:0};let authorityReads=0;
 const transactions:ExceptionExecutionTransactions={async run(work){const prior=tail;let release!:()=>void;tail=new Promise<void>(r=>{release=r;});await prior;const before=structuredClone(state);authorityReads=0;try{
  if(flags.serialFailures>0){flags.serialFailures--;throw Object.assign(new Error('serialization'),{code:'40001'});}
  return await work({authorizeAndLock:async()=>{if(flags.unauthorized)throw new Error('unauthorized');},authority:async()=>{authorityReads++;return flags.authorityChanged&&authorityReads>1?{...f.authority,revision:'2'}:f.authority;},existing:async()=>state.receipt,verifyExisting:async()=>{if(flags.badBalance)throw new Error('historical proof mismatch');},accounts:async()=>f.accounts,
  assertOriginalHolds:async()=>{assert.equal(state.captures.length,0);},assertCapturedHolds:async()=>{if(flags.failCaptureProof)throw new Error('captured hold mismatch');assert.equal(state.captures.length,2);},assertRecipients:async()=>{if(flags.recipientBlocked)throw new Error('financial review');},
  post:async j=>{if(flags.failPostAt===state.journals.length+1)throw new Error('injected journal failure');const id=randomUUID();for(const l of j.lines){const bucket=l.accountId+':'+l.bucket,n=BigInt(state.funds[bucket]??'0')+(l.direction==='CREDIT'?1n:-1n)*BigInt(l.amountV);if(n<0n)throw new Error('negative balance');state.funds[bucket]=n.toString();}state.journals.push({...j,id,lines:[...j.lines]});return {id};},captureHold:async h=>{state.captures.push(h);},hash,
  evidence:async()=>({journals:state.journals,balances:Object.fromEntries([f.accounts.revenue,f.accounts.prize,f.accounts.operator,f.accounts.platform,f.accounts.losing_base,f.accounts.losing_surplus].map(a=>[a,flags.badBalance&&a===f.accounts.platform?'18':state.funds[a+':AVAILABLE']!]))}),
  commit:async(r,_a,e)=>{if(flags.failCommit)throw new Error('injected audit/outbox/commit failure');state.receipt=r;state.effects=e;state.commits++;}});
 }catch(e){state=before;throw e;}finally{release();}}};
 return {...f,flags,service:new ExecuteExceptionSettlement(transactions),state:()=>state};
}
test('Synthetic transaction completes once across concurrent/new-key replay and preserves no-play effect',async()=>{
 const f=executionHarness(),results=await Promise.all(Array.from({length:4},()=>f.service.execute(f.instance,randomUUID())));for(const r of results)assert.deepEqual(r,results[0]);assert.equal(f.state().journals.length,8);assert.equal(f.state().commits,1);assert.equal(f.state().effects.played_wins,0);assert.equal(results[0]!.financial_finality,true);
 f.flags.badBalance=true;await assert.rejects(f.service.execute(f.instance,randomUUID()),/historical proof/);assert.equal(f.state().commits,1);
});
test('Every journal failure, hold failure, changed authority, reconcile mismatch or audit failure rolls back synthetic unit',async()=>{
 for(const failure of [...Array.from({length:8},(_,n)=>({failPostAt:n+1})),{failCommit:true},{badBalance:true},{authorityChanged:true},{recipientBlocked:true},{unauthorized:true},{failCaptureProof:true}]){const f=executionHarness(),before=structuredClone(f.state());Object.assign(f.flags,failure);await assert.rejects(f.service.execute(f.instance,randomUUID()));assert.deepEqual(f.state(),before);}
});
test('Execution rejects stale hashes/placements and retries only bounded serialization/deadlock transactions',async()=>{
 const f=executionHarness();f.flags.serialFailures=2;await f.service.execute(f.instance,randomUUID());assert.equal(f.state().commits,1);
 const g=executionHarness();g.flags.serialFailures=3;await assert.rejects(g.service.execute(g.instance,randomUUID()),{code:'40001'});assert.equal(g.state().commits,0);
 for(const mutate of [(h:ReturnType<typeof executionHarness>)=>{h.authority.source_hash='f'.repeat(64);},(h:ReturnType<typeof executionHarness>)=>{h.authority.final.placements=[{entry_id:randomUUID(),position:1},{entry_id:randomUUID(),position:2}];},(h:ReturnType<typeof executionHarness>)=>{h.authority.plan_hash='f'.repeat(64);},(h:ReturnType<typeof executionHarness>)=>{h.authority.source.pricing.platform_v='18';}]){const h=executionHarness();mutate(h);await assert.rejects(h.service.execute(h.instance,randomUUID()));assert.equal(h.state().commits,0);}
});
function waiver(){const source:ObligationCompensationSource={obligation_id:randomUUID(),user_id:randomUUID(),principal_v:'30',base_due_v:'20',penalty_surplus_due_v:'10',payments:[{id:randomUUID(),journal_id:randomUUID(),sequence:1,amount_v:'15',base_v:'15',penalty_surplus_v:'0'},{id:randomUUID(),journal_id:randomUUID(),sequence:2,amount_v:'10',base_v:'5',penalty_surplus_v:'5'}]},decision:IndependentAppealDecision={appeal_id:randomUUID(),decision_id:randomUUID(),obligation_id:source.obligation_id,user_id:source.user_id,outcome:'WAIVE_ADDITIONAL_OBLIGATION',status:'FINAL',original_decider_id:randomUUID(),maker_id:randomUUID(),checker_id:randomUUID()};return {source,decision};}
test('Appeal waiver separates paid refund from unpaid write-off without editing original debt or payments',()=>{
 const f=waiver(),before=structuredClone(f),plan=obligationCompensationPlan(f.source,f.decision);assert.equal(plan.refund_v,'25');assert.equal(plan.refund_base_v,'20');assert.equal(plan.refund_surplus_v,'5');assert.equal(plan.write_off_v,'5');assert.equal(plan.write_off_base_v,'0');assert.equal(plan.write_off_surplus_v,'5');assert.equal(plan.clears_restriction,false);assert.deepEqual(f,before);
 const unpaid=obligationCompensationPlan({...f.source,payments:[]},f.decision);assert.equal(unpaid.refund_v,'0');assert.equal(unpaid.write_off_v,'30');
});
test('Appeal rejects self review, nonfinal decision, duplicate/reordered/overpaid/misattributed original payments',()=>{
 const f=waiver();for(const d of [{...f.decision,checker_id:f.decision.maker_id},{...f.decision,maker_id:f.source.user_id},{...f.decision,checker_id:f.decision.original_decider_id},{...f.decision,status:'OPEN'},{...f.decision,obligation_id:randomUUID()}])assert.throws(()=>obligationCompensationPlan(f.source,d as any));
 for(const payments of [[...f.source.payments].reverse(),[f.source.payments[0]!,f.source.payments[0]!],f.source.payments.map((p,i)=>i?p:{...p,base_v:'14',penalty_surplus_v:'1'}),[...f.source.payments,{id:randomUUID(),journal_id:randomUUID(),sequence:3,amount_v:'10',base_v:'0',penalty_surplus_v:'10'}]])assert.throws(()=>obligationCompensationPlan({...f.source,payments},f.decision));
});
test('Synthetic compensation refunds original sources once and never silently clears restrictions',async()=>{
 const f=waiver(),row={obligation:f.source,decision:f.decision,revision:'1',source_hash:hash(f.source)},user=randomUUID(),base=randomUUID(),surplus=randomUUID();let old:any,writes=0,commits=0,blocked=false;
 const transactions:CompensationTransactions={run:async work=>work({authorizeAndLock:async()=>{},source:async()=>row,existing:async()=>old,verifyExisting:async()=>{},accounts:async()=>({user,base,surplus,base_available_v:blocked?'0':'20',surplus_available_v:'5'}),hash,post:async j=>{writes++;assert.deepEqual(j.lines.map(l=>l.amountV),['20','5','25']);return {id:randomUUID()};},commit:async(r,_s,p)=>{assert.equal(p.clears_restriction,false);old=r;commits++;}})};
 const service=new ApplyObligationCompensation(transactions),a=await service.execute(f.source.obligation_id,randomUUID()),b=await service.execute(f.source.obligation_id,randomUUID());assert.deepEqual(a,b);assert.equal(writes,1);assert.equal(commits,1);
 old=undefined;blocked=true;await assert.rejects(service.execute(f.source.obligation_id,randomUUID()),/FINANCE_ATTENTION/);assert.equal(writes,1);assert.equal(commits,1);
});
test('Synthetic compensation unit rolls back refund on source drift/commit failure and serializes duplicate decisions',async()=>{
 for(const fail of ['source','commit','none']){
  const f=waiver(),source={obligation:f.source,decision:f.decision,revision:'1',source_hash:hash(f.source)},accounts={user:randomUUID(),base:randomUUID(),surplus:randomUUID(),base_available_v:'20',surplus_available_v:'5'};let state={receipt:undefined as any,journals:0,corrections:0},tail=Promise.resolve();
  const transactions:CompensationTransactions={async run(work){const previous=tail;let release!:()=>void;tail=new Promise<void>(r=>{release=r;});await previous;const before=structuredClone(state);let reads=0;try{return await work({authorizeAndLock:async()=>{},source:async()=>++reads>1&&fail==='source'?{...source,revision:'2'}:source,existing:async()=>state.receipt,verifyExisting:async()=>{},accounts:async()=>accounts,hash,post:async()=>{state.journals++;return {id:randomUUID()};},commit:async r=>{state.receipt=r;state.corrections++;if(fail==='commit')throw new Error('audit failed');}});}catch(e){state=before;throw e;}finally{release();}}};
  const service=new ApplyObligationCompensation(transactions);if(fail==='none'){const rows=await Promise.all(Array.from({length:3},()=>service.execute(f.source.obligation_id,randomUUID())));assert.deepEqual(rows[0],rows[2]);assert.equal(state.journals,1);assert.equal(state.corrections,1);}else{await assert.rejects(service.execute(f.source.obligation_id,randomUUID()));assert.equal(state.receipt,undefined);assert.equal(state.journals,0);assert.equal(state.corrections,0);}
 }
});
