import {randomUUID} from 'node:crypto';
import type {CompensationUnit,CompensationSource,CompensationReceipt} from '../application/apply-obligation-compensation.js';
import type {ExceptionExecutionContext} from './postgres-exception-execution-unit.js';
import type {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import type {ExceptionReviewPort} from '../../moderation/application/exception-review-port.js';
import type {NoShowWalletStore} from './no-show-wallet-store.js';
import {registrationTermsHash} from '../../tournament/application/registration-terms-hash.js';
import {obligationCompensationPlan} from '../domain/obligation-compensation.js';
import type {LedgerLine,SandboxJournal} from '../domain/sandbox-journal.js';
import {SandboxLedgerPort} from './sandbox-ledger-port.js';
import {ExceptionPgLedger,exceptionMismatch} from './exception-pg-ledger.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
export class PostgresCompensationUnit implements CompensationUnit {
 private readonly ledger=new ExceptionPgLedger();private metadata?:{base_account_id:string|null;penalty_account_id:string|null};
 constructor(private readonly c:ExceptionExecutionContext&{obligation:string},private readonly auth:LocalAuthService,private readonly reviews:ExceptionReviewPort,private readonly funds:NoShowWalletStore){}
 hash=registrationTermsHash;
 async authorizeAndLock(obligation:string,key:string){
  if(obligation!==this.c.obligation||key!==this.c.key||this.c.users.includes(this.c.actor))throw exceptionMismatch();
  for(const cap of ['FINANCE','MODERATION','TOURNAMENT_OPERATIONS'])await this.auth.requireStaffWithin(this.c.tx,this.c.actor,this.c.session,cap);
  await this.c.tx.query("SELECT pg_advisory_xact_lock(hashtextextended('exception:'||$1::text,0))",[this.c.instance]);
  if((await this.c.tx.query('SELECT 1 FROM wallet.exception_execution WHERE instance_id=$1',[this.c.instance])).rowCount)throw new ApplicationError('EXCEPTION_REOPEN_REQUIRED');
 }
 async source(obligation:string):Promise<CompensationSource>{
  const o=(await this.c.tx.query<{id:string;user_id:string;instance_id:string;principal_v:string;base_due_v:string;penalty_surplus_due_v:string;base_account_id:string|null;penalty_account_id:string|null}>('SELECT *,principal_v::text,base_due_v::text,penalty_surplus_due_v::text FROM wallet.penalty_obligation WHERE id=$1 FOR UPDATE',[obligation])).rows[0];
  if(!o||o.instance_id!==this.c.instance||!this.c.users.includes(o.user_id))throw exceptionMismatch();
  const evidence=await this.reviews.waiverWithin(this.c.tx,obligation,o.user_id);
  const payments=(await this.c.tx.query<{id:string;journal_id:string;sequence:number;amount_v:string;base_v:string;penalty_surplus_v:string}>('SELECT id,journal_id,sequence,amount_v::text,base_v::text,penalty_surplus_v::text FROM wallet.penalty_obligation_payment WHERE obligation_id=$1 ORDER BY sequence LIMIT 10001',[obligation])).rows;
  if(payments.length>10000)throw exceptionMismatch();
  const wallets=await this.ledger.wallets(this.c.tx,[o.user_id]);
  for(const p of payments){const journal=await this.ledger.journal(this.c.tx,`PENALTY:${obligation}:${p.sequence}`),expected:LedgerLine[]=[{accountId:wallets[o.user_id]!,bucket:'AVAILABLE',direction:'DEBIT',amountV:p.amount_v},...(p.base_v!=='0'?[{accountId:o.base_account_id!,bucket:'AVAILABLE' as const,direction:'CREDIT' as const,amountV:p.base_v}]:[]),...(p.penalty_surplus_v!=='0'?[{accountId:o.penalty_account_id!,bucket:'AVAILABLE' as const,direction:'CREDIT' as const,amountV:p.penalty_surplus_v}]:[])];if(journal.id!==p.journal_id||journal.purpose!=='SANDBOX_PENALTY_PAYMENT'||JSON.stringify(journal.lines)!==JSON.stringify(expected))throw exceptionMismatch();}
  this.metadata=o;const fact={obligation_id:o.id,user_id:o.user_id,principal_v:o.principal_v,base_due_v:o.base_due_v,penalty_surplus_due_v:o.penalty_surplus_due_v,payments};
  return {obligation:fact,decision:evidence.decision,revision:evidence.revision,source_hash:registrationTermsHash({obligation:fact,decision:evidence.decision,evidence_hash:evidence.evidence_hash,revision:evidence.revision})};
 }
 async existing(obligation:string){return (await this.c.tx.query<{receipt:CompensationReceipt}>('SELECT receipt FROM wallet.obligation_compensation WHERE obligation_id=$1',[obligation])).rows[0]?.receipt;}
 async accounts(source:CompensationSource){
  const o=this.metadata!,wallets=await this.ledger.wallets(this.c.tx,[source.obligation.user_id]);const ids=[o.base_account_id,o.penalty_account_id].filter((v):v is string=>!!v);
  if((await this.c.tx.query(`SELECT id FROM wallet.wallet_account a WHERE id=ANY($1::uuid[]) AND account_type='SANDBOX_CLEARING' AND currency='FAKE_V' AND user_id IS NULL AND NOT EXISTS(SELECT 1 FROM wallet.sandbox_fund_account f WHERE f.account_id=a.id) AND NOT EXISTS(SELECT 1 FROM wallet.exception_fund_account f WHERE f.account_id=a.id)`,[ids])).rowCount!==new Set(ids).size)throw exceptionMismatch();
  await this.ledger.lock(this.c.tx,[...ids,...Object.values(wallets)]);
  const h=await this.funds.loadWithin(this.c.tx,this.c.instance);if(!h)throw new ApplicationError('NO_SHOW_FINANCE_NOT_READY');await this.funds.checkWithin(this.c.tx,this.c.instance,h.outcome_id,h.source_hash);
  const balances=await this.ledger.balances(this.c.tx,ids);return {user:wallets[source.obligation.user_id]!,base:o.base_account_id,surplus:o.penalty_account_id,base_available_v:o.base_account_id?balances[o.base_account_id]!:'0',surplus_available_v:o.penalty_account_id?balances[o.penalty_account_id]!:'0'};
 }
 post(journal:SandboxJournal){return new SandboxLedgerPort().postWithin(this.c.tx,this.c.store,this.c.actor,this.c.correlation,journal);}
 private async remember(receipt:CompensationReceipt){await this.c.store.executeOnceWithin(this.c.tx,{actorId:this.c.actor,command:`EXCEPTION_COMPENSATE:${this.c.obligation}`,key:this.c.key,requestHash:registrationTermsHash({})},async()=>({status:200,body:{...receipt}}));}
 async verifyExisting(receipt:CompensationReceipt,source:CompensationSource){
  const plan=obligationCompensationPlan(source.obligation,source.decision),accounts=await this.accounts(source);
  if(receipt.journal_id){const j=await this.ledger.journal(this.c.tx,`EX_WAIVER:${this.c.obligation}`),expected:LedgerLine[]=[...(plan.refund_base_v!=='0'?[{accountId:accounts.base!,bucket:'AVAILABLE' as const,direction:'DEBIT' as const,amountV:plan.refund_base_v}]:[]),...(plan.refund_surplus_v!=='0'?[{accountId:accounts.surplus!,bucket:'AVAILABLE' as const,direction:'DEBIT' as const,amountV:plan.refund_surplus_v}]:[]),{accountId:accounts.user,bucket:'AVAILABLE',direction:'CREDIT',amountV:plan.refund_v}];if(j.id!==receipt.journal_id||j.purpose!=='TOURNAMENT_SETTLEMENT'||JSON.stringify(j.lines)!==JSON.stringify(expected))throw exceptionMismatch();}else if(plan.refund_v!=='0')throw exceptionMismatch();await this.remember(receipt);
 }
 async commit(receipt:CompensationReceipt,source:CompensationSource,plan:ReturnType<typeof obligationCompensationPlan>){
  await this.c.tx.query('INSERT INTO wallet.obligation_compensation(obligation_id,decision_id,user_id,plan_hash,write_off_v,refund_v,refund_base_v,refund_surplus_v,journal_id,receipt) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[plan.obligation_id,plan.decision_id,plan.user_id,receipt.plan_hash,plan.write_off_v,plan.refund_v,plan.refund_base_v,plan.refund_surplus_v,receipt.journal_id,receipt]);
  const h=await this.funds.loadWithin(this.c.tx,this.c.instance);if(!h)throw new ApplicationError('NO_SHOW_FINANCE_NOT_READY');await this.funds.checkWithin(this.c.tx,this.c.instance,h.outcome_id,h.source_hash);
  await this.c.store.appendAudit(this.c.tx,{id:randomUUID(),actorId:this.c.actor,action:'OBLIGATION_COMPENSATED',resourceType:'PENALTY_OBLIGATION',resourceId:plan.obligation_id,correlationId:this.c.correlation,metadata:{decision_id:plan.decision_id,plan_hash:receipt.plan_hash}});
  await this.c.store.appendOutbox(this.c.tx,{eventId:randomUUID(),eventType:'OBLIGATION_COMPENSATED',eventVersion:1,aggregateType:'PENALTY_OBLIGATION',aggregateId:plan.obligation_id,aggregateVersion:String(source.obligation.payments.length+1),correlationId:this.c.correlation,occurredAt:new Date().toISOString(),payload:{obligation_id:plan.obligation_id,decision_id:plan.decision_id}});await this.remember(receipt);
 }
}
