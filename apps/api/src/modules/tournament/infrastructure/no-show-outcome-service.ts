import {Inject,Injectable,ForbiddenException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {OperatorLobbyPort} from '../../operation/application/operator-lobby-port.js';
import {OperatorSanctionPort} from '../../moderation/application/operator-sanction-port.js';
import {RegistrationRestrictionPort} from '../../moderation/application/registration-restriction-port.js';
import {NoShowOutcomeSource} from '../application/no-show-outcome-source.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {strictFields,uuid} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
@Injectable()
export class NoShowOutcomeService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(NoShowOutcomeSource) private readonly source:NoShowOutcomeSource,@Inject(OperatorLobbyPort) private readonly operators:OperatorLobbyPort,@Inject(OperatorSanctionPort) private readonly sanctions:OperatorSanctionPort,@Inject(RegistrationRestrictionPort) private readonly restrictions:RegistrationRestrictionPort){}
 private async assigned(tx:Transaction,actor:string,instance:string){await this.auth.requireVerifiedActiveActor(tx,actor);if(await this.sanctions.blockedWithin(tx,actor)||!await this.operators.allowedLockedWithin(tx,actor,instance)||(await this.source.discoverWithin(tx,instance)).includes(actor))throw new ForbiddenException();}
 read(authorization:string|undefined,id:string){const instance=uuid(id).toLowerCase();return this.auth.withSessionActor(authorization,async(tx,actor)=>{await this.assigned(tx,actor,instance);await this.auth.limit('walkover-read-actor',actor);const sealed=await this.source.sealedWithin(tx,instance);return (await tx.query<{receipt:Record<string,unknown>}>('SELECT receipt FROM tournament.no_show_outcome WHERE id=$1',[sealed.outcome_id])).rows[0]!.receipt;});}
 async record(authorization:string|undefined,id:string,value:unknown,key:string|undefined,correlation:string){const instance=uuid(id).toLowerCase();strictFields(value,[],[]);const mutationKey=idempotencyKey(key);
  const users=await this.auth.withSessionActor(authorization,async(tx,actor)=>{await this.assigned(tx,actor,instance);return this.source.discoverWithin(tx,instance);});
  return this.auth.withSessionActors(authorization,users,async(tx,actor,store)=>{
   const facts=await this.source.factsWithin(tx,instance);if((await this.source.discoverWithin(tx,instance)).join()!==users.join())throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');await this.assigned(tx,actor,instance);await this.auth.limit('walkover-record-actor',actor);
   return (await store.executeOnceWithin(tx,{actorId:actor,command:`RECORD_WALKOVER:${instance}`,key:mutationKey,requestHash:hashToken('{}')},async()=>{
    const old=(await tx.query<{source_hash:string;receipt:Record<string,unknown>}>('SELECT source_hash,receipt FROM tournament.no_show_outcome WHERE instance_id=$1',[instance])).rows[0];if(old){if(old.source_hash!==facts.source_hash)throw new ApplicationError('NO_SHOW_OUTCOME_CONFLICT');return {status:200,body:old.receipt};}
    for(const member of facts.source.entries.find(e=>e.entry_id===facts.source.plan.winner_entry_id)!.members){await this.auth.requireVerifiedActiveActor(tx,member.user_id);const snapshot=(await tx.query<{captured_at:Date;game_id:string}>('SELECT captured_at,game_id FROM tournament.registration_identity_snapshot WHERE id=$1',[member.snapshot_id])).rows[0]!;await this.restrictions.assertWithin(tx,member.user_id,{game_id:snapshot.game_id,instance_id:instance,registered_at:snapshot.captured_at});}
    const id=randomUUID(),plan=facts.source.plan,receipt={id,instance_id:instance,kind:'FINAL_WALKOVER',winner_entry_id:plan.winner_entry_id,loser_entry_id:plan.loser_entry_id,placements:plan.placements,played_match:false,add_match_win:false,add_win_streak:false,source_hash:facts.source_hash,financial_effects_authorized:false};
    await tx.query('INSERT INTO tournament.no_show_outcome(id,instance_id,terms_id,winner_entry_id,loser_entry_id,source,source_hash,receipt,operator_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',[id,instance,facts.source.terms_id,plan.winner_entry_id,plan.loser_entry_id,facts.source,facts.source_hash,receipt,actor]);
    await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'TWO_ENTRY_WALKOVER_RECORDED',resourceType:'NO_SHOW_OUTCOME',resourceId:id,correlationId:correlation,metadata:{instance_id:instance,source_hash:facts.source_hash}});
    await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'TWO_ENTRY_WALKOVER_RECORDED',eventVersion:1,aggregateType:'NO_SHOW_OUTCOME',aggregateId:id,aggregateVersion:'1',correlationId:correlation,occurredAt:new Date().toISOString(),payload:{outcome_id:id,instance_id:instance}});return {status:200,body:receipt};
   })).body;
  }).catch(error=>{if((error as {code?:string}).code==='P0025')throw new ApplicationError('NO_SHOW_GUARD_NOT_MET');throw error;});
 }
}
