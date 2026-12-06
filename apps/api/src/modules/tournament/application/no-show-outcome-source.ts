import {Inject,Injectable,NotFoundException} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {ReviewedRegistrationPolicy} from '../infrastructure/reviewed-registration-policy.js';
import {AbsenceReviewService} from '../infrastructure/absence-review-service.js';
import {canonicalWalkoverPlan,noShowOutcomePolicy,type WalkoverEntry} from '../domain/canonical-walkover.js';
import {registrationTermsHash} from './registration-terms-hash.js';

@Injectable()
export class NoShowOutcomeSource {
 constructor(@Inject(ReviewedRegistrationPolicy) private readonly policy:ReviewedRegistrationPolicy,@Inject(AbsenceReviewService) private readonly reviews:AbsenceReviewService){}
 async discoverWithin(tx:Transaction,instance:string){const rows=(await tx.query<{user_id:string}>(`SELECT DISTINCT r.user_id FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=$1 ORDER BY r.user_id LIMIT 21`,[instance])).rows;if(rows.length>20)throw new ApplicationError('NO_SHOW_OUTCOME_NOT_READY');return rows.map(r=>r.user_id);}
 async factsWithin(tx:Transaction,instance:string){
  const q=(await tx.query<{id:string;status:string}>('SELECT q.id,i.status FROM tournament.queue q JOIN tournament.tournament_instance i ON i.id=q.instance_id WHERE i.id=$1 FOR UPDATE OF i',[instance])).rows[0];if(!q)throw new NotFoundException();
  const terms=await this.policy.historicalWithin(tx,q.id),d=terms.document;
  if(!d.no_show_outcome||!d.attendance||!d.no_show_review||d.pricing.required_entries!==2)throw new ApplicationError('NO_SHOW_POLICY_REQUIRED');const outcomePolicy=noShowOutcomePolicy(d.no_show_outcome);
  const lock=(await tx.query<{terms_snapshot_id:string;receipt:{format:string}}>("SELECT terms_snapshot_id,receipt FROM tournament.registration_lifecycle_transition WHERE instance_id=$1 AND action='FINAL_LOCK'",[instance])).rows[0];
  const completed=q.status==='COMPLETED'&&(await tx.query('SELECT 1 FROM tournament.walkover_terminal t JOIN tournament.no_show_outcome o ON o.id=t.outcome_id WHERE t.instance_id=$1 AND t.source_hash=o.source_hash',[instance])).rowCount===1;
  if(!lock||lock.terms_snapshot_id!==terms.id||lock.receipt.format!=='SINGLE_ELIMINATION'||q.status!=='ROSTER_LOCKED'&&!completed||(await tx.query('SELECT 1 FROM tournament.match WHERE tournament_instance_id=$1 LIMIT 1',[instance])).rowCount||(await tx.query("SELECT 1 FROM tournament.registration_lifecycle_transition WHERE instance_id=$1 AND action IN ('CANCEL','FINALIZE','COMPLETE')",[instance])).rowCount)throw new ApplicationError('NO_SHOW_OUTCOME_NOT_READY');
  const now=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now;if(now.getTime()<Date.parse(d.attendance.closes_at)+d.attendance.grace_seconds*1000)throw new ApplicationError('NO_SHOW_GUARD_NOT_MET');
  const headers=(await tx.query<{id:string;source_team_id:string;status:string}>('SELECT id,source_team_id,status FROM tournament.competition_entry WHERE tournament_instance_id=$1 ORDER BY id',[instance])).rows;
  if(headers.length!==2||headers.some(e=>!e.source_team_id||e.status!=='QUALIFIED'))throw new ApplicationError('NO_SHOW_OUTCOME_NOT_READY');const entries:WalkoverEntry[]=[];
  for(const e of headers){
   const members=(await tx.query<{roster_id:string;user_id:string;snapshot_id:string;hold_id:string|null;valid:boolean}>(`SELECT r.id AS roster_id,r.user_id,r.registration_snapshot_id AS snapshot_id,s.hold_id,(s.user_id=r.user_id AND s.queue_id=$2 AND s.terms_snapshot_id=$3 AND s.terms_hash=$4 AND s.uid=r.game_account_uid AND r.prize_eligible IS TRUE) AS valid FROM tournament.tournament_roster_member r LEFT JOIN tournament.registration_identity_snapshot s ON s.id=r.registration_snapshot_id WHERE r.competition_entry_id=$1 ORDER BY r.id`,[e.id,q.id,terms.id,terms.terms_hash])).rows;
   if(members.length!==d.pricing.roster_size||members.some(m=>!m.valid||d.pricing.fee_v==='0'&&m.hold_id!==null||d.pricing.fee_v!=='0'&&!m.hold_id))throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
   const roster=[];for(const m of members){const {valid,...identity}=m;roster.push({...identity,...await this.reviews.confirmedMemberWithin(tx,instance,m.roster_id)});}entries.push({entry_id:e.id,team_id:e.source_team_id,members:roster});
  }
  let plan:ReturnType<typeof canonicalWalkoverPlan>;try{plan=canonicalWalkoverPlan(entries,d.pricing.roster_size);}catch{throw new ApplicationError('NO_SHOW_GUARD_NOT_MET');}
  const source={instance_id:instance,queue_id:q.id,terms_id:terms.id,terms_hash:terms.terms_hash,outcome_policy:outcomePolicy,no_show_policy:d.no_show,pricing:d.pricing,entries,plan,...(d.exception_settlement?{exception_settlement:d.exception_settlement,settlement:d.settlement!}:{}),...(d.walkover_finality?{walkover_finality:d.walkover_finality}:{})};return {source,source_hash:registrationTermsHash(source)};
 }
 /** Public Tournament owner port for Wallet; immutable source is not a payment instruction. */
 async sealedWithin(tx:Transaction,instance:string){const row=(await tx.query<{id:string;source:Awaited<ReturnType<NoShowOutcomeSource['factsWithin']>>['source'];source_hash:string;receipt:Record<string,unknown>}>('SELECT id,source,source_hash,receipt FROM tournament.no_show_outcome WHERE instance_id=$1',[instance])).rows[0];if(!row)throw new ApplicationError('NO_SHOW_OUTCOME_NOT_READY');
  const current=await this.factsWithin(tx,instance);if(registrationTermsHash(row.source)!==row.source_hash||row.source_hash!==current.source_hash)throw new ApplicationError('NO_SHOW_OUTCOME_CONFLICT');return {outcome_id:row.id,...current};
 }
}
