import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
@Injectable()
export class ExceptionReviewPort {
 async clearanceWithin(tx:Transaction,outcome:string,notice:string,closes:Date,instance?:string){
  const row=(await tx.query<{id:string;notice_id:string;revision:string;evidence_hash:string;reviewed_at:Date;revoked:boolean}>(`SELECT c.*,EXISTS(SELECT 1 FROM moderation.walkover_clearance_revocation WHERE clearance_id=c.id) revoked FROM moderation.walkover_clearance c WHERE outcome_id=$1 ORDER BY reviewed_at DESC,id DESC LIMIT 1`,[outcome])).rows[0];
  const now=(await tx.query<{now:Date}>('SELECT clock_timestamp() now')).rows[0]!.now;
  if(!row||row.notice_id!==notice||row.revoked||row.reviewed_at<closes||row.reviewed_at>now||!row.revision)throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');
  if(!instance||(await tx.query(`SELECT 1 FROM moderation.exception_case c LEFT JOIN moderation.exception_case_resolution r ON r.case_id=c.id WHERE c.instance_id=$1 AND (c.closed_at IS NULL OR (r.effect='REOPEN_REQUIRED' AND NOT EXISTS(SELECT 1 FROM moderation.completed_financial_case f WHERE f.case_id=c.id))) LIMIT 1`,[instance])).rowCount)throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');return row;
 }
 async waiverWithin(tx:Transaction,obligation:string,user:string){
  const row=(await tx.query<{id:string;appeal_id:string;original_decider_id:string;maker_id:string;checker_id:string;revision:string;evidence_hash:string}>(`SELECT w.* FROM moderation.obligation_waiver_evidence w WHERE w.obligation_id=$1 AND w.resolved_at<=clock_timestamp() AND NOT EXISTS(SELECT 1 FROM moderation.obligation_waiver_revocation r WHERE r.decision_id=w.id)`,[obligation])).rows[0];
  if(!row)throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');
  return {decision:{appeal_id:row.appeal_id,decision_id:row.id,obligation_id:obligation,user_id:user,outcome:'WAIVE_ADDITIONAL_OBLIGATION' as const,status:'FINAL' as const,original_decider_id:row.original_decider_id,maker_id:row.maker_id,checker_id:row.checker_id},revision:row.revision,evidence_hash:row.evidence_hash};
 }
}
