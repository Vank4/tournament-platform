import {Inject,Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {SandboxSettlementSource} from '../../tournament/application/sandbox-settlement-source.js';
import {SandboxCommissionPort} from '../../operation/application/sandbox-commission-port.js';
import {RegistrationRestrictionPort} from '../../moderation/application/registration-restriction-port.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {uuid} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {equalPrizeShares,prizeForTiedRange} from '../domain/sandbox-settlement.js';
import {SandboxSettlementStore,financialHash,type Award} from './sandbox-settlement-store.js';

type Action='capture'|'allocate'|'settle'|'reconcile'|'read';
@Injectable()
export class SandboxSettlementService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(SandboxSettlementSource) private readonly tournaments:SandboxSettlementSource,
  @Inject(SandboxCommissionPort) private readonly operations:SandboxCommissionPort,@Inject(RegistrationRestrictionPort) private readonly restrictions:RegistrationRestrictionPort,
  @Inject(SandboxSettlementStore) private readonly funds:SandboxSettlementStore){}
 private async authorize(authorization:string|undefined){await this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,_store,sid)=>{await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');await this.auth.limit('sandbox-settlement-actor',actor);});}
 async command(authorization:string|undefined,action:Action,id:string,key:string|undefined,correlation:string){
  const instance=uuid(id).toLowerCase(),mutationKey=action==='read'?undefined:idempotencyKey(key);await this.authorize(authorization);
  for(let attempt=0;;attempt++)try{
   const discovery=await this.auth.withSystemTransaction(async tx=>({players:await this.tournaments.discoverWithin(tx,instance),operators:await this.operations.identitiesWithin(tx,instance)}));
   if(discovery.players.length>1280||discovery.operators.length>128)throw new ApplicationError('SANDBOX_SETTLEMENT_SOURCE_REQUIRED');
   return await this.auth.withSessionActors(authorization,[...discovery.players,...discovery.operators],async(tx,actor,store,sid)=>{
    await this.auth.requireStaffWithin(tx,actor,sid,'FINANCE');await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');
    const facts=await this.tournaments.factsWithin(tx,instance);
    if((await this.tournaments.discoverWithin(tx,instance)).join()!==discovery.players.join()||(await this.operations.identitiesWithin(tx,instance)).join()!==discovery.operators.join())throw new ApplicationError('SANDBOX_SETTLEMENT_NOT_READY');
    const work=async():Promise<Record<string,unknown>>=>{
     const old=await this.funds.loadWithin(tx,instance);
     if(old&&!['IN_PROGRESS','COMPLETED'].includes(facts.status))throw new ApplicationError('SANDBOX_RECONCILIATION_REQUIRED');
     if(old&&financialHash(old.source.tournament)!==financialHash(facts.source))throw new ApplicationError('SANDBOX_RECONCILIATION_REQUIRED');
     if(action==='read'){if(!old)return {instance_id:instance,status:'NOT_CAPTURED'};const checked=await this.funds.checkWithin(tx,instance);return {instance_id:instance,status:checked.settled?'SETTLED':checked.allocated?'ALLOCATED':'CAPTURED',gross_v:facts.source.pricing.expected_gross_v,balances:checked.balances,proof_hash:checked.proofHash};}
     let receipt:Record<string,unknown>;
     if(action==='capture'){
      if(old){await this.funds.checkWithin(tx,instance);return old.receipt;}
      const start=await this.tournaments.assertStartedWithin(tx,facts),commission=await this.operations.captureWithin(tx,instance,facts.source.pricing.operator_v);
      receipt=await this.funds.captureWithin(tx,store,facts.source,commission,start,actor,correlation);
     }else{
      if(!old)throw new ApplicationError('SANDBOX_SETTLEMENT_NOT_READY');
      if(action==='allocate')receipt=await this.funds.allocateWithin(tx,store,instance,actor,correlation);
      else if(action==='reconcile'){const checked=await this.funds.checkWithin(tx,instance);return {instance_id:instance,status:'RECONCILED',financially_final:checked.settled,proof_hash:checked.proofHash,balances:checked.balances};}
      else{
       const existing=(await tx.query<{receipt:Record<string,unknown>;result_hash:string}>('SELECT receipt,result_hash FROM wallet.effective_sandbox_financial_finality WHERE instance_id=$1',[instance])).rows[0];
       if(existing){if(existing.result_hash!==facts.finalHash)throw new ApplicationError('SANDBOX_RECONCILIATION_REQUIRED');await this.funds.checkWithin(tx,instance,true);return existing.receipt;}
       const final=await this.tournaments.finalWithin(tx,facts),awards:Award[]=[];
       for(const rank of final.placements){const entry=facts.source.entries.find(e=>e.id===rank.entry_id)!;let amount:string;try{amount=prizeForTiedRange(facts.source.settlement.prize_positions,rank.from,rank.to);}catch{throw new ApplicationError('SANDBOX_SETTLEMENT_SOURCE_REQUIRED');}
        for(const share of equalPrizeShares(amount,entry.members.map(m=>m.user_id)))awards.push({kind:'PRIZE',source_id:entry.id,user_id:share.user_id,amount_v:share.amount_v,placement:rank.from});}
       if(old.source.commission){await this.operations.assertCompletedWithin(tx,instance,old.source.commission);awards.push({kind:'OPERATOR',source_id:old.source.commission.assignment_id,user_id:old.source.commission.user_id,amount_v:facts.source.pricing.operator_v,placement:null});}
       for(const user of [...new Set(awards.map(a=>a.user_id))]){await this.auth.requireVerifiedActiveActor(tx,user);await this.restrictions.assertFinancialReviewWithin(tx,user);}
       awards.sort((a,b)=>a.kind.localeCompare(b.kind)||a.source_id.localeCompare(b.source_id)||a.user_id.localeCompare(b.user_id));
       receipt=await this.funds.payWithin(tx,store,instance,final.result_hash,awards,actor,correlation);
      }
     }
     await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:`SANDBOX_TOURNAMENT_${action.toUpperCase()}`,resourceType:'SANDBOX_FUND',resourceId:instance,correlationId:correlation,metadata:{terms_id:facts.source.terms_id,terms_hash:facts.source.terms_hash}});
     await store.appendOutbox(tx,{eventId:randomUUID(),eventType:`SANDBOX_TOURNAMENT_${action.toUpperCase()}`,eventVersion:1,aggregateType:'SANDBOX_FUND',aggregateId:instance,aggregateVersion:action==='capture'?'1':action==='allocate'?'2':'3',correlationId:correlation,occurredAt:new Date().toISOString(),payload:receipt});return receipt;
    };
    if(action==='read')return work();return (await store.executeOnceWithin(tx,{actorId:actor,command:`SANDBOX_${action.toUpperCase()}:${instance}`,key:mutationKey!,requestHash:hashToken('{}')},async()=>({status:200,body:await work()}))).body;
   });
  }catch(error){
   if(['40P01','40001'].includes((error as {code:string}).code)&&attempt<2)continue;
   const unsupportedCapturedSource=error instanceof ApplicationError&&error.code==='SANDBOX_SETTLEMENT_SOURCE_REQUIRED'&&!!await this.auth.withSystemTransaction(tx=>this.funds.loadWithin(tx,instance));
   if(error instanceof ApplicationError&&(unsupportedCapturedSource||['SANDBOX_RECONCILIATION_REQUIRED','TOURNAMENT_RESTRICTED','ACTIVE_ACCOUNT_REQUIRED','WALLET_NOT_INITIALIZED'].includes(error.code))){
    const attention=await this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,store,sid)=>{await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');return this.funds.attentionWithin(tx,store,instance,actor,correlation,error.code);});
    if(action==='reconcile'||action==='read')return attention;
   }
   throw error;
  }
 }
}
