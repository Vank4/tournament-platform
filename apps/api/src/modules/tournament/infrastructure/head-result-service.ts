import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException,UnprocessableEntityException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {QueueTermsReader} from './queue-terms-reader.js';
import {headResultPolicy} from '../domain/head-result-policy.js';
import {strictFields,uuid} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {DurableCommandQueue} from '../../../infrastructure/persistence/durable-command-queue.js';
import type {Transaction,FoundationStore} from '../../../infrastructure/persistence/foundation-store.js';
@Injectable()
export class HeadResultService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(QueueTermsReader) private readonly terms:QueueTermsReader,@Inject(DurableCommandQueue) private readonly jobs:DurableCommandQueue){}
 private async scope(tx:Transaction,id:string){const match=uuid(id).toLowerCase(),first=(await tx.query<{instance_id:string}>('SELECT tournament_instance_id AS instance_id FROM tournament.match WHERE id=$1',[match])).rows[0];if(!first)throw new NotFoundException();await tx.query('SELECT id FROM tournament.tournament_instance WHERE id=$1 FOR UPDATE',[first.instance_id]);
  const m=(await tx.query<{id:string;state:string;started_at:Date|null;queue_id:string;format:string;next_match_id:string|null;next_match_slot:string|null}>(`SELECT m.id,m.state,m.started_at,q.id AS queue_id,t.format,m.next_match_id,m.next_match_slot FROM tournament.match m JOIN tournament.queue q ON q.instance_id=m.tournament_instance_id JOIN tournament.tournament_instance i ON i.id=q.instance_id JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id JOIN tournament.tournament_template t ON t.id=s.template_id WHERE m.id=$1 FOR UPDATE OF m`,[match])).rows[0]!;
  if(!(await tx.query("SELECT 1 FROM tournament.tournament_instance WHERE id=$1 AND status IN('ROSTER_LOCKED','IN_PROGRESS','COMPLETED')",[first.instance_id])).rowCount)throw new UnprocessableEntityException('Tournament result workflow is not active');
  const terms=await this.terms.currentWithin(tx,m.queue_id);if(m.format!=='SINGLE_ELIMINATION'||!terms.document.head_to_head||!(await tx.query('SELECT 1 FROM tournament.registration_terms WHERE id=$1 AND policy_candidate_id IS NOT NULL',[terms.id])).rowCount)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
  const policy=headResultPolicy(terms.document.head_to_head),p=(await tx.query<{entry_id:string;captain_user_id:string;slot:string}>(`SELECT p.entry_id,e.captain_user_id,p.slot FROM tournament.match_participant p JOIN tournament.competition_entry e ON e.id=p.entry_id WHERE p.match_id=$1 AND e.tournament_instance_id=$2 ORDER BY p.slot`,[match,first.instance_id])).rows;
  if(p.length!==2||p[0]!.slot!=='A'||p[1]!.slot!=='B'||p[0]!.entry_id===p[1]!.entry_id)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');return {...m,instance_id:first.instance_id,terms,policy,participants:p};
 }
 private async record(tx:Transaction,store:FoundationStore,actor:string,match:string,stage:string,correlation:string){await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:`HEAD_RESULT_${stage}`,resourceType:'MATCH_RESULT',resourceId:match,correlationId:correlation,metadata:{stage}});}
 submit(auth:string|undefined,id:string,value:unknown,key:string|undefined,correlation:string= randomUUID()){
  return this.auth.withSessionActor(auth,async(tx,actor,store,sid)=>{await this.auth.requireVerifiedActiveActor(tx,actor);const s=await this.scope(tx,id),b=strictFields(value,['claimed_winner_entry_id','score_a','score_b','evidence_urls','notes'],['claimed_winner_entry_id','score_a','score_b']);
   if(!Number.isInteger(b.score_a)||!Number.isInteger(b.score_b)||Number(b.score_a)<0||Number(b.score_b)<0||Number(b.score_a)>10000||Number(b.score_b)>10000||b.score_a===b.score_b)throw new BadRequestException('Strict non-tied integer score required');
   const winner=uuid(b.claimed_winner_entry_id).toLowerCase(),captain=s.participants.find(p=>p.captain_user_id===actor);if(!captain)throw new ForbiddenException('Original captain required');
   if(s.participants[Number(b.score_a)>Number(b.score_b)?0:1]!.entry_id!==winner)throw new BadRequestException('Winner/slot scores disagree');
   const evidence=b.evidence_urls??[];if(!Array.isArray(evidence)||evidence.length>5||evidence.some(v=>typeof v!=='string'||v.length>2048||!/^https:\/\/[^\s]+$/.test(v)))throw new BadRequestException('Invalid evidence references');
   const notes=b.notes??null;if(notes!==null&&(typeof notes!=='string'||notes.length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(notes)))throw new BadRequestException('Invalid private notes');
   const normalized={claimed_winner_entry_id:winner,score_a:b.score_a,score_b:b.score_b,evidence_urls:evidence,notes};
   return (await store.executeOnceWithin(tx,{actorId:actor,command:`HEAD_SUBMIT:${s.id}`,key:idempotencyKey(key),requestHash:hashToken(JSON.stringify(normalized))},async()=>{
    const old=(await tx.query<{id:string;claimed_winner_entry_id:string;score_a:number;score_b:number;evidence_urls:unknown;notes:string|null}>('SELECT id,claimed_winner_entry_id,score_a,score_b,evidence_urls,notes FROM tournament.match_submission WHERE match_id=$1 AND submitter_user_id=$2',[s.id,actor])).rows[0];
    if(old&&(old.claimed_winner_entry_id!==winner||old.score_a!==b.score_a||old.score_b!==b.score_b||JSON.stringify(old.evidence_urls)!==JSON.stringify(evidence)||old.notes!==notes))throw new ConflictException('Submission correction requires a new reviewed revision');
    if(!old&&(!['IN_PROGRESS','RESULT_PENDING'].includes(s.state)||!s.started_at))throw new ConflictException('Actual started match required');
    const submission=old?.id??randomUUID();if(!old)await tx.query("INSERT INTO tournament.match_submission(id,match_id,submitter_user_id,submitter_role,entry_id,claimed_winner_entry_id,score_a,score_b,evidence_urls,notes,session_id,source_terms_id) VALUES($1,$2,$3,'CAPTAIN',$4,$5,$6,$7,$8,$9,$10,$11)",[submission,s.id,actor,captain.entry_id,winner,b.score_a,b.score_b,JSON.stringify(evidence),notes,sid,s.terms.id]);
    const submissions=(await tx.query<{entry_id:string;claimed_winner_entry_id:string;score_a:number;score_b:number}>(`SELECT entry_id,claimed_winner_entry_id,score_a,score_b FROM tournament.match_submission WHERE match_id=$1 AND source_terms_id=$2 ORDER BY entry_id`,[s.id,s.terms.id])).rows;
    let state=s.state,resultId:string|undefined,deadline:Date|undefined,matching=false;
    if(submissions.length===1){state='RESULT_PENDING';await tx.query("UPDATE tournament.match SET state='RESULT_PENDING',updated_at=clock_timestamp() WHERE id=$1",[s.id]);}
    else if(submissions.length===2){const a=submissions[0]!,b=submissions[1]!;matching=a.claimed_winner_entry_id===b.claimed_winner_entry_id&&a.score_a===b.score_a&&a.score_b===b.score_b;
     const existing=(await tx.query<{id:string;deadline:Date}>('SELECT r.id,m.dispute_closes_at AS deadline FROM tournament.match_result r JOIN tournament.match m ON m.id=r.match_id WHERE r.match_id=$1',[s.id])).rows[0];
     if(existing){resultId=existing.id;deadline=existing.deadline;state=s.state;}
     else if(matching){resultId=randomUUID();await tx.query("INSERT INTO tournament.match_result(id,match_id,status,winner_entry_id,loser_entry_id,score_a,score_b,decided_by) VALUES($1,$2,'PROVISIONAL',$3,$4,$5,$6,'MUTUAL_SUBMISSION')",[resultId,s.id,a.claimed_winner_entry_id,s.participants.find(p=>p.entry_id!==a.claimed_winner_entry_id)!.entry_id,a.score_a,a.score_b]);
      await tx.query("UPDATE tournament.match SET state='PROVISIONAL',dispute_closes_at=(SELECT provisional_at+make_interval(secs=>$2::int) FROM tournament.match_result WHERE id=$3),updated_at=clock_timestamp() WHERE id=$1",[s.id,s.policy.dispute_seconds,resultId]);
      deadline=(await tx.query<{deadline:Date}>('SELECT dispute_closes_at AS deadline FROM tournament.match WHERE id=$1',[s.id])).rows[0]!.deadline;state='PROVISIONAL';
     }else{state='DISPUTED';await tx.query("UPDATE tournament.match SET state='DISPUTED',updated_at=clock_timestamp() WHERE id=$1",[s.id]);if(!(await tx.query("SELECT 1 FROM tournament.match_dispute WHERE match_id=$1 AND status IN('OPEN','UNDER_REVIEW')",[s.id])).rowCount)await tx.query("INSERT INTO tournament.match_dispute(id,match_id,disputant_user_id,disputant_entry_id,reason) VALUES($1,$2,$3,$4,'Captain submissions disagree; independent review required')",[randomUUID(),s.id,actor,captain.entry_id]);}
    }else throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    if(!old)await this.record(tx,store,actor,s.id,state,correlation);return {status:200,body:{submissionId:submission,matchId:s.id,submitterUserId:actor,matchState:state,isMatching:matching,...(resultId?{resultId}:{}),...(deadline?{disputeClosesAt:deadline.toISOString()}:{})}};
   })).body;
  });
 }
 finalize(auth:string|undefined,id:string,key:string|undefined,correlation:string=randomUUID()){
  return this.auth.withStaffActor(auth,'TOURNAMENT_OPERATIONS',async(tx,actor,store)=>{const s=await this.scope(tx,id);if((await tx.query('SELECT 1 FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=$1 AND r.user_id=$2',[s.instance_id,actor])).rowCount)throw new ForbiddenException('Independent staff finalizer required');
   return (await store.executeOnceWithin(tx,{actorId:actor,command:`HEAD_FINALIZE:${s.id}`,key:idempotencyKey(key),requestHash:hashToken('{}')},async()=>{
    const r=(await tx.query<{id:string;status:string;winner_entry_id:string;loser_entry_id:string;score_a:number;score_b:number;decided_by:string;ready:boolean}>(`SELECT r.*,m.dispute_closes_at<=clock_timestamp() AS ready FROM tournament.effective_match_result r JOIN tournament.match m ON m.id=r.match_id WHERE r.match_id=$1`,[s.id])).rows[0];
    if(!r||!r.ready||r.decided_by!=='MUTUAL_SUBMISSION'||!['PROVISIONAL','FINAL'].includes(r.status)||(await tx.query("SELECT 1 FROM tournament.match_dispute WHERE match_id=$1 AND status IN('OPEN','UNDER_REVIEW')",[s.id])).rowCount)throw new UnprocessableEntityException('Original result finality is not ready');
    if(r.status!=='FINAL'){await tx.query("UPDATE tournament.match_result SET status='FINAL',finalized_at=clock_timestamp() WHERE id=$1",[r.id]);await tx.query("UPDATE tournament.match SET state='FINAL',winner_entry_id=$2,completed_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=$1",[s.id,r.winner_entry_id]);}
    await tx.query('SELECT tournament.read_final_result_source($1)',[s.id]);await this.jobs.enqueueWithin(tx,'FINAL_RESULT_EFFECTS',s.id);if(r.status!=='FINAL')await this.record(tx,store,actor,s.id,'FINAL',correlation);
    return {status:200,body:{matchId:s.id,resultId:r.id,matchState:'FINAL',winnerEntryId:r.winner_entry_id,loserEntryId:r.loser_entry_id,scoreA:r.score_a,scoreB:r.score_b,bracketAdvanced:false,effectsPending:true,...(s.next_match_id?{nextMatchId:s.next_match_id,nextMatchSlot:s.next_match_slot}: {})}};
   })).body;
  });
 }
}
