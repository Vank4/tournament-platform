import {Inject,Injectable,ForbiddenException,NotFoundException,ConflictException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {PaidResultCorrectionPort} from '../../tournament/application/paid-result-correction-port.js';
import {PaidResultApplyPort} from '../../tournament/application/paid-result-apply-port.js';
import {SandboxCommissionPort} from '../../operation/application/sandbox-commission-port.js';
import {RegistrationRestrictionPort} from '../../moderation/application/registration-restriction-port.js';
import {SandboxSettlementStore} from './sandbox-settlement-store.js';
import {SandboxLedgerPort} from './sandbox-ledger-port.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {uuid,strictFields} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
type Plan={id:string;proposal_id:string;instance_id:string;funding_account_id:string;assessment_hash:string;amount_v:string};
@Injectable()
export class PaidCorrectionExecutionService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(PaidResultCorrectionPort) private readonly results:PaidResultCorrectionPort,@Inject(PaidResultApplyPort) private readonly apply:PaidResultApplyPort,@Inject(SandboxCommissionPort) private readonly operators:SandboxCommissionPort,@Inject(RegistrationRestrictionPort) private readonly restrictions:RegistrationRestrictionPort,@Inject(SandboxSettlementStore) private readonly funds:SandboxSettlementStore){}
 private enabled(){let url:URL;try{url=new URL(process.env.DATABASE_URL??'');}catch{throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');}if(process.env.LOCAL_PAID_CORRECTION_EXECUTION!=='true'||process.env.NODE_ENV!=='test'||process.env.AUTH_LOCAL_ENABLED!=='true'||!['127.0.0.1','localhost'].includes(url.hostname)||!url.pathname.endsWith('_test'))throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');}
 async execute(authorization:string|undefined,id:string,body:unknown,keyHeader:string|undefined,correlation:string){
  id=uuid(id).toLowerCase();strictFields(body,[],[]);const key=idempotencyKey(keyHeader);
  for(let attempt=0;;attempt++)try{
   const found=await this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,_store,sid)=>{for(const cap of ['MODERATION','TOURNAMENT_OPERATIONS'])await this.auth.requireStaffWithin(tx,actor,sid,cap);this.enabled();await this.auth.limit('paid-execution',actor);const p=(await tx.query<Plan>('SELECT * FROM wallet.paid_correction_plan WHERE id=$1',[id])).rows[0];if(!p)throw new NotFoundException();return {plan:p,...await this.results.discoverWithin(tx,p.proposal_id),operators:await this.operators.identitiesWithin(tx,p.instance_id)};});
   return await this.auth.withSessionActors(authorization,[...found.users,...found.operators],async(tx,actor,store,sid)=>{
    for(const cap of ['FINANCE','MODERATION','TOURNAMENT_OPERATIONS'])await this.auth.requireStaffWithin(tx,actor,sid,cap);this.enabled();
    if(found.users.includes(actor)||found.operators.includes(actor))throw new ForbiddenException();
    await tx.query('SELECT id FROM tournament.tournament_instance WHERE id=$1 FOR UPDATE',[found.instance_id]);
    const scope=await this.results.discoverWithin(tx,found.plan.proposal_id);if(scope.users.join()!==found.users.join()||(await this.operators.identitiesWithin(tx,found.instance_id)).join()!==found.operators.join())throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
    if(!(await tx.query<{allowed:boolean}>('SELECT wallet.paid_correction_budget_staff($1,$2,$3) allowed',[actor,sid,found.match_id])).rows[0]?.allowed)throw new ForbiddenException();
    const old=(await tx.query<{receipt:Record<string,unknown>;proof_hash:string}>('SELECT receipt,proof_hash FROM wallet.paid_correction_finality WHERE plan_id=$1',[id])).rows[0];
    if(old){if((await this.funds.checkWithin(tx,found.instance_id,true)).proofHash!==old.proof_hash)throw new ApplicationError('SANDBOX_RECONCILIATION_REQUIRED');return old.receipt;}
    if((await tx.query('SELECT 1 FROM wallet.paid_correction_execution WHERE instance_id=$1',[found.instance_id])).rowCount)throw new ConflictException('Instance correction already executed');
    // Reuse the complete current authenticated source/ledger boundary before any journal.
    await this.results.within(tx,found.plan.proposal_id,actor,sid);const checked=await this.funds.checkWithin(tx,found.instance_id,true);
    if(found.plan.funding_account_id!==checked.accounts.PLATFORM)throw new ApplicationError('SANDBOX_RECONCILIATION_REQUIRED');
    const source=(await tx.query<{assessment:{recipients:Array<{user_id:string;increase_v:string}>}}> ('SELECT assessment FROM wallet.paid_correction_plan WHERE id=$1',[id])).rows[0]!.assessment;
    for(const r of source.recipients.filter(r=>r.increase_v!=='0')){await this.auth.requireVerifiedActiveActor(tx,r.user_id);await this.restrictions.assertFinancialReviewWithin(tx,r.user_id);}
    return (await store.executeOnceWithin(tx,{actorId:actor,command:`PAID_CORRECTION_EXECUTE:${id}`,key,requestHash:hashToken('{}')},async()=>{
     const payments=[];
     for(const r of [...source.recipients].filter(r=>BigInt(r.increase_v)>0n).sort((a,b)=>a.user_id.localeCompare(b.user_id))){
      const account=(await tx.query<{id:string}>("SELECT id FROM wallet.wallet_account WHERE user_id=$1 AND account_type='USER' AND currency='FAKE_V'",[r.user_id])).rows[0];if(!account)throw new ApplicationError('WALLET_NOT_INITIALIZED');
      const j=await new SandboxLedgerPort().postWithin(tx,store,actor,correlation,{reference:`PC_PAY:${found.plan.proposal_id}:${r.user_id}`,purpose:'TOURNAMENT_SETTLEMENT',lines:[{accountId:found.plan.funding_account_id,bucket:'AVAILABLE',direction:'DEBIT',amountV:r.increase_v},{accountId:account.id,bucket:'AVAILABLE',direction:'CREDIT',amountV:r.increase_v}]});payments.push({...r,account:account.id,journal:j.id});
     }
     await tx.query('INSERT INTO wallet.paid_correction_execution(plan_id,proposal_id,instance_id,executor_id,session_id) VALUES($1,$2,$3,$4,$5)',[id,found.plan.proposal_id,found.instance_id,actor,sid]);
     for(const r of payments)await tx.query('INSERT INTO wallet.paid_correction_payment(plan_id,user_id,account_id,amount_v,journal_id) VALUES($1,$2,$3,$4,$5)',[id,r.user_id,r.account,r.increase_v,r.journal]);
     const revised=await this.apply.applyWithin(tx,store,found.plan.proposal_id,actor,sid,correlation),proof=await this.funds.checkWithin(tx,found.instance_id,true,id);
     const original=(await tx.query<{receipt:Record<string,unknown>}>('SELECT receipt FROM wallet.sandbox_financial_finality WHERE instance_id=$1',[found.instance_id])).rows[0]!.receipt;
     const receipt={...original,plan_id:id,correction_id:found.plan.proposal_id,status:'SETTLED',result_set_hash:revised.resultHash,proof_hash:proof.proofHash,original_proof_hash:checked.proofHash,compensation_v:found.plan.amount_v};
     await tx.query('INSERT INTO wallet.paid_correction_finality(plan_id,instance_id,original_proof_hash,proof_hash,result_hash,receipt) VALUES($1,$2,$3,$4,$5,$6)',[id,found.instance_id,checked.proofHash,proof.proofHash,revised.resultHash,receipt]);
     await this.funds.checkWithin(tx,found.instance_id,true);
     await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'PAID_CORRECTION_EXECUTED',resourceType:'PAID_CORRECTION_PLAN',resourceId:id,correlationId:correlation,metadata:{proposal_id:found.plan.proposal_id}});
     await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'PAID_RESULT_CORRECTION_APPLIED',eventVersion:1,aggregateType:'PAID_CORRECTION',aggregateId:found.instance_id,aggregateVersion:'1',correlationId:correlation,occurredAt:new Date().toISOString(),payload:{plan_id:id,correction_id:found.plan.proposal_id}});
     return {status:200,body:receipt};
    })).body;
   });
  }catch(error){const code=(error as {code?:string}).code;if(attempt<2&&['40P01','40001'].includes(code??''))continue;if(['P0046','P0038','P0045'].includes(code??''))throw new ApplicationError('SANDBOX_RECONCILIATION_REQUIRED');throw error;}
 }
}
