import {Inject,Injectable,ForbiddenException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {NoShowOutcomeSource} from '../../tournament/application/no-show-outcome-source.js';
import {registrationTermsHash} from '../../tournament/application/registration-terms-hash.js';
import {NoShowWalletStore} from './no-show-wallet-store.js';
import {walkoverPrizePlan,NoEligiblePrizeRecipient} from '../domain/walkover-prize-plan.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {strictFields,uuid} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
@Injectable()
export class WalkoverDistributionService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(NoShowOutcomeSource) private readonly source:NoShowOutcomeSource,@Inject(NoShowWalletStore) private readonly funds:NoShowWalletStore){}
 async command(authorization:string|undefined,id:string,action:'read'|'plan',body:unknown,key:string|undefined,correlation:string){
  const instance=uuid(id).toLowerCase();strictFields(body,[],[]);const mutationKey=action==='plan'?idempotencyKey(key):undefined;
  const users=await this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,_store,sid)=>{await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');return this.source.discoverWithin(tx,instance);});
  return this.auth.withSessionActors(authorization,users,async(tx,actor,store,sid)=>{
   await this.auth.requireStaffWithin(tx,actor,sid,'FINANCE');await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');if(users.includes(actor))throw new ForbiddenException('Independent finance staff required');await this.auth.limit('walkover-distribution-actor',actor);
   const sealed=await this.source.sealedWithin(tx,instance);if((await this.source.discoverWithin(tx,instance)).join()!==users.join())throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
   if(!sealed.source.exception_settlement||!sealed.source.settlement)throw new ApplicationError('WALKOVER_PRIZE_POLICY_REQUIRED');
   let plan;try{plan=walkoverPrizePlan(sealed.source);}catch(error){throw new ApplicationError(error instanceof NoEligiblePrizeRecipient?'WALKOVER_PRIZE_RECIPIENT_REQUIRED':'WALKOVER_PRIZE_POLICY_REQUIRED');}
   const funding=await this.funds.loadWithin(tx,instance);if(!funding)throw new ApplicationError('NO_SHOW_FINANCE_NOT_READY');await this.funds.checkWithin(tx,instance,sealed.outcome_id,sealed.source_hash);
   const hash=registrationTermsHash({source_hash:sealed.source_hash,policy:plan.policy,awards:plan.awards}),old=(await tx.query<{plan_hash:string;receipt:Record<string,unknown>}>('SELECT plan_hash,receipt FROM wallet.walkover_prize_plan WHERE instance_id=$1',[instance])).rows[0];
   if(old&&old.plan_hash!==hash)throw new ApplicationError('WALKOVER_PRIZE_PLAN_CONFLICT');if(action==='read'){if(!old)throw new ApplicationError('WALKOVER_PRIZE_POLICY_REQUIRED');return old.receipt;}
   return (await store.executeOnceWithin(tx,{actorId:actor,command:`WALKOVER_PRIZE_PLAN:${instance}`,key:mutationKey!,requestHash:hashToken('{}')},async()=>{
    if(old)return {status:200,body:old.receipt};const id=randomUUID(),receipt={id,instance_id:instance,outcome_id:sealed.outcome_id,policy_version:plan.policy.policy_version,prize_v:plan.prize_v,award_count:plan.awards.length,plan_hash:hash,payout_authorized:false,financial_finality:false};
    await tx.query('INSERT INTO wallet.walkover_prize_plan(id,instance_id,outcome_id,no_show_settlement_id,source_hash,policy_version,awards,plan_hash,receipt) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',[id,instance,sealed.outcome_id,funding.id,sealed.source_hash,plan.policy.policy_version,JSON.stringify(plan.awards),hash,receipt]);
    await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'WALKOVER_PRIZE_PLAN_RECORDED',resourceType:'WALKOVER_PRIZE_PLAN',resourceId:id,correlationId:correlation,metadata:{instance_id:instance,source_hash:sealed.source_hash,plan_hash:hash}});
    await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'WALKOVER_PRIZE_PLAN_RECORDED',eventVersion:1,aggregateType:'WALKOVER_PRIZE_PLAN',aggregateId:id,aggregateVersion:'1',correlationId:correlation,occurredAt:new Date().toISOString(),payload:{plan_id:id,instance_id:instance}});return {status:200,body:receipt};
   })).body;
  }).catch(error=>{if((error as {code?:string}).code==='P0027')throw new ApplicationError('WALKOVER_PRIZE_POLICY_REQUIRED');throw error;});
 }
}
