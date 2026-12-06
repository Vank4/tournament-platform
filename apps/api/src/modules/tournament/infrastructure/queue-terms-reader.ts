import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {queueTermsDocument} from '../domain/queue-terms-document.js';
import {registrationTermsHash} from '../application/registration-terms-hash.js';

@Injectable()
export class QueueTermsReader {
  async currentWithin(tx:Transaction,queueId:string){
    const row=(await tx.query<{id:string;queue_id:string;version:string;terms_hash:string;document:unknown;published_at:Date}>(
      'SELECT id,queue_id,version,terms_hash,document,published_at FROM tournament.registration_terms WHERE queue_id=$1',[queueId])).rows[0];
    if(!row)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
    let d:ReturnType<typeof queueTermsDocument>;
    try{
      d=queueTermsDocument(row.document);
      if(d.snapshot_id!==row.id||d.queue_id!==row.queue_id||d.version!==row.version||d.published_at!==row.published_at.toISOString()||
        registrationTermsHash(d)!==row.terms_hash)throw new Error('Invalid frame');
    }catch{throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');}
    const scope=(await tx.query<{instance_id:string;slot_id:string;now:Date}>(`SELECT q.instance_id,i.schedule_slot_id AS slot_id,clock_timestamp() AS now
      FROM tournament.queue q JOIN tournament.tournament_instance i ON i.id=q.instance_id WHERE q.id=$1`,[queueId])).rows[0];
    if(!scope||scope.instance_id!==d.instance_id||scope.slot_id!==d.slot_id||row.published_at>scope.now)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
    return {id:row.id,queue_id:row.queue_id,version:row.version,terms_hash:row.terms_hash,document:d};
  }
  async acceptanceWithin(tx:Transaction,userId:string,queueId:string,snapshotId:string){
    const row=(await tx.query<{id:string;queue_id:string;terms_snapshot_id:string;terms_version:string;terms_hash:string;accepted_at:Date}>(
      `SELECT id,queue_id,terms_snapshot_id,terms_version,terms_hash,accepted_at FROM tournament.registration_terms_acceptance
       WHERE user_id=$1 AND queue_id=$2 AND terms_snapshot_id=$3`,[userId,queueId,snapshotId])).rows[0];
    return row?{...row,accepted_at:row.accepted_at.toISOString()}:null;
  }
}
