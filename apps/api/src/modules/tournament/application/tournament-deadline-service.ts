import {Inject,Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {DurableCommandQueue,type CommandJob,type CommandName} from '../../../infrastructure/persistence/durable-command-queue.js';
import {RegistrationLifecycle} from '../infrastructure/registration-lifecycle.js';
import {ReadinessService} from '../infrastructure/readiness-service.js';
import {AbsenceReviewService} from '../infrastructure/absence-review-service.js';
@Injectable()
export class TournamentDeadlineService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(DurableCommandQueue) private readonly jobs:DurableCommandQueue,@Inject(RegistrationLifecycle) private readonly registration:RegistrationLifecycle,@Inject(ReadinessService) private readonly readiness:ReadinessService,@Inject(AbsenceReviewService) private readonly absence:AbsenceReviewService){}
 discover(){return this.auth.withSystemTransaction(async tx=>{
  const candidates=(await tx.query<{command:CommandName;scope_id:string;detail:string}>(`WITH candidates AS (
   SELECT 'FINAL_LOCK_DEADLINE' AS command,i.id scope_id,'' AS detail,s.final_lock_at AS due FROM tournament.tournament_instance i JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id JOIN tournament.queue q ON q.instance_id=i.id JOIN tournament.registration_terms t ON t.queue_id=q.id WHERE i.status IN('OPEN','CAPACITY_FILLED','PENDING_ADMIN_APPROVAL','APPROVED') AND t.policy_candidate_id IS NOT NULL
   UNION ALL SELECT 'READINESS_DEADLINE',w.instance_id,'CLOSE',w.closes_at FROM tournament.readiness_window w JOIN tournament.tournament_instance i ON i.id=w.instance_id WHERE i.status='ROSTER_LOCKED'
   UNION ALL SELECT 'READINESS_DEADLINE',w.instance_id,'REMINDER:'||v,w.closes_at-v::int*interval '1 minute' FROM tournament.readiness_window w JOIN tournament.tournament_instance i ON i.id=w.instance_id CROSS JOIN LATERAL jsonb_array_elements_text(w.policy->'reminder_minutes_before_start') v WHERE i.status='ROSTER_LOCKED' AND w.closes_at-v::int*interval '1 minute'>=w.opens_at
   UNION ALL SELECT 'ABSENCE_DEADLINE',w.instance_id,'',w.closes_at FROM tournament.attendance_window w JOIN tournament.tournament_instance i ON i.id=w.instance_id JOIN tournament.registration_terms t ON t.id=w.terms_id WHERE i.status='ROSTER_LOCKED' AND t.document ? 'no_show_review' AND w.grace_ends_at>clock_timestamp()
  ) SELECT command,scope_id,detail FROM candidates c WHERE due<=clock_timestamp() AND NOT EXISTS(SELECT 1 FROM infra.command_job j WHERE j.command=c.command AND j.scope_id=c.scope_id AND j.detail=c.detail) ORDER BY due,scope_id,command,detail LIMIT 128`)).rows;
  for(const c of candidates)await this.jobs.enqueueWithin(tx,c.command,c.scope_id,c.detail);return {discovered:candidates.length};
 });}
 async execute(job:CommandJob){
  const active=await this.auth.withSystemTransaction(async tx=>(await tx.query("SELECT 1 FROM tournament.tournament_instance WHERE id=$1 AND status NOT IN('CANCELLED','COMPLETED')",[job.scope_id])).rowCount);
  if(!active)return;
  if(job.command==='FINAL_LOCK_DEADLINE'){await this.registration.processDeadlineAsSystem(job.scope_id);return;}
  if(job.command==='READINESS_DEADLINE'){await this.readiness.evaluateDue(job.scope_id,randomUUID());return;}
  if(job.command==='ABSENCE_DEADLINE'){await this.absence.evaluateDue(job.scope_id,randomUUID());return;}
  throw new Error('Not a tournament deadline');
 }
}
