import {Inject,Injectable} from '@nestjs/common';
import {PenaltyObligationPort} from '../../wallet/application/penalty-obligation-port.js';
import {sanctionParticipationDecision,type ActiveSanction,type ParticipationContext} from '../domain/participation-scope.js';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';

/** Caller holds the affected Identity lock until its protected mutation commits. */
@Injectable()
export class RegistrationRestrictionPort {
  constructor(@Inject(PenaltyObligationPort) private readonly obligations:PenaltyObligationPort){}
  private async sanctionsWithin(tx:Transaction,user:string){
    const rows=(await tx.query<ActiveSanction>(`SELECT id,sanction_type,participation_scope,participation_game_id,participation_instance_id,appeal_deadline FROM moderation.sanction WHERE subject_user_id=$1
      AND state IN ('ACTIVE','APPEALED','UPHELD','REDUCED') AND effective_from<=clock_timestamp()
      AND (expires_at IS NULL OR expires_at>clock_timestamp())
      AND sanction_type IN ('FEATURE_RESTRICTION','TOURNAMENT_SUSPENSION','ACCOUNT_TEMP_SUSPENSION','ACCOUNT_PERMANENT_BAN') ORDER BY id LIMIT 501`,[user])).rows;
    return rows;
  }
  async statusWithin(tx:Transaction,user:string,context:ParticipationContext={}){
    const sanctions=await this.sanctionsWithin(tx,user),unpaid=await this.obligations.hasOutstandingWithin(tx,user,context.registered_at);
    const decisions=sanctions.slice(0,500).map(s=>({s,decision:sanctionParticipationDecision(s,context)})),unknown=sanctions.length>500||decisions.some(d=>d.decision==='UNKNOWN');
    return {restricted:unpaid||unknown||decisions.some(d=>d.decision==='BLOCK'),unpaid_obligation:unpaid,unknown_scope:unknown,
      sanctions:decisions.filter(d=>d.decision!=='ALLOW').map(({s,decision})=>({id:s.id,reason_code:decision==='UNKNOWN'?'PARTICIPATION_SCOPE_UNKNOWN':s.sanction_type,scope:s.participation_scope,game_id:s.participation_game_id,instance_id:s.participation_instance_id,appeal_deadline:s.appeal_deadline.toISOString()}))};
  }
  async assertWithin(tx:Transaction,user:string,context:ParticipationContext){
    const status=await this.statusWithin(tx,user,context);
    if(status.unknown_scope)throw new ApplicationError('PARTICIPATION_RESTRICTION_SOURCE_REQUIRED');
    if(status.restricted)throw new ApplicationError('TOURNAMENT_RESTRICTED');
  }
  /** Participation debt is not a forfeiture rule for already earned financial entitlements. */
  async assertFinancialReviewWithin(tx:Transaction,user:string){
    const rows=await this.sanctionsWithin(tx,user);if(rows.length>500)throw new ApplicationError('PARTICIPATION_RESTRICTION_SOURCE_REQUIRED');
    if(rows.some(s=>s.participation_scope!=='NON_PARTICIPATION'))throw new ApplicationError('TOURNAMENT_RESTRICTED');
  }
}
