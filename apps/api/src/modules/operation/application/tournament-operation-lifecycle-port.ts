import {Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import type {Transaction,FoundationStore} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';

@Injectable()
export class TournamentOperationLifecyclePort {
  async identitiesWithin(tx:Transaction,instance:string){
    return (await tx.query<{id:string}>(`SELECT operator_user_id AS id FROM operation.operator_assignment WHERE tournament_instance_id=$1
      UNION SELECT user_id FROM operation.schedule_commitment WHERE instance_id=$1 AND kind='OPERATOR_TOURNAMENT' LIMIT 129`,[instance])).rows.map(r=>r.id);
  }
  async terminalWithin(tx:Transaction,store:FoundationStore,instance:string,cancel:boolean,actor:string|null,correlation:string){
    if((await tx.query(`SELECT 1 FROM operation.schedule_commitment c WHERE c.instance_id=$1 AND c.kind='OPERATOR_TOURNAMENT' AND c.state='ACTIVE'
      AND NOT EXISTS(SELECT 1 FROM operation.operator_assignment a WHERE a.id=c.assignment_id AND a.tournament_instance_id=$1 AND a.operator_user_id=c.user_id AND a.state IN ('OFFERED','CONFIRMED','LOCKED','CHECKED_IN','ACTIVE','COMPLETED')) LIMIT 1`,[instance])).rowCount)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    if(cancel){
      const changed=await tx.query<{id:string}>(`UPDATE operation.operator_assignment SET state='CANCELLED',revision=revision+1,updated_at=clock_timestamp()
        WHERE tournament_instance_id=$1 AND state IN ('OFFERED','CONFIRMED','LOCKED','CHECKED_IN','ACTIVE') RETURNING id`,[instance]);
      for(const row of changed.rows)await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'OPERATOR_ASSIGNMENT_SYSTEM_CANCELLED',resourceType:'OPERATOR_ASSIGNMENT',resourceId:row.id,correlationId:correlation,metadata:{instance_id:instance}});
    }
    // No fabricated reliability/completion fact; existing Operations completion command remains authoritative.
    await tx.query("UPDATE operation.schedule_commitment SET state='RELEASED' WHERE instance_id=$1 AND kind='OPERATOR_TOURNAMENT' AND state='ACTIVE'",[instance]);
  }
}
