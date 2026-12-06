import {BadRequestException,Inject,Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {LocalRulesService} from '../../identity/infrastructure/local-rules-service.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {strictFields,uuid} from '../../../shared/security/staff-mutation.js';
import {QueueTermsReader} from './queue-terms-reader.js';

@Injectable()
export class QueueTermsService {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,
    @Inject(LocalRulesService) private readonly rules:LocalRulesService,@Inject(QueueTermsReader) private readonly reader:QueueTermsReader){}
  read(authorization:string|undefined,queueId:string){
    return this.auth.withSessionActor(authorization,async(tx,actor)=>{
      await this.auth.requireActiveActor(tx,actor);
      await this.auth.limit('queue-terms-actor',actor);
      return this.reader.currentWithin(tx,uuid(queueId).toLowerCase());
    });
  }
  accept(authorization:string|undefined,queueId:string,body:unknown,key:string|undefined,correlationId:string){
    return this.rules.withEligibility(authorization,['PLAYER_CODE_OF_CONDUCT'],async(tx,actor,store)=>{
      await this.auth.limit('queue-terms-actor',actor);
      const queue=uuid(queueId).toLowerCase(),v=strictFields(body,['terms_snapshot_id','terms_hash'],['terms_snapshot_id','terms_hash']);
      const snapshot=uuid(v.terms_snapshot_id).toLowerCase();
      if(typeof v.terms_hash!=='string'||!/^[a-f0-9]{64}$/.test(v.terms_hash))throw new BadRequestException();
      const input={queue_id:queue,terms_snapshot_id:snapshot,terms_hash:v.terms_hash};
      const result=await store.executeOnceWithin(tx,{actorId:actor,command:`ACCEPT_QUEUE_TERMS:${queue}`,key:idempotencyKey(key),requestHash:hashToken(JSON.stringify(input))},async()=>{
        // Same lock order as assignment/admission: instance before queue.
        const discovery=(await tx.query<{instance_id:string}>('SELECT instance_id FROM tournament.queue WHERE id=$1',[queue])).rows[0];
        if(!discovery)throw new ApplicationError('QUEUE_NOT_FOUND');
        const instance=(await tx.query<{status:string}>('SELECT status FROM tournament.tournament_instance WHERE id=$1 FOR UPDATE',[discovery.instance_id])).rows[0];
        const q=(await tx.query<{phase:string;instance_id:string}>('SELECT phase,instance_id FROM tournament.queue WHERE id=$1 FOR UPDATE',[queue])).rows[0];
        if(!q||q.instance_id!==discovery.instance_id)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
        const terms=await this.reader.currentWithin(tx,queue);
        if(terms.id!==snapshot||terms.terms_hash!==input.terms_hash)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
        const existing=await this.reader.acceptanceWithin(tx,actor,queue,snapshot);
        if(existing)return {status:200,body:existing};
        const now=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now;
        if(!instance||!['OPEN','CAPACITY_FILLED','PENDING_ADMIN_APPROVAL','APPROVED'].includes(instance.status)||
          !['FORMATION_OPEN','CONSOLIDATION'].includes(q.phase)||now.getTime()>=Date.parse(terms.document.scheduling.final_lock_at))throw new ApplicationError('REGISTRATION_LOCKED');
        await tx.query(`INSERT INTO tournament.registration_terms_acceptance(id,user_id,queue_id,terms_snapshot_id,terms_version,terms_hash)
          VALUES ($1,$2,$3,$4,$5,$6)`,[randomUUID(),actor,queue,snapshot,terms.version,terms.terms_hash]);
        const accepted=await this.reader.acceptanceWithin(tx,actor,queue,snapshot);
        if(!accepted)throw new Error('Acceptance receipt missing');
        await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'QUEUE_TERMS_ACCEPTED',resourceType:'QUEUE_TERMS',resourceId:snapshot,
          correlationId,metadata:{queue_id:queue,terms_version:terms.version,terms_hash:terms.terms_hash}});
        // No event: acceptance does not admit, hold funds or reserve a schedule.
        return {status:200,body:accepted};
      });return result.body;
    });
  }
}
