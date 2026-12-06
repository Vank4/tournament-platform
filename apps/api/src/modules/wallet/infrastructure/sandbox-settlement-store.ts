import {Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import type {FoundationStore,Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {SandboxLedgerPort} from './sandbox-ledger-port.js';
import type {LedgerLine,JournalPurpose} from '../domain/sandbox-journal.js';

// Structural public-port input; Wallet never queries another owner's tables.
export type FundSource={instance_id:string;queue_id:string;terms_id:string;terms_hash:string;pricing:{fee_v:string;expected_gross_v:string;prize_v:string;platform_v:string;operator_v:string;required_entries:number;roster_size:number};settlement:unknown;entries:Array<{id:string;team_id:string;members:Array<{user_id:string;snapshot_id:string;hold_id:string}>}>};
export type CommissionSource={assignment_id:string;user_id:string;policy_version:string}|null;
type StoredSource={tournament:FundSource;commission:CommissionSource;start:{match_id:string;started_at:string}};
type Capture={instance_id:string;queue_id:string;terms_id:string;terms_hash:string;source_hash:string;source:StoredSource;receipt:Record<string,unknown>};
export type Award={kind:'PRIZE'|'OPERATOR';source_id:string;user_id:string;amount_v:string;placement:number|null};
type Item={hold_id:string;user_id:string;account_id:string;amount_v:string;original_journal_id:string;capture_journal_id:string};
const mismatch=()=>new ApplicationError('SANDBOX_RECONCILIATION_REQUIRED');
export function financialHash(value:unknown):string{
 const order=(v:any):any=>Array.isArray(v)?v.map(order):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,order(v[k])])):v;
 const serialized=JSON.stringify(order(value));if(serialized.length>2097152)throw mismatch();return hashToken(serialized);
}
const line=(accountId:string,bucket:'AVAILABLE'|'HELD',direction:'DEBIT'|'CREDIT',amountV:string):LedgerLine=>({accountId,bucket,direction,amountV});
@Injectable()
export class SandboxSettlementStore {
 private readonly ledger=new SandboxLedgerPort();
 async loadWithin(tx:Transaction,id:string):Promise<Capture|undefined>{return (await tx.query<Capture>('SELECT * FROM wallet.sandbox_capture WHERE instance_id=$1',[id])).rows[0];}
 private async accountsWithin(tx:Transaction,id:string){const rows=(await tx.query<{bucket:string;account_id:string}>(`SELECT f.bucket,f.account_id FROM wallet.sandbox_fund_account f JOIN wallet.wallet_account a ON a.id=f.account_id WHERE f.instance_id=$1 AND a.account_type='SANDBOX_CLEARING' AND a.currency='FAKE_V' AND a.user_id IS NULL ORDER BY f.bucket`,[id])).rows;
  if(rows.length!==4||new Set(rows.map(r=>r.account_id)).size!==4)throw mismatch();return Object.fromEntries(rows.map(r=>[r.bucket,r.account_id])) as Record<'REVENUE'|'PRIZE'|'OPERATOR'|'PLATFORM',string>;}
 private async walletsWithin(tx:Transaction,users:string[]){const rows=(await tx.query<{id:string;user_id:string}>("SELECT id,user_id FROM wallet.wallet_account WHERE user_id=ANY($1::uuid[]) AND account_type='USER' AND currency='FAKE_V' ORDER BY id",[users])).rows;
  if(rows.length!==new Set(users).size)throw new ApplicationError('WALLET_NOT_INITIALIZED');return new Map(rows.map(r=>[r.user_id,r.id]));}
 private async lockAccountsWithin(tx:Transaction,ids:string[]){const rows=await tx.query('SELECT id FROM wallet.wallet_account WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[[...new Set(ids)]]);if(rows.rowCount!==new Set(ids).size)throw mismatch();}
 private async assertJournalWithin(tx:Transaction,id:string,reference:string,purpose:JournalPurpose,lines:LedgerLine[]){
  const h=(await tx.query<{business_reference:string;purpose:string;request_hash:string}>('SELECT business_reference,purpose,request_hash FROM wallet.ledger_transaction WHERE id=$1',[id])).rows[0];
  const entries=(await tx.query<{account_id:string;bucket:'AVAILABLE'|'HELD';direction:'DEBIT'|'CREDIT';amount_v:string;line_no:number}>('SELECT account_id,bucket,direction,amount_v::text,line_no FROM wallet.ledger_entry WHERE transaction_id=$1 ORDER BY line_no',[id])).rows;
  const actual=entries.map(e=>line(e.account_id,e.bucket,e.direction,e.amount_v));
  const hash=hashToken(JSON.stringify({purpose,lines}));
  if(!h||h.business_reference!==reference||h.purpose!==purpose||h.request_hash!==hash||entries.some((e,i)=>e.line_no!==i+1)||JSON.stringify(actual)!==JSON.stringify(lines))throw mismatch();return id;
 }
 private async noLegacyWithin(tx:Transaction,id:string){for(const table of ['tournament_fund','prize_entitlement','operator_commission_entitlement'])if((await tx.query(`SELECT 1 FROM wallet.${table} WHERE tournament_instance_id=$1`,[id])).rowCount)throw mismatch();}
 private async itemsWithin(tx:Transaction,id:string){return (await tx.query<Item>('SELECT hold_id,user_id,account_id,amount_v::text,original_journal_id,capture_journal_id FROM wallet.sandbox_capture_item WHERE instance_id=$1 ORDER BY hold_id',[id])).rows;}
 async captureWithin(tx:Transaction,store:FoundationStore,source:FundSource,commission:CommissionSource,start:{match_id:string;started_at:string},actor:string,correlation:string){
  await this.noLegacyWithin(tx,source.instance_id);
  await tx.query('SELECT wallet.provision_sandbox_fund_accounts($1)',[source.instance_id]);
  const accounts=await this.accountsWithin(tx,source.instance_id),users=source.entries.flatMap(e=>e.members.map(m=>m.user_id));if(commission)users.push(commission.user_id);
  const wallets=await this.walletsWithin(tx,users);await this.lockAccountsWithin(tx,[...wallets.values(),...Object.values(accounts)]);
  if(await this.loadWithin(tx,source.instance_id))throw mismatch();
  const expected=source.entries.flatMap(e=>e.members.map(m=>({...m,team_id:e.team_id}))),holds=(await tx.query<{id:string;user_id:string;team_id:string;amount_v:string;status:string;ledger_transaction_id:string;capture_transaction_id:string|null}>('SELECT id,user_id,team_id,amount_v::text,status,ledger_transaction_id,capture_transaction_id FROM wallet.participation_hold WHERE queue_id=$1 ORDER BY id FOR UPDATE',[source.queue_id])).rows;
  if(expected.length!==source.pricing.required_entries*source.pricing.roster_size||new Set(expected.map(m=>m.hold_id)).size!==expected.length||holds.some(h=>['HELD','CAPTURED'].includes(h.status)&&!expected.some(m=>m.hold_id===h.id)))throw mismatch();
  const stored:StoredSource={tournament:source,commission,start},sourceHash=financialHash(stored),receipt={instance_id:source.instance_id,status:'CAPTURED',gross_v:source.pricing.expected_gross_v,source_hash:sourceHash};
  await tx.query('INSERT INTO wallet.sandbox_capture(instance_id,queue_id,terms_id,terms_hash,source_hash,source,receipt) VALUES ($1,$2,$3,$4,$5,$6,$7)',[source.instance_id,source.queue_id,source.terms_id,source.terms_hash,sourceHash,stored,receipt]);
  let sum=0n;
  for(const m of expected){const h=holds.find(h=>h.id===m.hold_id),wallet=wallets.get(m.user_id)!;
   if(!h||h.user_id!==m.user_id||h.team_id!==m.team_id||h.amount_v!==source.pricing.fee_v||h.status!=='HELD'||h.capture_transaction_id)throw mismatch();
   await this.assertJournalWithin(tx,h.ledger_transaction_id,`REG_HOLD:${h.id}`,'SANDBOX_INTERNAL_MOVEMENT',[line(wallet,'AVAILABLE','DEBIT',h.amount_v),line(wallet,'HELD','CREDIT',h.amount_v)]);
   const journal=await this.ledger.postWithin(tx,store,actor,correlation,{reference:`SB_CAPTURE:${source.instance_id}:${h.id}`,purpose:'TOURNAMENT_CAPTURE',lines:[line(wallet,'HELD','DEBIT',h.amount_v),line(accounts.REVENUE,'AVAILABLE','CREDIT',h.amount_v)]});
   await tx.query('INSERT INTO wallet.sandbox_capture_item(instance_id,hold_id,user_id,account_id,amount_v,original_journal_id,capture_journal_id) VALUES ($1,$2,$3,$4,$5,$6,$7)',[source.instance_id,h.id,m.user_id,wallet,h.amount_v,h.ledger_transaction_id,journal.id]);
   await tx.query("UPDATE wallet.participation_hold SET status='CAPTURED',capture_transaction_id=$2,updated_at=clock_timestamp() WHERE id=$1",[h.id,journal.id]);sum+=BigInt(h.amount_v);
  }
  if(sum.toString()!==source.pricing.expected_gross_v)throw mismatch();await this.checkWithin(tx,source.instance_id);return receipt;
 }
 async allocateWithin(tx:Transaction,store:FoundationStore,id:string,actor:string,correlation:string){
  const checked=await this.checkWithin(tx,id),capture=checked.capture,old=(await tx.query<{receipt:Record<string,unknown>}>('SELECT receipt FROM wallet.sandbox_allocation WHERE instance_id=$1',[id])).rows[0];if(old)return old.receipt;
  const p=capture.source.tournament.pricing,accounts=checked.accounts;await this.lockAccountsWithin(tx,Object.values(accounts));
  const lines=[line(accounts.REVENUE,'AVAILABLE','DEBIT',p.expected_gross_v),...(['PRIZE','OPERATOR','PLATFORM'] as const).flatMap((b,i)=>{const v=[p.prize_v,p.operator_v,p.platform_v][i]!;return v==='0'?[]:[line(accounts[b],'AVAILABLE','CREDIT',v)];})];
  const journal=await this.ledger.postWithin(tx,store,actor,correlation,{reference:`SB_ALLOCATE:${id}`,purpose:'TOURNAMENT_SETTLEMENT',lines});
  const receipt={instance_id:id,status:'ALLOCATED',prize_v:p.prize_v,operator_v:p.operator_v,platform_v:p.platform_v};
  await tx.query('INSERT INTO wallet.sandbox_allocation(instance_id,journal_id,prize_v,operator_v,platform_v,receipt) VALUES ($1,$2,$3,$4,$5,$6)',[id,journal.id,p.prize_v,p.operator_v,p.platform_v,receipt]);await this.checkWithin(tx,id);return receipt;
 }
 async payWithin(tx:Transaction,store:FoundationStore,id:string,resultHash:string,awards:Award[],actor:string,correlation:string){
  const checked=await this.checkWithin(tx,id),capture=checked.capture,p=capture.source.tournament.pricing;
  const old=(await tx.query<{receipt:Record<string,unknown>;result_hash:string;proof_hash:string}>('SELECT receipt,result_hash,proof_hash FROM wallet.sandbox_financial_finality WHERE instance_id=$1',[id])).rows[0];
  if(old){if(old.result_hash!==resultHash||old.proof_hash!==checked.proofHash)throw mismatch();return old.receipt;}
  if(!checked.allocated||(await tx.query('SELECT 1 FROM wallet.sandbox_entitlement WHERE instance_id=$1',[id])).rowCount)throw new ApplicationError('SANDBOX_SETTLEMENT_NOT_READY');
  for(const kind of ['PRIZE','OPERATOR'] as const)if(awards.filter(a=>a.kind===kind).reduce((s,a)=>s+BigInt(a.amount_v),0n).toString()!==(kind==='PRIZE'?p.prize_v:p.operator_v))throw mismatch();
  const wallets=await this.walletsWithin(tx,awards.map(a=>a.user_id));await this.lockAccountsWithin(tx,[...wallets.values(),...Object.values(checked.accounts)]);
  const planHash=financialHash({source_hash:capture.source_hash,result_hash:resultHash,awards});
  await tx.query('INSERT INTO wallet.sandbox_distribution(instance_id,result_hash,plan_hash,awards) VALUES ($1,$2,$3,$4)',[id,resultHash,planHash,JSON.stringify(awards)]);
  for(const a of awards){if(BigInt(a.amount_v)<=0n)throw mismatch();const entitlement=randomUUID();
   await tx.query('INSERT INTO wallet.sandbox_entitlement(id,instance_id,kind,source_id,user_id,amount_v,placement,source_hash) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',[entitlement,id,a.kind,a.source_id,a.user_id,a.amount_v,a.placement,planHash]);
   const journal=await this.ledger.postWithin(tx,store,actor,correlation,{reference:`SB_PAY:${entitlement}`,purpose:'TOURNAMENT_SETTLEMENT',lines:[line(checked.accounts[a.kind],'AVAILABLE','DEBIT',a.amount_v),line(wallets.get(a.user_id)!,'AVAILABLE','CREDIT',a.amount_v)]});
   await tx.query('INSERT INTO wallet.sandbox_payment(entitlement_id,journal_id) VALUES ($1,$2)',[entitlement,journal.id]);
  }
  const proof=await this.checkWithin(tx,id,true),receipt={instance_id:id,status:'SETTLED',gross_v:p.expected_gross_v,prize_v:p.prize_v,operator_v:p.operator_v,platform_v:p.platform_v,result_set_hash:resultHash,proof_hash:proof.proofHash};
  await tx.query('INSERT INTO wallet.sandbox_financial_finality(instance_id,terms_id,terms_hash,result_hash,proof_hash,receipt) VALUES ($1,$2,$3,$4,$5,$6)',[id,capture.terms_id,capture.terms_hash,resultHash,proof.proofHash,receipt]);return receipt;
 }
 async checkWithin(tx:Transaction,id:string,requirePaid=false,pendingCorrection?:string){
  await this.noLegacyWithin(tx,id);const c=await this.loadWithin(tx,id);if(!c||financialHash(c.source)!==c.source_hash)throw mismatch();
  const s=c.source.tournament,p=s.pricing;if(c.instance_id!==s.instance_id||c.queue_id!==s.queue_id||c.terms_id!==s.terms_id||c.terms_hash!==s.terms_hash||BigInt(p.expected_gross_v)!==BigInt(p.prize_v)+BigInt(p.operator_v)+BigInt(p.platform_v))throw mismatch();
  const accounts=await this.accountsWithin(tx,id),items=await this.itemsWithin(tx,id),expected=s.entries.flatMap(e=>e.members.map(m=>({...m,team_id:e.team_id}))),wallets=await this.walletsWithin(tx,[...expected.map(m=>m.user_id),...(c.source.commission?[c.source.commission.user_id]:[])]);
  await this.lockAccountsWithin(tx,[...wallets.values(),...Object.values(accounts)]);
  const journals:string[]=[];let total=0n;
  if(items.length!==expected.length||expected.length!==p.required_entries*p.roster_size)throw mismatch();
  for(const item of items){const m=expected.find(m=>m.hold_id===item.hold_id);if(!m||item.user_id!==m.user_id||item.account_id!==wallets.get(m.user_id)||item.amount_v!==p.fee_v)throw mismatch();
   const h=(await tx.query<{status:string;ledger_transaction_id:string;capture_transaction_id:string;amount_v:string;user_id:string;team_id:string}>('SELECT status,ledger_transaction_id,capture_transaction_id,amount_v::text,user_id,team_id FROM wallet.participation_hold WHERE id=$1 AND queue_id=$2',[item.hold_id,s.queue_id])).rows[0];
   if(!h||h.status!=='CAPTURED'||h.user_id!==m.user_id||h.team_id!==m.team_id||h.amount_v!==item.amount_v||h.ledger_transaction_id!==item.original_journal_id||h.capture_transaction_id!==item.capture_journal_id)throw mismatch();
   await this.assertJournalWithin(tx,item.original_journal_id,`REG_HOLD:${item.hold_id}`,'SANDBOX_INTERNAL_MOVEMENT',[line(item.account_id,'AVAILABLE','DEBIT',item.amount_v),line(item.account_id,'HELD','CREDIT',item.amount_v)]);
   journals.push(await this.assertJournalWithin(tx,item.capture_journal_id,`SB_CAPTURE:${id}:${item.hold_id}`,'TOURNAMENT_CAPTURE',[line(item.account_id,'HELD','DEBIT',item.amount_v),line(accounts.REVENUE,'AVAILABLE','CREDIT',item.amount_v)]));total+=BigInt(item.amount_v);
  }
  if(total.toString()!==p.expected_gross_v||(await tx.query("SELECT 1 FROM wallet.participation_hold WHERE queue_id=$1 AND status IN ('HELD','CAPTURED') AND NOT(id=ANY($2::uuid[])) LIMIT 1",[s.queue_id,items.map(i=>i.hold_id)])).rowCount)throw mismatch();
  const allocation=(await tx.query<{journal_id:string;prize_v:string;operator_v:string;platform_v:string}>('SELECT journal_id,prize_v::text,operator_v::text,platform_v::text FROM wallet.sandbox_allocation WHERE instance_id=$1',[id])).rows[0];
  if(allocation){if(allocation.prize_v!==p.prize_v||allocation.operator_v!==p.operator_v||allocation.platform_v!==p.platform_v)throw mismatch();
   journals.push(await this.assertJournalWithin(tx,allocation.journal_id,`SB_ALLOCATE:${id}`,'TOURNAMENT_SETTLEMENT',[line(accounts.REVENUE,'AVAILABLE','DEBIT',p.expected_gross_v),...(['PRIZE','OPERATOR','PLATFORM'] as const).flatMap((b,i)=>{const v=[p.prize_v,p.operator_v,p.platform_v][i]!;return v==='0'?[]:[line(accounts[b],'AVAILABLE','CREDIT',v)];})]));}
  const paid=(await tx.query<{id:string;kind:'PRIZE'|'OPERATOR';source_id:string;user_id:string;amount_v:string;placement:number|null;source_hash:string;journal_id:string}>(`SELECT e.id,e.kind,e.source_id,e.user_id,e.amount_v::text,e.placement,e.source_hash,p.journal_id FROM wallet.sandbox_entitlement e LEFT JOIN wallet.sandbox_payment p ON p.entitlement_id=e.id WHERE e.instance_id=$1 ORDER BY e.kind,e.source_id,e.user_id`,[id])).rows;
  const paidWallets=await this.walletsWithin(tx,paid.map(e=>e.user_id));
  for(const e of paid){if(!allocation||!e.journal_id)throw mismatch();if(e.kind==='PRIZE'){if(!s.entries.some(entry=>entry.id===e.source_id&&entry.members.some(m=>m.user_id===e.user_id)))throw mismatch();}else if(!c.source.commission||e.source_id!==c.source.commission.assignment_id||e.user_id!==c.source.commission.user_id)throw mismatch();
   journals.push(await this.assertJournalWithin(tx,e.journal_id,`SB_PAY:${e.id}`,'TOURNAMENT_SETTLEMENT',[line(accounts[e.kind],'AVAILABLE','DEBIT',e.amount_v),line(paidWallets.get(e.user_id)!,'AVAILABLE','CREDIT',e.amount_v)]));}
  const paidPrize=paid.filter(e=>e.kind==='PRIZE').reduce((n,e)=>n+BigInt(e.amount_v),0n),paidOp=paid.filter(e=>e.kind==='OPERATOR').reduce((n,e)=>n+BigInt(e.amount_v),0n);
  const final=(await tx.query<{proof_hash:string;result_hash:string}>('SELECT proof_hash,result_hash FROM wallet.sandbox_financial_finality WHERE instance_id=$1',[id])).rows[0];
  const plan=(await tx.query<{result_hash:string;plan_hash:string;awards:Award[]}>('SELECT result_hash,plan_hash,awards FROM wallet.sandbox_distribution WHERE instance_id=$1',[id])).rows[0];
  if(plan){if(financialHash({source_hash:c.source_hash,result_hash:plan.result_hash,awards:plan.awards})!==plan.plan_hash||financialHash(paid.map(({kind,source_id,user_id,amount_v,placement})=>({kind,source_id,user_id,amount_v,placement})))!==financialHash(plan.awards)||paid.some(e=>e.source_hash!==plan.plan_hash)||final&&final.result_hash!==plan.result_hash)throw mismatch();}else if(paid.length||requirePaid||final)throw mismatch();
  if((requirePaid||final)&&(paidPrize.toString()!==p.prize_v||paidOp.toString()!==p.operator_v||!allocation))throw mismatch();
  const executions=(await tx.query<{plan_id:string;proposal_id:string;funding_account_id:string;amount_v:string;assessment:{recipients:Array<{user_id:string;increase_v:string}>};proof_hash:string|null;result_hash:string|null}>(`SELECT x.plan_id,x.proposal_id,p.funding_account_id,p.amount_v::text,p.assessment,f.proof_hash,f.result_hash FROM wallet.paid_correction_execution x JOIN wallet.paid_correction_plan p ON p.id=x.plan_id LEFT JOIN wallet.paid_correction_finality f ON f.plan_id=x.plan_id WHERE x.instance_id=$1 ORDER BY x.plan_id`,[id])).rows;
  if(executions.length>1)throw mismatch();let correctionSpent=0n;const correctionManifest=[];
  for(const x of executions){
   if(!final||x.funding_account_id!==accounts.PLATFORM||(!x.proof_hash&&pendingCorrection!==x.plan_id))throw mismatch();
   const payments=(await tx.query<{user_id:string;account_id:string;amount_v:string;journal_id:string}>('SELECT user_id,account_id,amount_v::text,journal_id FROM wallet.paid_correction_payment WHERE plan_id=$1 ORDER BY user_id',[x.plan_id])).rows;
   const expected=x.assessment.recipients.filter(r=>BigInt(r.increase_v)>0n);
   if(payments.length!==expected.length||payments.reduce((sum,r)=>sum+BigInt(r.amount_v),0n)!==BigInt(x.amount_v))throw mismatch();
   for(const payment of payments){if(!expected.some(r=>r.user_id===payment.user_id&&r.increase_v===payment.amount_v)||payment.account_id!==wallets.get(payment.user_id))throw mismatch();journals.push(await this.assertJournalWithin(tx,payment.journal_id,`PC_PAY:${x.proposal_id}:${payment.user_id}`,'TOURNAMENT_SETTLEMENT',[line(accounts.PLATFORM,'AVAILABLE','DEBIT',payment.amount_v),line(payment.account_id,'AVAILABLE','CREDIT',payment.amount_v)]));}
   correctionSpent+=BigInt(x.amount_v);correctionManifest.push({plan_id:x.plan_id,proposal_id:x.proposal_id,amount_v:x.amount_v,payments});
  }
  const balances:Record<string,string>={};
  for(const [bucket,account] of Object.entries(accounts)){const entries=(await tx.query<{bucket:string;direction:string;amount_v:string;transaction_id:string}>('SELECT bucket,direction,amount_v::text,transaction_id FROM wallet.ledger_entry WHERE account_id=$1 ORDER BY seq',[account])).rows;
   if(entries.some(e=>e.bucket!=='AVAILABLE'||!journals.includes(e.transaction_id)))throw mismatch();
   const balance=entries.reduce((n,e)=>n+(e.direction==='CREDIT'?1n:-1n)*BigInt(e.amount_v),0n),expectedBalance=!allocation?(bucket==='REVENUE'?BigInt(p.expected_gross_v):0n):bucket==='PRIZE'?BigInt(p.prize_v)-paidPrize:bucket==='OPERATOR'?BigInt(p.operator_v)-paidOp:bucket==='PLATFORM'?BigInt(p.platform_v)-correctionSpent:0n;
   if(balance<0n||balance!==expectedBalance)throw mismatch();balances[bucket]=balance.toString();}
  const baseBalances={...balances,PLATFORM:(BigInt(balances.PLATFORM!)+correctionSpent).toString()};
  const originalProofHash=financialHash({source_hash:c.source_hash,items,allocation:allocation??null,plan:plan??null,paid,accounts,balances:baseBalances});if(final&&final.proof_hash!==originalProofHash)throw mismatch();
  const proofHash=executions.length?financialHash({original_proof_hash:originalProofHash,corrections:correctionManifest,balances}):originalProofHash;
  if(executions[0]?.proof_hash&&executions[0].proof_hash!==proofHash)throw mismatch();
  return {capture:c,accounts,allocated:!!allocation,proofHash,originalProofHash,settled:!!final,balances};
 }
 async assertFinalWithin(tx:Transaction,id:string,queue:string,gross:string,expected:{termsId:string;termsHash:string;resultHash:string}){
  const proof=await this.checkWithin(tx,id,true),final=(await tx.query<{terms_id:string;terms_hash:string;result_hash:string}>('SELECT terms_id,terms_hash,result_hash FROM wallet.effective_sandbox_financial_finality WHERE instance_id=$1',[id])).rows[0];
  if(!final||proof.capture.queue_id!==queue||proof.capture.source.tournament.pricing.expected_gross_v!==gross||final.terms_id!==expected.termsId||final.terms_hash!==expected.termsHash||final.result_hash!==expected.resultHash||proof.capture.terms_id!==expected.termsId||proof.capture.terms_hash!==expected.termsHash)throw mismatch();
 }
 async attentionWithin(tx:Transaction,store:FoundationStore,id:string,actor:string,correlation:string,code:string){
  const fingerprint=financialHash({instance_id:id,reason_code:code});const inserted=await tx.query('INSERT INTO wallet.sandbox_finance_attention(instance_id,reason_code,fingerprint) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING instance_id',[id,code,fingerprint]);
  if(inserted.rowCount)await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'FINANCE_ATTENTION',resourceType:'SANDBOX_FUND',resourceId:id,correlationId:correlation,metadata:{reason_code:code,fingerprint}});
  return {instance_id:id,status:'FINANCE_ATTENTION',reason_code:code};
 }
}
