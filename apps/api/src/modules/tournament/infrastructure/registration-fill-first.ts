import {Inject,Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import type {FoundationStore,Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {ReviewedRegistrationPolicy} from './reviewed-registration-policy.js';

@Injectable()
export class RegistrationFillFirst {
  constructor(@Inject(ReviewedRegistrationPolicy) private readonly policy:ReviewedRegistrationPolicy){}
  async spawnWithin(tx:Transaction,store:FoundationStore,queue:string,actor:string|null,correlation:string){
    const p=(await tx.query<{id:string;instance_no:number;slot_id:string;status:string;ready_entries:number;max_entries:number}>(`SELECT i.id,i.instance_no,i.schedule_slot_id AS slot_id,i.status,q.ready_entries,q.max_entries
      FROM tournament.queue q JOIN tournament.tournament_instance i ON i.id=q.instance_id WHERE q.id=$1`,[queue])).rows[0];
    if(!p)throw new ApplicationError('QUEUE_NOT_FOUND');
    // Caller already holds instance -> queue. Never lock sibling instances after this slot lock.
    await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('registration-slot:'||$1::text,0))",[p.slot_id]);
    const old=(await tx.query<{child_instance_id:string;child_queue_id:string}>('SELECT child_instance_id,child_queue_id FROM tournament.registration_fill_first WHERE parent_instance_id=$1',[p.id])).rows[0];
    if(old){const published=!!(await tx.query('SELECT 1 FROM tournament.registration_terms WHERE queue_id=$1 AND policy_candidate_id IS NOT NULL',[old.child_queue_id])).rowCount;
      return {instance_id:old.child_instance_id,queue_id:old.child_queue_id,terms_published:published,can_register:false};}
    if(!['CAPACITY_FILLED','PENDING_ADMIN_APPROVAL','APPROVED'].includes(p.status)||p.ready_entries!==p.max_entries)throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
    const terms=await this.policy.publishedWithin(tx,queue),d=terms.document;
    if(p.max_entries!==d.pricing.required_entries||p.max_entries>128)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    if((await tx.query<{closed:boolean}>('SELECT clock_timestamp()>=$1::timestamptz AS closed',[d.scheduling.final_lock_at])).rows[0]!.closed)throw new ApplicationError('REGISTRATION_LOCKED');
    if((await tx.query("SELECT 1 FROM tournament.tournament_instance WHERE schedule_slot_id=$1 AND status='OPEN'",[p.slot_id])).rowCount)throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
    const max=(await tx.query<{n:number}>('SELECT max(instance_no) AS n FROM tournament.tournament_instance WHERE schedule_slot_id=$1',[p.slot_id])).rows[0]!.n;
    if(max!==p.instance_no)throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
    const instance=randomUUID(),child=randomUUID();
    await tx.query("INSERT INTO tournament.tournament_instance(id,schedule_slot_id,instance_no,status) VALUES ($1,$2,$3,'OPEN')",[instance,p.slot_id,max+1]);
    await tx.query('INSERT INTO tournament.queue(id,instance_id,max_entries) VALUES ($1,$2,$3)',[child,instance,p.max_entries]);
    for(let n=1;n<=p.max_entries;n++)await tx.query('INSERT INTO tournament.queue_team_slot(id,queue_id,slot_number) VALUES ($1,$2,$3)',[randomUUID(),child,n]);
    await tx.query('INSERT INTO tournament.registration_fill_first(parent_instance_id,child_instance_id,child_queue_id) VALUES ($1,$2,$3)',[p.id,instance,child]);
    const version=(await tx.query<{v:string}>('UPDATE tournament.tournament_instance SET lifecycle_revision=lifecycle_revision+1 WHERE id=$1 RETURNING lifecycle_revision::text AS v',[p.id])).rows[0]!.v;
    await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'INSTANCE_CAPACITY_FILLED',resourceType:'TOURNAMENT_INSTANCE',resourceId:p.id,correlationId:correlation,metadata:{child_instance_id:instance,child_queue_id:child}});
    await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'INSTANCE_CAPACITY_FILLED',eventVersion:1,aggregateType:'TOURNAMENT_INSTANCE',aggregateId:p.id,aggregateVersion:version,correlationId:correlation,occurredAt:new Date().toISOString(),payload:{instance_id:p.id,queue_id:queue,child_instance_id:instance,child_queue_id:child,can_register:false}});
    return {instance_id:instance,queue_id:child,terms_published:false,can_register:false};
  }
}
