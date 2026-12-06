import {ForbiddenException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {PostCompensationSourcePort} from '../../moderation/application/post-compensation-source-port.js';
import {ExceptionPgLedger} from './exception-pg-ledger.js';
import {SandboxLedgerPort} from './sandbox-ledger-port.js';
import {fundedCompensation,type PostCompensationSource} from '../domain/post-compensation-plan.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {uuid} from '../../../shared/security/staff-mutation.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import type {SandboxJournal} from '../domain/sandbox-journal.js';
import {NoShowWalletStore} from './no-show-wallet-store.js';
type Plan={id:string;case_id:string;instance_id:string;source:PostCompensationSource;source_hash:string;maker_id:string};
/** Explicit authenticated commands only; no automatic payout or provider proof. */
@Injectable()
export class PostCompensationService {
 private readonly ledger=new ExceptionPgLedger();
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(PostCompensationSourcePort) private readonly cases:PostCompensationSourcePort,@Inject(NoShowWalletStore) private readonly funds:NoShowWalletStore){}
 private async reconcile(tx:Transaction,s:PostCompensationSource){
  const original=(await tx.query<{manifest:SandboxJournal[];receipt:Record<string,unknown>}>('SELECT manifest,receipt FROM wallet.exception_execution_receipt WHERE instance_id=$1',[s.instance_id])).rows[0];
  if(!original||original.receipt.proof_hash!==s.original_proof_hash||!Array.isArray(original.manifest)||original.manifest.length>2048)throw new ApplicationError('NO_SHOW_FINANCE_MISMATCH');
  const accounts=(await tx.query<{account_id:string}>('SELECT account_id FROM wallet.exception_fund_account WHERE instance_id=$1 ORDER BY account_id',[s.instance_id])).rows.map(x=>x.account_id);if(accounts.length!==4)throw new ApplicationError('NO_SHOW_FINANCE_MISMATCH');
  const expected=new Map(accounts.map(a=>[a,0n])),allowed:string[]=[];
  for(const ref of original.manifest){const j=await this.ledger.journal(tx,ref.reference);if(j.purpose!==ref.purpose||JSON.stringify(j.lines)!==JSON.stringify(ref.lines))throw new ApplicationError('NO_SHOW_FINANCE_MISMATCH');allowed.push(j.reference);for(const l of j.lines)if(expected.has(l.accountId))expected.set(l.accountId,expected.get(l.accountId)!+(l.direction==='CREDIT'?1n:-1n)*BigInt(l.amountV));}
  const corrections=(await tx.query<{source:PostCompensationSource;journal_id:string}>(`SELECT p.source,e.journal_id FROM wallet.post_compensation_execution e JOIN wallet.post_compensation_plan p ON p.id=e.plan_id WHERE e.instance_id=$1 ORDER BY e.obligation_id LIMIT 1281`,[s.instance_id])).rows;if(corrections.length>1280)throw new ApplicationError('NO_SHOW_FINANCE_MISMATCH');
  for(const c of corrections){const j=await this.ledger.journal(tx,`EX_POST_WAIVER:${c.source.obligation_id}`),p=fundedCompensation(c.source,{[c.source.platform_account]:c.source.refund_base_v,...(c.source.surplus_account?{[c.source.surplus_account]:c.source.refund_surplus_v}:{})});if(j.id!==c.journal_id||j.purpose!=='TOURNAMENT_SETTLEMENT'||JSON.stringify(j.lines)!==JSON.stringify(p.lines))throw new ApplicationError('NO_SHOW_FINANCE_MISMATCH');allowed.push(j.reference);for(const l of j.lines)if(expected.has(l.accountId))expected.set(l.accountId,expected.get(l.accountId)!+(l.direction==='CREDIT'?1n:-1n)*BigInt(l.amountV));}
  if((await tx.query(`SELECT 1 FROM wallet.ledger_entry l JOIN wallet.ledger_transaction j ON j.id=l.transaction_id WHERE l.account_id=ANY($1::uuid[]) AND (l.bucket<>'AVAILABLE' OR NOT(j.business_reference=ANY($2::text[]))) LIMIT 1`,[accounts,allowed])).rowCount)throw new ApplicationError('NO_SHOW_FINANCE_MISMATCH');
  const balances=await this.ledger.balances(tx,accounts);for(const [a,v]of expected)if(v<0n||v!==BigInt(balances[a]!))throw new ApplicationError('NO_SHOW_FINANCE_MISMATCH');
  const h=await this.funds.loadWithin(tx,s.instance_id);if(!h)throw new ApplicationError('NO_SHOW_FINANCE_NOT_READY');await this.funds.checkWithin(tx,s.instance_id,h.outcome_id,h.source_hash);
 }
 async command(authorization:string|undefined,action:'PLAN'|'APPROVE'|'EXECUTE',id:string,keyHeader:string|undefined,correlation:string){
  const target=uuid(id).toLowerCase(),key=idempotencyKey(keyHeader);
  for(let attempt=0;;attempt++)try{
   const found=await this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,_store,sid)=>{
    for(const cap of ['MODERATION','TOURNAMENT_OPERATIONS'])await this.auth.requireStaffWithin(tx,actor,sid,cap);
    await this.auth.limit('post-compensation',actor);
    const caseId=action==='PLAN'?target:(await tx.query<{case_id:string}>('SELECT case_id FROM wallet.post_compensation_plan WHERE id=$1',[target])).rows[0]?.case_id;
    if(!caseId)throw new NotFoundException();return {caseId,...await this.cases.within(tx,caseId)};
   });
   return await this.auth.withSessionActors(authorization,found.users,async(tx,actor,store,sid)=>{
    for(const cap of ['FINANCE','MODERATION','TOURNAMENT_OPERATIONS'])await this.auth.requireStaffWithin(tx,actor,sid,cap);
    if(found.users.includes(actor))throw new ForbiddenException('Independent finance staff required');
    await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('exception:'||$1::text,0))",[found.instance_id]);
    const current=await this.cases.within(tx,found.caseId);if(current.users.join()!==found.users.join()||current.instance_id!==found.instance_id)throw new ApplicationError('EXCEPTION_CASE_CONFLICT');
    const source=(await tx.query<{source:PostCompensationSource}>('SELECT wallet.read_post_compensation_source($1) source',[found.caseId])).rows[0]!.source;
    const sourceHash=(await tx.query<{hash:string}>("SELECT encode(public.digest($1::jsonb::text,'sha256'),'hex') hash",[source])).rows[0]!.hash;
    await this.reconcile(tx,source);
    const p=action==='PLAN'?undefined:(await tx.query<Plan>('SELECT * FROM wallet.post_compensation_plan WHERE id=$1 FOR UPDATE',[target])).rows[0];
    if(action!=='PLAN'&&(!p||p.source_hash!==sourceHash))throw new ApplicationError('EXCEPTION_CASE_CONFLICT');
    if(action==='APPROVE'&&p!.maker_id===actor)throw new ForbiddenException('Maker cannot approve own financial plan');
    const old=(await tx.query<{receipt:Record<string,unknown>;journal_id:string}>('SELECT receipt,journal_id FROM wallet.post_compensation_execution WHERE obligation_id=$1',[source.obligation_id])).rows[0];
    if(old){const j=await this.ledger.journal(tx,`EX_POST_WAIVER:${source.obligation_id}`),expected=fundedCompensation(source,{[source.platform_account]:source.refund_base_v,...(source.surplus_account?{[source.surplus_account]:source.refund_surplus_v}:{})});if(j.id!==old.journal_id||j.purpose!=='TOURNAMENT_SETTLEMENT'||JSON.stringify(j.lines)!==JSON.stringify(expected.lines))throw new ApplicationError('NO_SHOW_FINANCE_MISMATCH');return old.receipt;}
    const accounts=[source.platform_account,source.user_account,...(source.surplus_account?[source.surplus_account]:[])];await this.ledger.lock(tx,accounts);
    const funding=fundedCompensation(source,await this.ledger.balances(tx,accounts));
    if(action!=='PLAN'&&!funding.funded){await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'POST_COMPENSATION_FUNDING_ATTENTION',resourceType:'PENALTY_OBLIGATION',resourceId:source.obligation_id,correlationId:correlation,metadata:{case_id:found.caseId}});return {status:'FINANCE_ATTENTION',obligation_id:source.obligation_id};}
    return (await store.executeOnceWithin(tx,{actorId:actor,command:`POST_COMPENSATION_${action}:${target}`,key,requestHash:hashToken('{}')},async()=>{
     let result:Record<string,unknown>;
     if(action==='PLAN'){const plan=randomUUID();await tx.query("INSERT INTO wallet.post_compensation_plan(id,case_id,instance_id,source,source_hash,maker_id,session_id) VALUES($1,$2,$3,$4,$5,$6,$7)",[plan,found.caseId,found.instance_id,source,sourceHash,actor,sid]);result={plan_id:plan,source_hash:sourceHash,refund_v:source.refund_v,funded:funding.funded};}
     else if(action==='APPROVE'){await tx.query('INSERT INTO wallet.post_compensation_approval(plan_id,checker_id,session_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[target,actor,sid]);result={plan_id:target,status:'APPROVED',source_hash:sourceHash};}
     else{
      if(!(await tx.query('SELECT 1 FROM wallet.post_compensation_approval WHERE plan_id=$1',[target])).rowCount)throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');
      const journal=await new SandboxLedgerPort().postWithin(tx,store,actor,correlation,{reference:`EX_POST_WAIVER:${source.obligation_id}`,purpose:'TOURNAMENT_SETTLEMENT',lines:funding.lines});
      result=(await tx.query<{receipt:Record<string,unknown>}>(`INSERT INTO wallet.post_compensation_execution(obligation_id,plan_id,instance_id,user_id,refund_v,refund_base_v,refund_surplus_v,journal_id,executor_id,session_id,receipt) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'{}') RETURNING receipt`,[source.obligation_id,target,found.instance_id,source.user_id,source.refund_v,source.refund_base_v,source.refund_surplus_v,journal.id,actor,sid])).rows[0]!.receipt;
      await this.reconcile(tx,source);
      await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'POST_EXECUTION_COMPENSATED',eventVersion:1,aggregateType:'POST_EXECUTION_COMPENSATION',aggregateId:source.obligation_id,aggregateVersion:'1',correlationId:correlation,occurredAt:new Date().toISOString(),payload:{obligation_id:source.obligation_id,plan_id:target}});
     }
     await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:`POST_COMPENSATION_${action}`,resourceType:'PENALTY_OBLIGATION',resourceId:source.obligation_id,correlationId:correlation,metadata:{case_id:found.caseId,source_hash:sourceHash}});return {status:200,body:result};
    })).body;
   });
  }catch(error){const code=(error as {code?:string}).code;if(attempt<2&&['40P01','40001'].includes(code??''))continue;if(code==='P0036')throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');throw error;}
 }
}
