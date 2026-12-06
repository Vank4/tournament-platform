import {ConflictException,Injectable,NotFoundException} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
// Tournament-owned public query/lock boundary. No Operations query of Tournament tables.
@Injectable()
export class OperatorTournamentPort {
 async existsWithin(tx:Transaction,id:string){return !!(await tx.query('SELECT id FROM tournament.tournament_instance WHERE id=$1',[id])).rowCount;}
 async contextWithin(tx:Transaction,id:string,historical=false){
  const row=(await tx.query<{id:string;status:string;mode_id:string;starts_at:Date;queue_id:string|null}>(`SELECT i.id,i.status,t.game_mode_id AS mode_id,s.starts_at,q.id AS queue_id FROM tournament.tournament_instance i
   JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id JOIN tournament.tournament_template t ON t.id=s.template_id
   LEFT JOIN tournament.queue q ON q.instance_id=i.id
   WHERE i.id=$1 AND (t.enabled OR $2::boolean) AND s.status IN ('SCHEDULED','ACTIVE','COMPLETED') FOR UPDATE OF i`,[id,historical])).rows[0];
  if(!row)throw new NotFoundException();return row;
 }
 async isParticipantWithin(tx:Transaction,id:string,user:string){
  return !!(await tx.query(`SELECT 1 FROM tournament.competition_entry e JOIN tournament.tournament_roster_member r ON r.competition_entry_id=e.id WHERE e.tournament_instance_id=$1 AND r.user_id=$2`,[id,user])).rowCount;
 }
 async activeParticipationInstancesWithin(tx:Transaction,user:string):Promise<string[]>{
  const result=await tx.query<{id:string}>(`SELECT DISTINCT i.id FROM tournament.tournament_instance i
   JOIN tournament.competition_entry e ON e.tournament_instance_id=i.id
   JOIN tournament.tournament_roster_member r ON r.competition_entry_id=e.id
   WHERE r.user_id=$1 AND i.status NOT IN ('COMPLETED','CANCELLED')`,[user]);
  return result.rows.map(row=>row.id);
 }
 assertAssignable(status:string){if(!['APPROVED','ROSTER_LOCKED','IN_PROGRESS'].includes(status))throw new ConflictException('Tournament not assignable');}
 async assignmentCompletionReadyWithin(tx:Transaction,id:string,status:string){
  if(status==='COMPLETED')return true;
  return status==='IN_PROGRESS'&&!!(await tx.query("SELECT 1 FROM tournament.registration_lifecycle_transition WHERE instance_id=$1 AND action='FINALIZE'",[id])).rowCount;
 }
}
