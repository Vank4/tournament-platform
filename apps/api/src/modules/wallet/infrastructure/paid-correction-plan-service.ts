import {Inject,Injectable,ForbiddenException,NotFoundException,ConflictException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {PaidResultAssessmentService} from './paid-result-assessment-service.js';
import {strictFields,uuid} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
type Plan={id:string;proposal_id:string;instance_id:string;funding_account_id:string;amount_v:string;assessment:unknown;maker_id:string};
@Injectable()
export class PaidCorrectionPlanService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(PaidResultAssessmentService) private readonly assessments:PaidResultAssessmentService){}
 async command(authorization:string|undefined,action:'PLAN'|'APPROVE'|'RELEASE',id:string,body:unknown,keyHeader:string|undefined,correlation:string){
  const target=uuid(id).toLowerCase(),key=idempotencyKey(keyHeader),b=action==='PLAN'?strictFields(body,['funding_account_id'],['funding_account_id']):strictFields(body,[],[]),account=action==='PLAN'?uuid(b.funding_account_id).toLowerCase():undefined;
  for(let attempt=0;;attempt++)try{
   const plan=action==='PLAN'?undefined:await this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,_store,sid)=>{for(const cap of ['MODERATION','TOURNAMENT_OPERATIONS'])await this.auth.requireStaffWithin(tx,actor,sid,cap);const p=(await tx.query<Plan>('SELECT * FROM wallet.paid_correction_plan WHERE id=$1',[target])).rows[0];if(!p)throw new NotFoundException();return p;});
   if(action==='RELEASE')return await this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,store,sid)=>{
    for(const cap of ['MODERATION','TOURNAMENT_OPERATIONS'])await this.auth.requireStaffWithin(tx,actor,sid,cap);await this.auth.limit('paid-budget-release',actor);
    return (await store.executeOnceWithin(tx,{actorId:actor,command:`PAID_CORRECTION_RELEASE:${target}`,key,requestHash:hashToken('{}')},async()=>{
     await tx.query('SELECT id FROM tournament.tournament_instance WHERE id=$1 FOR UPDATE',[plan!.instance_id]);
     if((await tx.query('SELECT 1 FROM wallet.paid_correction_execution WHERE plan_id=$1',[target])).rowCount)throw new ConflictException('Executed budget cannot be released');
     if(!(await tx.query('SELECT 1 FROM wallet.paid_correction_budget_approval WHERE plan_id=$1',[target])).rowCount)throw new ConflictException('Approved budget required');
     await tx.query('INSERT INTO wallet.paid_correction_budget_release(plan_id,actor_id,session_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[target,actor,sid]);
     await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'PAID_CORRECTION_BUDGET_RELEASE',resourceType:'PAID_CORRECTION_PLAN',resourceId:target,correlationId:correlation,metadata:{}});
     return {status:200,body:{plan_id:target,status:'RELEASED',execution_allowed:false}};
    })).body;
   });
   return await this.assessments.withAssessment(authorization,plan?.proposal_id??target,async(tx,actor,store,sid,assessment)=>{
    if(assessment.payment_stage!=='SETTLED'||assessment.additional_funding_required_v==='0')throw new ApplicationError('SANDBOX_SETTLEMENT_NOT_READY');
    if(action==='APPROVE'&&plan!.maker_id===actor)throw new ForbiddenException('Independent budget checker required');
    if(plan&&(await tx.query('SELECT 1 FROM wallet.paid_correction_budget_release WHERE plan_id=$1',[plan.id])).rowCount)throw new ConflictException('Budget released');
    return (await store.executeOnceWithin(tx,{actorId:actor,command:`PAID_CORRECTION_${action}:${target}`,key,requestHash:hashToken(JSON.stringify(action==='PLAN'?{funding_account_id:account}:{}))},async()=>{
     let result:Record<string,unknown>;
     if(action==='PLAN'){
      const row=(await tx.query<{id:string;assessment_hash:string}>("INSERT INTO wallet.paid_correction_plan(id,proposal_id,instance_id,funding_account_id,amount_v,assessment,assessment_hash,maker_id,session_id) VALUES($1,$2,$3,$4,$5,$6,repeat('0',64),$7,$8) RETURNING id,assessment_hash",[randomUUID(),target,assessment.instance_id,account,assessment.additional_funding_required_v,assessment,actor,sid])).rows[0]!;
      result={plan_id:row.id,assessment_hash:row.assessment_hash,funding_account_id:account,amount_v:assessment.additional_funding_required_v,status:'PENDING_REVIEW',execution_allowed:false};
     }else{
      await tx.query('INSERT INTO wallet.paid_correction_budget_approval(plan_id,checker_id,session_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[target,actor,sid]);
      result={plan_id:target,status:'BUDGET_APPROVED',execution_allowed:false};
     }
     await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:`PAID_CORRECTION_${action}`,resourceType:'PAID_CORRECTION_PLAN',resourceId:String(result.plan_id),correlationId:correlation,metadata:{proposal_id:assessment.proposal_id}});
     return {status:200,body:result};
    })).body;
   });
  }catch(error){const code=(error as {code?:string}).code;if(attempt<2&&['40P01','40001'].includes(code??''))continue;if(code==='P0045')throw new ApplicationError('SANDBOX_SETTLEMENT_NOT_READY');throw error;}
 }
}
