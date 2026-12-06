import {Inject,Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import type {Transaction,FoundationStore} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {WalkoverNoticePort} from '../../notification/application/walkover-notice-port.js';
import {ExceptionReviewPort} from '../../moderation/application/exception-review-port.js';
import {NoShowOutcomeSource} from './no-show-outcome-source.js';
import {registrationTermsHash} from './registration-terms-hash.js';
import {walkoverAppealWindow} from '../domain/walkover-appeal-window.js';
import type {FinalWalkoverFacts} from './final-walkover-port.js';
@Injectable()
export class PostgresWalkoverFinalityPort {
 constructor(@Inject(NoShowOutcomeSource) private readonly source:NoShowOutcomeSource,@Inject(WalkoverNoticePort) private readonly notices:WalkoverNoticePort,@Inject(ExceptionReviewPort) private readonly reviews:ExceptionReviewPort){}
 async within(tx:Transaction,store:FoundationStore,instance:string,actor:string,correlation:string){
  const sealed=await this.source.sealedWithin(tx,instance),s=sealed.source;
  if(!s.walkover_finality)throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');
  const decision=(await tx.query<{created_at:Date}>('SELECT occurred_at AS created_at FROM tournament.no_show_outcome WHERE id=$1',[sealed.outcome_id])).rows[0]!.created_at;
  const notice=await this.notices.deliveredWithin(tx,sealed.outcome_id,s.entries.flatMap(e=>e.members.map(m=>m.user_id)),decision),now=(await tx.query<{now:Date}>('SELECT clock_timestamp() now')).rows[0]!.now;
  const appeal={policy:s.walkover_finality,decision_notice_id:notice.id,decision_at:decision.toISOString(),delivered_at:notice.delivered_at.toISOString(),server_now:now.toISOString(),blocking_appeal_count:0};
  const window=walkoverAppealWindow(appeal);if(!window.ready)throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');
  const clearance=await this.reviews.clearanceWithin(tx,sealed.outcome_id,notice.id,new Date(window.closes_at),instance);
  const finalityHash=registrationTermsHash({outcome_id:sealed.outcome_id,source_hash:sealed.source_hash,notice_id:notice.id,notice_hash:notice.evidence_hash,clearance_id:clearance.id,clearance_hash:clearance.evidence_hash,revision:clearance.revision,closes_at:window.closes_at});
  let row=(await tx.query<{id:string;finality_hash:string;revision:string}>('SELECT id,finality_hash,revision FROM tournament.walkover_finality WHERE instance_id=$1',[instance])).rows[0];
  if(row&&row.finality_hash!==finalityHash)throw new ApplicationError('NO_SHOW_OUTCOME_CONFLICT');
  if(!row){row={id:randomUUID(),finality_hash:finalityHash,revision:clearance.revision};await tx.query('INSERT INTO tournament.walkover_finality(id,instance_id,outcome_id,notice_id,clearance_id,source_hash,finality_hash,revision) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[row.id,instance,sealed.outcome_id,notice.id,clearance.id,sealed.source_hash,finalityHash,clearance.revision]);
   await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'WALKOVER_FINALITY_RECORDED',resourceType:'WALKOVER_FINALITY',resourceId:row.id,correlationId:correlation,metadata:{instance_id:instance,source_hash:sealed.source_hash}});
  }
  const final:FinalWalkoverFacts={instance_id:instance,outcome_id:sealed.outcome_id,source_hash:sealed.source_hash,status:'FINAL',format:'SINGLE_ELIMINATION',required_entries:2,played_match:false,blocking_appeal_count:0,dependent_match_count:0,appeal,placements:s.plan.placements};
  return {...sealed,finality_id:row.id,finality_hash:finalityHash,revision:clearance.revision,final};
 }
}
