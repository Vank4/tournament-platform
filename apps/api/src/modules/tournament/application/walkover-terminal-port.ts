import {Inject,Injectable} from '@nestjs/common';
import type {Transaction,FoundationStore} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {PlayerScheduleCommitmentPort} from '../../operation/application/player-schedule-commitment-port.js';
import {TournamentOperationLifecyclePort} from '../../operation/application/tournament-operation-lifecycle-port.js';
import {RegistrationTeamPort} from '../../team/application/registration-team-port.js';
import {registrationTermsHash} from './registration-terms-hash.js';
import type {finalWalkoverEffects} from './final-walkover-port.js';
type Effects=ReturnType<typeof finalWalkoverEffects>;
@Injectable()
export class WalkoverTerminalPort {
 constructor(@Inject(PlayerScheduleCommitmentPort) private readonly schedules:PlayerScheduleCommitmentPort,@Inject(TournamentOperationLifecyclePort) private readonly operators:TournamentOperationLifecyclePort,@Inject(RegistrationTeamPort) private readonly teams:RegistrationTeamPort){}
 async completeWithin(tx:Transaction,store:FoundationStore,effects:Effects,proof:string,actor:string,correlation:string){
  const id=effects.instance_id,old=(await tx.query<{proof_hash:string;effects:Effects}>('SELECT proof_hash,effects FROM tournament.walkover_terminal WHERE instance_id=$1',[id])).rows[0];
  if(old){if(old.proof_hash!==proof||registrationTermsHash(old.effects)!==registrationTermsHash(effects))throw new ApplicationError('NO_SHOW_OUTCOME_CONFLICT');return;}
  const rows=(await tx.query<{id:string;user_id:string;schedule_commitment_id:string}>(`SELECT s.id,s.user_id,s.schedule_commitment_id FROM tournament.registration_identity_snapshot s JOIN tournament.tournament_roster_member r ON r.registration_snapshot_id=s.id JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=$1 ORDER BY s.user_id`,[id])).rows;
  if(rows.length<2||rows.length>20||new Set(rows.map(r=>r.id)).size!==rows.length)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
  for(const r of rows){if(!await this.schedules.releaseWithin(tx,{id:r.schedule_commitment_id,user_id:r.user_id,instance_id:id}))throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');await this.teams.releaseIdentityWithin(tx,r.id);}
  await this.operators.terminalWithin(tx,store,id,false,actor,correlation);
  await tx.query('INSERT INTO tournament.walkover_terminal(instance_id,outcome_id,source_hash,proof_hash,effects) VALUES($1,$2,$3,$4,$5)',[id,effects.outcome_id,effects.source_hash,proof,effects]);
  if((await tx.query("UPDATE tournament.tournament_instance SET status='COMPLETED',lifecycle_revision=lifecycle_revision+1 WHERE id=$1 AND status='ROSTER_LOCKED' RETURNING id",[id])).rowCount!==1)throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
 }
 async assertCompletedWithin(tx:Transaction,effects:Effects,proof:string){
  const r=(await tx.query<{effects:Effects;proof_hash:string;status:string}>(`SELECT t.effects,t.proof_hash,i.status FROM tournament.walkover_terminal t JOIN tournament.tournament_instance i ON i.id=t.instance_id WHERE t.instance_id=$1`,[effects.instance_id])).rows[0];
  if(!r||r.status!=='COMPLETED'||r.proof_hash!==proof||registrationTermsHash(r.effects)!==registrationTermsHash(effects))throw new ApplicationError('NO_SHOW_FINANCE_MISMATCH');
 }
}
