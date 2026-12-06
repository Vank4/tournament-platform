import {Inject,Injectable,ForbiddenException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {NoShowOutcomeSource} from '../../tournament/application/no-show-outcome-source.js';
import {NoShowWalletStore} from './no-show-wallet-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {uuid,strictFields} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
type Action='read'|'settle'|'reconcile';
@Injectable()
export class NoShowWalletService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(NoShowOutcomeSource) private readonly source:NoShowOutcomeSource,@Inject(NoShowWalletStore) private readonly funds:NoShowWalletStore){}
 async command(authorization:string|undefined,id:string,action:Action,value:unknown,key:string|undefined,correlation:string){
  const instance=uuid(id).toLowerCase();strictFields(value,[],[]);const mutationKey=action==='read'?undefined:idempotencyKey(key);
  const users=await this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,_store,sid)=>{await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');return this.source.discoverWithin(tx,instance);});
  return this.auth.withSessionActors(authorization,users,async(tx,actor,store,sid)=>{
   await this.auth.requireStaffWithin(tx,actor,sid,'FINANCE');await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');if(users.includes(actor))throw new ForbiddenException('Independent finance staff required');await this.auth.limit('no-show-finance-actor',actor);
   const sealed=await this.source.sealedWithin(tx,instance);if((await this.source.discoverWithin(tx,instance)).join()!==users.join())throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
   const old=await this.funds.loadWithin(tx,instance);let current:Awaited<ReturnType<NoShowWalletStore['checkWithin']>>|undefined;
   if(old)try{current=await this.funds.checkWithin(tx,instance,sealed.outcome_id,sealed.source_hash);}catch(error){if(action!=='reconcile'||!(error instanceof ApplicationError)||error.code!=='NO_SHOW_FINANCE_MISMATCH')throw error;}
   if(action==='read'){if(!current)throw new ApplicationError('NO_SHOW_FINANCE_NOT_READY');return current;}
   return (await store.executeOnceWithin(tx,{actorId:actor,command:`NO_SHOW_FINANCE_${action}:${instance}`,key:mutationKey!,requestHash:hashToken('{}')},async()=>{
    if(action==='settle'){
     const result=current??await this.funds.createWithin(tx,store,{instance,outcome_id:sealed.outcome_id,source:sealed.source,source_hash:sealed.source_hash,actor,correlation});
     if(!old){await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'SANDBOX_NO_SHOW_SETTLED',resourceType:'NO_SHOW_SETTLEMENT',resourceId:result.settlement_id,correlationId:correlation,metadata:{instance_id:instance,outcome_id:sealed.outcome_id,source_hash:sealed.source_hash}});await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'SANDBOX_NO_SHOW_SETTLED',eventVersion:1,aggregateType:'NO_SHOW_SETTLEMENT',aggregateId:result.settlement_id,aggregateVersion:'1',correlationId:correlation,occurredAt:new Date().toISOString(),payload:{settlement_id:result.settlement_id,instance_id:instance}});}return {status:200,body:result};
    }
    if(!old)throw new ApplicationError('NO_SHOW_FINANCE_NOT_READY');if(current)return {status:200,body:current};
    const fingerprint=hashToken(sealed.source_hash+':NO_SHOW_FINANCE_MISMATCH'),added=await tx.query('INSERT INTO wallet.no_show_finance_attention(instance_id,fingerprint) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING instance_id',[instance,fingerprint]);
    if(added.rowCount){await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'NO_SHOW_FINANCE_ATTENTION',resourceType:'NO_SHOW_SETTLEMENT',resourceId:old.id,correlationId:correlation,metadata:{instance_id:instance,reason_code:'NO_SHOW_FINANCE_MISMATCH'}});await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'NO_SHOW_FINANCE_ATTENTION',eventVersion:1,aggregateType:'NO_SHOW_FINANCE_ATTENTION',aggregateId:old.id,aggregateVersion:'1',correlationId:correlation,occurredAt:new Date().toISOString(),payload:{settlement_id:old.id}});}
    return {status:200,body:{instance_id:instance,status:'FINANCE_ATTENTION',reason_code:'NO_SHOW_FINANCE_MISMATCH',financial_finality:false}};
   })).body;
  }).catch(error=>{if((error as {code?:string}).code==='P0026')throw new ApplicationError('NO_SHOW_FINANCE_NOT_READY');throw error;});
 }
}
