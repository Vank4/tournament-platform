import {Inject,Injectable,NotFoundException} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {NoShowOutcomeSource} from './no-show-outcome-source.js';
import {registrationTermsHash} from './registration-terms-hash.js';
import type {WalkoverFinalityPolicy} from '../domain/walkover-appeal-window.js';
export type ExceptionCaseScope={instance_id:string;review_id:string|null;outcome_id:string|null;subject_id:string|null;original_reviewers:string[];participants:string[];source_hash:string;policy:WalkoverFinalityPolicy|null;decision_at:Date|null};
@Injectable()
export class AbsenceCaseScopePort {
 constructor(@Inject(NoShowOutcomeSource) private readonly outcomes:NoShowOutcomeSource){}
 private async participants(tx:Transaction,instance:string){const rows=(await tx.query<{user_id:string}>(`SELECT DISTINCT r.user_id FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=$1 ORDER BY r.user_id LIMIT 1281`,[instance])).rows;if(rows.length>1280)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');return rows.map(r=>r.user_id);}
 async reviewWithin(tx:Transaction,review:string):Promise<ExceptionCaseScope>{
  const r=(await tx.query<{instance_id:string;roster_member_id:string;user_id:string;proposer_id:string;checker_id:string;evidence_hash:string;classification:string;terms_id:string;document:{walkover_finality?:WalkoverFinalityPolicy};outcome_id:string|null;decision_at:Date|null}>(`SELECT r.instance_id,r.roster_member_id,m.user_id,r.proposer_id,c.checker_id,r.evidence_hash,r.classification,r.terms_id,t.document,o.id outcome_id,o.occurred_at decision_at FROM tournament.absence_review r JOIN tournament.absence_confirmation c ON c.review_id=r.id JOIN tournament.tournament_roster_member m ON m.id=r.roster_member_id JOIN tournament.registration_terms t ON t.id=r.terms_id LEFT JOIN tournament.no_show_outcome o ON o.instance_id=r.instance_id WHERE r.id=$1`,[review])).rows[0];
  if(!r)throw new NotFoundException();await tx.query('SELECT id FROM tournament.tournament_instance WHERE id=$1 FOR UPDATE',[r.instance_id]);
  return {instance_id:r.instance_id,review_id:review,outcome_id:r.outcome_id,subject_id:r.user_id,original_reviewers:[r.proposer_id,r.checker_id],participants:await this.participants(tx,r.instance_id),source_hash:registrationTermsHash({review_id:review,terms_id:r.terms_id,evidence_hash:r.evidence_hash,classification:r.classification,proposer_id:r.proposer_id,checker_id:r.checker_id}),policy:r.document.walkover_finality??null,decision_at:r.decision_at};
 }
 async outcomeWithin(tx:Transaction,instance:string):Promise<ExceptionCaseScope>{
  const s=await this.outcomes.sealedWithin(tx,instance),ids=s.source.plan.responsible.map(r=>r.review_id),reviewers=(await tx.query<{proposer_id:string;checker_id:string}>('SELECT r.proposer_id,c.checker_id FROM tournament.absence_review r JOIN tournament.absence_confirmation c ON c.review_id=r.id WHERE r.id=ANY($1::uuid[])',[ids])).rows;
  const decision=(await tx.query<{occurred_at:Date}>('SELECT occurred_at FROM tournament.no_show_outcome WHERE id=$1',[s.outcome_id])).rows[0]!;
  return {instance_id:instance,review_id:null,outcome_id:s.outcome_id,subject_id:null,original_reviewers:[...new Set(reviewers.flatMap(r=>[r.proposer_id,r.checker_id]))],participants:await this.participants(tx,instance),source_hash:s.source_hash,policy:s.source.walkover_finality??null,decision_at:decision.occurred_at};
 }
 async outcomeIdWithin(tx:Transaction,id:string){const o=(await tx.query<{instance_id:string}>('SELECT instance_id FROM tournament.no_show_outcome WHERE id=$1',[id])).rows[0];if(!o)throw new NotFoundException();return this.outcomeWithin(tx,o.instance_id);}
}
