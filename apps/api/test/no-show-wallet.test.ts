import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {noShowWalletPlan,type NoShowWalletSource} from '../src/modules/wallet/domain/no-show-wallet-plan.js';
import {NoShowWalletStore} from '../src/modules/wallet/infrastructure/no-show-wallet-store.js';
import {NoShowWalletService} from '../src/modules/wallet/infrastructure/no-show-wallet-service.js';
import {registrationTermsHash} from '../src/modules/tournament/application/registration-terms-hash.js';
import {hashToken} from '../src/modules/identity/infrastructure/local-auth-service.js';
import {ApplicationError} from '../src/shared/errors/application-error.js';
import {validateJournal,type LedgerLine} from '../src/modules/wallet/domain/sandbox-journal.js';
function source(k=2,size=5,fee='10'):NoShowWalletSource{
 const entries=[0,1].map(e=>({entry_id:randomUUID(),team_id:randomUUID(),members:Array.from({length:size},(_,n)=>({roster_id:randomUUID(),user_id:randomUUID(),hold_id:randomUUID(),checked_in:e===0||n>=k,review_id:e===1&&n<k?randomUUID():null,classification:e===1&&n<k?'PLAYER_FAULT':null,confirmed:e===1&&n<k,proof_valid:e===1&&n<k}))}));
 return {instance_id:randomUUID(),queue_id:randomUUID(),terms_id:randomUUID(),terms_hash:'a'.repeat(64),no_show_policy:{policy_version:'test-policy'},pricing:{fee_v:fee,roster_size:size},entries,plan:{winner_entry_id:entries[0]!.entry_id,loser_entry_id:entries[1]!.entry_id,responsible:entries[1]!.members.filter(m=>!m.checked_in).map(m=>({roster_id:m.roster_id,review_id:m.review_id!}))}};
}
test('No-show Wallet attribution matches K=1/K=2 and each individual principal remains T-fee',()=>{
 const one=noShowWalletPlan(source(1));assert.equal(one.summary.present_refunds_v,'40');assert.equal(one.total_obligation_v,'40');assert.equal(one.items.find(i=>i.action==='FORFEIT')!.base_due_v,'40');assert.equal(one.items.find(i=>i.action==='FORFEIT')!.surplus_due_v,'0');
 const two=noShowWalletPlan(source(2));assert.equal(two.summary.present_refunds_v,'30');assert.equal(two.total_obligation_v,'80');const absent=two.items.filter(i=>i.action==='FORFEIT');assert.deepEqual(absent.map(i=>[i.principal_v,i.base_due_v,i.surplus_due_v]),[['40','30','10'],['40','0','40']]);
});
test('Attribution is stable across source array order, sums exact base/surplus and never charges winning holds',()=>{
 const s=source(),p=noShowWalletPlan(s);s.entries.reverse();for(const e of s.entries)e.members.reverse();assert.deepEqual(noShowWalletPlan(s),p);assert.equal(p.items.length,5);assert.ok(p.items.every(i=>i.team_id===s.entries.find(e=>e.entry_id===s.plan.loser_entry_id)!.team_id));
 for(let size=1;size<=10;size++)for(let k=1;k<=size;k++){const p=noShowWalletPlan(source(k,size,'7'));assert.equal(p.items.filter(i=>i.action==='FORFEIT').reduce((n,i)=>n+BigInt(i.base_due_v),0n)+BigInt(p.summary.forfeited_individual_v),BigInt(p.summary.base_revenue_v));assert.equal(p.items.reduce((n,i)=>n+BigInt(i.surplus_due_v),0n),BigInt(p.summary.penalty_surplus_v));}
});
test('Wallet planning rejects missing proof, arbitrary count, duplicate holds, zero fee and overflow',()=>{
 for(const change of [(s:NoShowWalletSource)=>{s.entries[1]!.members[0]!.proof_valid=false;},(s:NoShowWalletSource)=>{s.entries[0]!.members[0]!.checked_in=false;},(s:NoShowWalletSource)=>{s.entries[1]!.members[0]!.hold_id=s.entries[0]!.members[0]!.hold_id;},(s:NoShowWalletSource)=>{s.plan.responsible=[];},(s:NoShowWalletSource)=>{s.pricing.fee_v='0';},(s:NoShowWalletSource)=>{s.pricing.fee_v='9223372036854775807';}]){const s=source();change(s);assert.throws(()=>noShowWalletPlan(s));}
});
// Synthetic in-memory SQL/ledger adapter: does not insert PUSH/PF/outcome into PostgreSQL.
function storeFixture(k=2){
 const s=source(k),plan=noShowWalletPlan(s),hash=registrationTermsHash(s),store=new NoShowWalletStore(),accounts={base:randomUUID(),surplus:randomUUID()},wallets=new Map(s.entries.flatMap(e=>e.members.map(m=>[m.user_id,randomUUID()] as const))),holds=new Map<string,any>(),journals=new Map<string,any>(),obligations=new Map<string,any>(),payments=new Map<string,any[]>();let header:any=null;const items:any[]=[];
 function journal(reference:string,purpose:string,lines:LedgerLine[]){validateJournal({reference,purpose,lines} as any);const id=randomUUID();journals.set(id,{business_reference:reference,purpose,request_hash:hashToken(JSON.stringify({purpose,lines})),lines});return id;}
 for(const e of s.entries)for(const m of e.members){const id=journal(`REG_HOLD:${m.hold_id}`,'SANDBOX_INTERNAL_MOVEMENT',[{accountId:wallets.get(m.user_id)!,bucket:'AVAILABLE',direction:'DEBIT',amountV:'10'},{accountId:wallets.get(m.user_id)!,bucket:'HELD',direction:'CREDIT',amountV:'10'}]);holds.set(m.hold_id!,{ledger_transaction_id:id,status:'HELD',amount_v:'10',user_id:m.user_id,queue_id:s.queue_id,team_id:e.team_id,release_transaction_id:null,capture_transaction_id:null});}
 const tx={query:async(sql:string,p:any[]=[])=>{
  if(sql.includes('FROM wallet.post_compensation_execution'))return {rows:[]};
  if(sql.startsWith('SELECT id,instance_id,outcome_id,source,source_hash'))return {rows:header?[header]:[]};
  if(sql.includes('UNION ALL SELECT 1 FROM wallet.tournament_fund'))return {rows:[],rowCount:0};
  if(sql.startsWith('INSERT INTO wallet.no_show_settlement(')){header={id:p[0],instance_id:p[1],outcome_id:p[2],source:p[3],source_hash:p[4]};return {rows:[]};}
  if(sql.startsWith('SELECT wallet.provision_no_show_revenue'))return {rows:[]};
  if(sql.includes('FROM wallet.no_show_revenue_account n'))return {rows:[{kind:'BASE_TEAM_REVENUE',account_id:accounts.base},{kind:'NO_SHOW_PENALTY_REVENUE',account_id:accounts.surplus}]};
  if(sql.startsWith('SELECT id,user_id FROM wallet.wallet_account'))return {rows:p[0].map((u:string)=>({user_id:u,id:wallets.get(u)}))};
  if(sql.startsWith('SELECT id FROM wallet.wallet_account'))return {rows:[{id:p[0]}],rowCount:1};
  if(sql.includes('FROM wallet.participation_hold'))return {rows:holds.has(p[0])?[holds.get(p[0])]:[]};
  if(sql.startsWith('SELECT business_reference'))return {rows:[journals.get(p[0])]};
  if(sql.startsWith('SELECT account_id AS'))return {rows:journals.get(p[0]).lines};
  if(sql.startsWith('UPDATE wallet.participation_hold')){Object.assign(holds.get(p[0]),{status:p[1],release_transaction_id:p[2],capture_transaction_id:p[3]});return {rows:[]};}
  if(sql.startsWith('SELECT wallet.issue_no_show_obligation')){const m=plan.items.find(i=>i.roster_id===p[1])!,id=randomUUID();obligations.set(id,{user_id:m.user_id,instance_id:s.instance_id,terms_id:s.terms_id,policy_version:s.no_show_policy.policy_version,source_ref:m.review_id,principal_v:m.principal_v,base_due_v:m.base_due_v,penalty_surplus_due_v:m.surplus_due_v,base_account_id:m.base_due_v==='0'?null:accounts.base,penalty_account_id:m.surplus_due_v==='0'?null:accounts.surplus});return {rows:[{id}]};}
  if(sql.startsWith('INSERT INTO wallet.no_show_settlement_item')){items.push({roster_id:p[1],user_id:p[2],hold_id:p[3],action:p[4],amount_v:p[5],journal_id:p[6],obligation_id:p[7]});return {rows:[]};}
  if(sql.includes('FROM wallet.no_show_settlement_item'))return {rows:[...items].sort((a,b)=>a.roster_id.localeCompare(b.roster_id))};
  if(sql.includes('FROM wallet.penalty_obligation WHERE'))return {rows:[obligations.get(p[0])]};
  if(sql.includes('FROM wallet.penalty_obligation_payment'))return {rows:payments.get(p[0])??[]};
  if(sql.includes('FROM wallet.obligation_compensation')||sql.includes('FROM wallet.exception_execution'))return {rows:[]};
  if(sql.startsWith('SELECT transaction_id,bucket,direction'))return {rows:[...journals.entries()].flatMap(([id,j])=>j.lines.filter((l:any)=>l.accountId===p[0]).map((l:any)=>({transaction_id:id,bucket:l.bucket,direction:l.direction,amount_v:l.amountV})))};
  throw new Error('Unhandled synthetic SQL: '+sql);
 }};
 (store as any).ledger={postWithin:async(_tx:any,_store:any,_actor:any,_correlation:any,j:any)=>({id:journal(j.reference,j.purpose,j.lines)})};
 const outbox:any[]=[],foundation={appendOutbox:async(_t:any,e:any)=>{outbox.push(e);}};
 const outcome=randomUUID(),input={instance:s.instance_id,outcome_id:outcome,source:s,source_hash:hash,actor:randomUUID(),correlation:randomUUID()};
 return {s,plan,store,tx,foundation,input,holds,journals,items,obligations,payments,wallets,accounts,journal,outbox,check:()=>store.checkWithin(tx as any,s.instance_id,outcome,hash)};
}
test('Synthetic store creates refunds/forfeiture/obligations atomically in caller transaction without AVAILABLE auto-debit',async()=>{
 const f=storeFixture(),r=await f.store.createWithin(f.tx as any,f.foundation as any,f.input);assert.equal(r.refunded_v,'30');assert.equal(r.forfeited_v,'20');assert.equal(r.base_collected_v,'20');assert.equal(r.outstanding_v,'80');assert.equal(r.financial_finality,false);assert.equal(f.obligations.size,2);
 for(const m of f.s.entries[0]!.members)assert.equal(f.holds.get(m.hold_id!)!.status,'HELD');for(const j of f.journals.values())if(j.purpose==='SANDBOX_NO_SHOW_SETTLEMENT')assert.equal(j.lines[0].bucket,'HELD');assert.equal((await f.check()).proof_hash,r.proof_hash);
});
test('Synthetic owner payments reconcile exact cash separately from receivables, including base/surplus',async()=>{
 const f=storeFixture();await f.store.createWithin(f.tx as any,f.foundation as any,f.input);
 for(const [id,o] of f.obligations){const wallet=f.wallets.get(o.user_id)!,lines:LedgerLine[]=[{accountId:wallet,bucket:'AVAILABLE',direction:'DEBIT',amountV:o.principal_v}];if(o.base_due_v!=='0')lines.push({accountId:f.accounts.base,bucket:'AVAILABLE',direction:'CREDIT',amountV:o.base_due_v});if(o.penalty_surplus_due_v!=='0')lines.push({accountId:f.accounts.surplus,bucket:'AVAILABLE',direction:'CREDIT',amountV:o.penalty_surplus_due_v});const j=f.journal(`PENALTY:${id}:1`,'SANDBOX_PENALTY_PAYMENT',lines);f.payments.set(id,[{sequence:1,amount_v:o.principal_v,base_v:o.base_due_v,penalty_surplus_v:o.penalty_surplus_due_v,journal_id:j}]);}
 const r=await f.check();assert.equal(r.status,'COLLECTED');assert.equal(r.outstanding_v,'0');assert.equal(r.base_collected_v,'50');assert.equal(r.penalty_surplus_collected_v,'50');assert.equal(r.financial_finality,false);
});
test('Synthetic reconciliation rejects corrupt hold, obligation, original journal or unexplained revenue movement',async()=>{
 for(const mutate of [(f:ReturnType<typeof storeFixture>)=>{f.holds.get(f.plan.items[0]!.hold_id)!.status='HELD';},(f:ReturnType<typeof storeFixture>)=>{[...f.obligations.values()][0]!.principal_v='999';},(f:ReturnType<typeof storeFixture>)=>{const h=f.holds.get(f.plan.items[0]!.hold_id)!;f.journals.get(h.ledger_transaction_id)!.lines[0].amountV='9';},(f:ReturnType<typeof storeFixture>)=>{f.journal('TEST_ROGUE','SANDBOX_INTERNAL_MOVEMENT',[{accountId:f.accounts.base,bucket:'AVAILABLE',direction:'CREDIT',amountV:'1'},{accountId:f.accounts.surplus,bucket:'AVAILABLE',direction:'DEBIT',amountV:'1'}]);}]){const f=storeFixture();await f.store.createWithin(f.tx as any,f.foundation as any,f.input);mutate(f);await assert.rejects(f.check(),{code:'NO_SHOW_FINANCE_MISMATCH'});}
});
test('Outbox failure propagates to the caller transaction; synthetic adapter does not certify DB rollback',async()=>{
 const f=storeFixture(),broken={appendOutbox:async()=>{throw new Error('TEST outbox failure');}};await assert.rejects(f.store.createWithin(f.tx as any,broken as any,f.input),/TEST outbox failure/); // PostgreSQL atomic rollback is not claimed by this in-memory adapter.
});
test('Finance service refuses missing verified source before any Wallet effect and rejects amount overrides',async()=>{
 let effects=0;const tx={},store={},auth={withStaffActor:async(_a:any,_c:any,work:any)=>work(tx,'staff',store,'sid'),withSessionActors:async(_a:any,_u:any,work:any)=>work(tx,'staff',store,'sid'),requireStaffWithin:async()=>{},limit:async()=>{}},port={discoverWithin:async()=>[],sealedWithin:async()=>{throw new ApplicationError('NO_SHOW_OUTCOME_NOT_READY');}},funds={createWithin:async()=>{effects++;}};
 const service=new NoShowWalletService(auth as any,port as any,funds as any),instance=randomUUID();await assert.rejects(service.command('auth',instance,'settle',{},randomUUID(),randomUUID()),{code:'NO_SHOW_OUTCOME_NOT_READY'});await assert.rejects(service.command('auth',instance,'settle',{amount_v:'50'},randomUUID(),randomUUID()));assert.equal(effects,0);
});
