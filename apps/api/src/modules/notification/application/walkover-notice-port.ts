import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
@Injectable()
export class WalkoverNoticePort {
 async deliveredWithin(tx:Transaction,outcome:string,users:string[],decision:Date){
  const n=(await tx.query<{id:string;delivered_at:Date;covered_users:string[];evidence_hash:string}>('SELECT id,delivered_at,covered_users,evidence_hash FROM notification.walkover_notice_proof WHERE outcome_id=$1 AND delivered_at<=clock_timestamp()',[outcome])).rows[0];
  if(!n||n.delivered_at<decision||JSON.stringify(n.covered_users)!==JSON.stringify([...new Set(users)].sort())||!/^[a-f0-9]{64}$/.test(n.evidence_hash))throw new ApplicationError('EXCEPTION_NOTICE_REQUIRED');
  return n;
 }
}
