import {randomUUID} from 'node:crypto';
import type {Transaction,FoundationStore} from '../../../infrastructure/persistence/foundation-store.js';
import type {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import type {PostgresWalkoverFinalityPort} from '../../tournament/application/postgres-walkover-finality-port.js';
import type {SandboxCommissionPort} from '../../operation/application/sandbox-commission-port.js';
import type {RegistrationRestrictionPort} from '../../moderation/application/registration-restriction-port.js';
import type {WalkoverTerminalPort} from '../../tournament/application/walkover-terminal-port.js';
import type {UnplayedOutcomePort} from '../../engagement/application/unplayed-outcome-port.js';
import {registrationTermsHash} from '../../tournament/application/registration-terms-hash.js';
import {finalWalkoverEffects} from '../../tournament/application/final-walkover-port.js';
import type {ExceptionExecutionUnit,ExceptionAuthority,ExceptionReceipt} from '../application/execute-exception-settlement.js';
import {exceptionSettlementPlan} from '../domain/exception-settlement.js';
import {exceptionJournals,reconcileExceptionExecution,type ExceptionAccounts} from '../domain/exception-journals.js';
import type {SandboxJournal} from '../domain/sandbox-journal.js';
import {SandboxLedgerPort} from './sandbox-ledger-port.js';
import type {NoShowWalletStore} from './no-show-wallet-store.js';
import {ExceptionPgLedger,exceptionMismatch} from './exception-pg-ledger.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {fundedCompensation,type PostCompensationSource} from '../domain/post-compensation-plan.js';
export type ExceptionExecutionContext={tx:Transaction;store:FoundationStore;actor:string;session:string;instance:string;key:string;correlation:string;users:string[]};
export type ExceptionExecutionPorts={auth:LocalAuthService;finality:PostgresWalkoverFinalityPort;operations:SandboxCommissionPort;restrictions:RegistrationRestrictionPort;funds:NoShowWalletStore;terminal:WalkoverTerminalPort;stats:UnplayedOutcomePort};
export class PostgresExceptionExecutionUnit implements ExceptionExecutionUnit {
 private readonly ledger=new ExceptionPgLedger();private cached?:ExceptionAccounts;private authorityFact?:ExceptionAuthority;private finalityId?:string;
 constructor(private readonly c:ExceptionExecutionContext,private readonly p:ExceptionExecutionPorts){}
 hash=registrationTermsHash;
 async authorizeAndLock(instance:string,key:string){
  if(instance!==this.c.instance||key!==this.c.key||this.c.users.includes(this.c.actor))throw exceptionMismatch();
  await this.p.auth.requireStaffWithin(this.c.tx,this.c.actor,this.c.session,'FINANCE');await this.p.auth.requireStaffWithin(this.c.tx,this.c.actor,this.c.session,'TOURNAMENT_OPERATIONS');
  await this.c.tx.query("SELECT pg_advisory_xact_lock(hashtextextended('exception:'||$1::text,0))",[instance]);
 }
 async authority(instance:string):Promise<ExceptionAuthority>{
  const {tx,store,actor,correlation}=this.c,f=await this.p.finality.within(tx,store,instance,actor,correlation);
  const plan=(await tx.query<{id:string;plan_hash:string;source_hash:string}>('SELECT id,plan_hash,source_hash FROM wallet.walkover_prize_plan WHERE instance_id=$1',[instance])).rows[0];if(!plan||plan.source_hash!==f.source_hash)throw new ApplicationError('WALKOVER_PRIZE_POLICY_REQUIRED');
  const commission=await this.p.operations.completedWithin(tx,instance,f.source.pricing.operator_v),checked=await this.p.funds.checkWithin(tx,instance,f.outcome_id,f.source_hash);
  if(!['COLLECTED','ADJUSTED'].includes(checked.status))throw new ApplicationError('NO_SHOW_FINANCE_NOT_READY');
  // Collection cash authority is stable across its verified transfer into the fund.
  // Transfer/proof metadata changes during execution and is reconciled separately.
  const collection={base_collected_v:checked.base_collected_v,penalty_surplus_collected_v:checked.penalty_surplus_collected_v,outstanding_v:checked.outstanding_v,waived_v:checked.waived_v??'0'};
  const users=[...new Set([...f.source.entries.flatMap(e=>e.members.map(m=>m.user_id)),...(await this.p.operations.identitiesWithin(tx,instance))])].sort();if(users.join()!==this.c.users.join())throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
  this.finalityId=f.finality_id;const a:ExceptionAuthority={instance_id:instance,outcome_id:f.outcome_id,source_hash:f.source_hash,plan_hash:plan.plan_hash,finality_hash:f.finality_hash,revision:f.revision,source:f.source,collection,commission,final:f.final};this.authorityFact=a;return a;
 }
 async existing(instance:string){return (await this.c.tx.query<{receipt:ExceptionReceipt}>('SELECT receipt FROM wallet.exception_execution_receipt WHERE instance_id=$1',[instance])).rows[0]?.receipt;}
 async accounts(a:ExceptionAuthority):Promise<ExceptionAccounts>{
  if(this.cached)return this.cached;const {tx,instance}=this.c;
  const header=(await tx.query<{finality_id:string;commission:unknown}>('SELECT finality_id,commission FROM wallet.exception_execution WHERE instance_id=$1',[instance])).rows[0];
  if(header){if(header.finality_id!==this.finalityId||registrationTermsHash(header.commission)!==registrationTermsHash(a.commission))throw exceptionMismatch();}
  else{const plan=(await tx.query<{id:string}>('SELECT id FROM wallet.walkover_prize_plan WHERE instance_id=$1',[instance])).rows[0]!;await tx.query('INSERT INTO wallet.exception_execution(instance_id,finality_id,plan_id,commission) VALUES($1,$2,$3,$4)',[instance,this.finalityId,plan.id,a.commission]);await tx.query('SELECT wallet.provision_exception_accounts($1)',[instance]);}
  const rows=(await tx.query<{kind:string;account_id:string}>(`SELECT f.kind,f.account_id FROM wallet.exception_fund_account f JOIN wallet.wallet_account a ON a.id=f.account_id WHERE f.instance_id=$1 AND a.account_type='SANDBOX_CLEARING' AND a.currency='FAKE_V' AND a.user_id IS NULL ORDER BY f.kind`,[instance])).rows;
  const revenue=(await tx.query<{kind:string;account_id:string}>(`SELECT n.kind,n.account_id FROM wallet.no_show_revenue_account n JOIN wallet.no_show_settlement s ON s.id=n.settlement_id WHERE s.instance_id=$1 ORDER BY n.kind`,[instance])).rows;
  if(rows.length!==4||revenue.length!==2)throw exceptionMismatch();
  const users=await this.ledger.wallets(tx,[...a.source.entries.flatMap(e=>e.members.map(m=>m.user_id)),...(a.commission?[a.commission.user_id]:[])]);
  const funds=Object.fromEntries(rows.map(r=>[r.kind,r.account_id]));const accounts={revenue:funds.revenue!,prize:funds.prize!,operator:funds.operator!,platform:funds.platform!,losing_base:revenue.find(r=>r.kind==='BASE_TEAM_REVENUE')!.account_id,losing_surplus:revenue.find(r=>r.kind==='NO_SHOW_PENALTY_REVENUE')!.account_id,users};
  await this.ledger.lock(tx,[...Object.values(users),...rows.map(r=>r.account_id),...revenue.map(r=>r.account_id)]);this.cached=accounts;return accounts;
 }
 private async holds(a:ExceptionAuthority,captures:ReturnType<typeof exceptionSettlementPlan>['captures'],captured:boolean){
  const accounts=await this.accounts(a);for(const c of captures){
   const h=(await this.c.tx.query<{status:string;user_id:string;queue_id:string;team_id:string;amount_v:string;ledger_transaction_id:string;capture_transaction_id:string|null;release_transaction_id:string|null}>('SELECT *,amount_v::text FROM wallet.participation_hold WHERE id=$1 FOR UPDATE',[c.hold_id])).rows[0];
   const original=await this.ledger.journal(this.c.tx,`REG_HOLD:${c.hold_id}`),wallet=accounts.users[c.user_id]!;
   const expected=[{accountId:wallet,bucket:'AVAILABLE',direction:'DEBIT',amountV:c.amount_v},{accountId:wallet,bucket:'HELD',direction:'CREDIT',amountV:c.amount_v}];
   if(!h||h.user_id!==c.user_id||h.queue_id!==a.source.queue_id||h.team_id!==c.team_id||h.amount_v!==c.amount_v||h.status!==(captured?'CAPTURED':'HELD')||h.ledger_transaction_id!==original.id||h.release_transaction_id||original.purpose!=='SANDBOX_INTERNAL_MOVEMENT'||JSON.stringify(original.lines)!==JSON.stringify(expected))throw exceptionMismatch();
   if(captured){if(h.capture_transaction_id!==(await this.ledger.journal(this.c.tx,`EX_CAPTURE:${a.instance_id}:${c.hold_id}`)).id)throw exceptionMismatch();}else if(h.capture_transaction_id)throw exceptionMismatch();
  }
 }
 assertOriginalHolds(a:ExceptionAuthority,c:ReturnType<typeof exceptionSettlementPlan>['captures']){return this.holds(a,c,false);}
 assertCapturedHolds(a:ExceptionAuthority,c:ReturnType<typeof exceptionSettlementPlan>['captures']){return this.holds(a,c,true);}
 async assertRecipients(users:string[]){for(const u of users){await this.p.auth.requireVerifiedActiveActor(this.c.tx,u);await this.p.restrictions.assertFinancialReviewWithin(this.c.tx,u);}}
 post(journal:SandboxJournal){return new SandboxLedgerPort().postWithin(this.c.tx,this.c.store,this.c.actor,this.c.correlation,journal);}
 async captureHold(hold:string,journal:string){if((await this.c.tx.query("UPDATE wallet.participation_hold SET status='CAPTURED',capture_transaction_id=$2,updated_at=clock_timestamp() WHERE id=$1 AND status='HELD' AND capture_transaction_id IS NULL AND release_transaction_id IS NULL RETURNING id",[hold,journal])).rowCount!==1)throw exceptionMismatch();}
 async evidence(instance:string){
  const a=this.authorityFact!,accounts=await this.accounts(a),plan=exceptionSettlementPlan(a.source,a.collection,a.commission),expected=exceptionJournals(instance,plan,accounts),journals=[];
  for(const j of expected)journals.push(await this.ledger.journal(this.c.tx,j.reference));
  const adjustments=(await this.c.tx.query<{source:PostCompensationSource;journal_id:string}>(`SELECT p.source,e.journal_id FROM wallet.post_compensation_execution e JOIN wallet.post_compensation_plan p ON p.id=e.plan_id WHERE e.instance_id=$1 ORDER BY e.obligation_id LIMIT 1281`,[instance])).rows;
  if(adjustments.length>1280)throw exceptionMismatch();const extra:string[]=[];let refundedBase=0n,refundedSurplus=0n;
  for(const c of adjustments){const j=await this.ledger.journal(this.c.tx,`EX_POST_WAIVER:${c.source.obligation_id}`),p=fundedCompensation(c.source,{[c.source.platform_account]:c.source.refund_base_v,...(c.source.surplus_account?{[c.source.surplus_account]:c.source.refund_surplus_v}:{})});if(j.id!==c.journal_id||c.source.instance_id!==instance||c.source.platform_account!==accounts.platform||c.source.surplus_account&&c.source.surplus_account!==accounts.losing_surplus||j.purpose!=='TOURNAMENT_SETTLEMENT'||JSON.stringify(j.lines)!==JSON.stringify(p.lines))throw exceptionMismatch();extra.push(j.reference);refundedBase+=BigInt(c.source.refund_base_v);refundedSurplus+=BigInt(c.source.refund_surplus_v);}
  const ids=[accounts.revenue,accounts.prize,accounts.operator,accounts.platform];
  if((await this.c.tx.query(`SELECT 1 FROM wallet.ledger_entry l JOIN wallet.ledger_transaction t ON t.id=l.transaction_id WHERE l.account_id=ANY($1::uuid[]) AND (l.bucket<>'AVAILABLE' OR NOT(t.business_reference=ANY($2::text[]))) LIMIT 1`,[ids,[...expected.map(j=>j.reference),...extra]])).rowCount)throw exceptionMismatch();
  const balances=await this.ledger.balances(this.c.tx,[...ids,accounts.losing_base,accounts.losing_surplus]);
  // Verify the immutable original receipt against its historical balances. Each later
  // debit is separately source-verified above; current balances must remain nonnegative.
  if(BigInt(balances[accounts.platform]!)<0n||BigInt(balances[accounts.losing_surplus]!)<0n)throw exceptionMismatch();
  balances[accounts.platform]=(BigInt(balances[accounts.platform]!)+refundedBase).toString();balances[accounts.losing_surplus]=(BigInt(balances[accounts.losing_surplus]!)+refundedSurplus).toString();
  return {journals,balances};
 }
 async verifyExisting(receipt:ExceptionReceipt,a:ExceptionAuthority){
  const plan=exceptionSettlementPlan(a.source,a.collection,a.commission),accounts=await this.accounts(a);await this.assertRecipients([...new Set(plan.awards.map(v=>v.user_id))]);await this.assertCapturedHolds(a,plan.captures);
  const actual=await this.evidence(a.instance_id),proof=reconcileExceptionExecution(exceptionJournals(a.instance_id,plan,accounts),actual.journals,accounts,plan,actual.balances);
  if(registrationTermsHash({authority:a.finality_hash,plan,proof})!==receipt.proof_hash)throw exceptionMismatch();const effects=finalWalkoverEffects(a.final);await this.p.terminal.assertCompletedWithin(this.c.tx,effects,receipt.proof_hash);await this.p.stats.assertWithin(this.c.tx,effects);
  await this.remember(receipt);
 }
 private async remember(receipt:ExceptionReceipt){await this.c.store.executeOnceWithin(this.c.tx,{actorId:this.c.actor,command:`EXCEPTION_SETTLE:${this.c.instance}`,key:this.c.key,requestHash:registrationTermsHash({})},async()=>({status:200,body:{...receipt}}));}
 async commit(receipt:ExceptionReceipt,a:ExceptionAuthority,effects:ReturnType<typeof finalWalkoverEffects>){
  const accounts=await this.accounts(a),plan=exceptionSettlementPlan(a.source,a.collection,a.commission),manifest=exceptionJournals(a.instance_id,plan,accounts);
  await this.c.tx.query('INSERT INTO wallet.exception_execution_receipt(instance_id,receipt,manifest) VALUES($1,$2,$3)',[a.instance_id,receipt,JSON.stringify(manifest)]);
  await this.p.terminal.completeWithin(this.c.tx,this.c.store,effects,receipt.proof_hash,this.c.actor,this.c.correlation);await this.p.stats.recordWithin(this.c.tx,effects);
  await this.c.store.appendAudit(this.c.tx,{id:randomUUID(),actorId:this.c.actor,action:'EXCEPTION_SETTLED',resourceType:'EXCEPTION_FUND',resourceId:a.instance_id,correlationId:this.c.correlation,metadata:{source_hash:a.source_hash,proof_hash:receipt.proof_hash}});
  await this.c.store.appendOutbox(this.c.tx,{eventId:randomUUID(),eventType:'EXCEPTION_SETTLED',eventVersion:1,aggregateType:'EXCEPTION_FUND',aggregateId:a.instance_id,aggregateVersion:'1',correlationId:this.c.correlation,occurredAt:new Date().toISOString(),payload:{instance_id:a.instance_id,outcome_id:a.outcome_id,proof_hash:receipt.proof_hash}});
  await this.remember(receipt);
 }
}
