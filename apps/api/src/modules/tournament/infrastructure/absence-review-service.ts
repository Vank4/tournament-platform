import {Inject,Injectable,NotFoundException,ForbiddenException,BadRequestException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {OperatorLobbyPort} from '../../operation/application/operator-lobby-port.js';
import {OperatorSanctionPort} from '../../moderation/application/operator-sanction-port.js';
import {CriticalCheckinPort} from '../../notification/application/critical-checkin-port.js';
import {ReviewedRegistrationPolicy} from './reviewed-registration-policy.js';
import {registrationTermsHash} from '../application/registration-terms-hash.js';
import {noShowReviewPolicy,playerFaultEvidenceReady,responsibilityClasses,type Responsibility} from '../domain/no-show-review.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {strictFields,uuid,text,oneOf} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import type {FoundationStore,Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import type {AttendancePolicy} from '../domain/attendance-policy.js';

type Member={id:string;user_id:string;entry_id:string};
type Review={id:string;instance_id:string;roster_member_id:string;proposer_id:string;terms_id:string;classification:Responsibility;rationale:string;evidence:Record<string,unknown>;evidence_hash:string;proposed_at:Date;confirmed_at?:Date|null};
export function absenceReviewInput(value:unknown){const v=strictFields(value,['roster_member_id','classification','rationale'],['roster_member_id','classification','rationale']);const rationale=text(v.rationale,1024).normalize('NFC');if(rationale.length>1024)throw new BadRequestException();return {roster_member_id:uuid(v.roster_member_id).toLowerCase(),classification:oneOf(v.classification,responsibilityClasses) as Responsibility,rationale};}
@Injectable()
export class AbsenceReviewService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(ReviewedRegistrationPolicy) private readonly policies:ReviewedRegistrationPolicy,@Inject(OperatorLobbyPort) private readonly operators:OperatorLobbyPort,@Inject(OperatorSanctionPort) private readonly sanctions:OperatorSanctionPort,@Inject(CriticalCheckinPort) private readonly notifications:CriticalCheckinPort){}
 private async members(tx:Transaction,instance:string){const rows=(await tx.query<Member>(`SELECT r.id,r.user_id,e.id AS entry_id FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=$1 AND r.registration_snapshot_id IS NOT NULL ORDER BY r.id LIMIT 1281`,[instance])).rows;if(rows.length>1280||new Set(rows.map(m=>m.user_id)).size!==rows.length)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');return rows;}
 private async member(tx:Transaction,instance:string,roster:string){const m=(await this.members(tx,instance)).find(m=>m.id===roster);if(!m)throw new NotFoundException();return m;}
 private async assigned(tx:Transaction,actor:string,instance:string){await this.auth.requireVerifiedActiveActor(tx,actor);if(await this.sanctions.blockedWithin(tx,actor)||!await this.operators.allowedLockedWithin(tx,actor,instance))throw new ForbiddenException();}
 private async window(tx:Transaction,instance:string){
  const w=(await tx.query<{instance_id:string;terms_id:string;policy:AttendancePolicy;opens_at:Date;closes_at:Date;grace_ends_at:Date;status:string;queue_id:string}>(`SELECT w.*,i.status,q.id AS queue_id FROM tournament.attendance_window w JOIN tournament.tournament_instance i ON i.id=w.instance_id JOIN tournament.queue q ON q.instance_id=i.id WHERE w.instance_id=$1 FOR UPDATE OF i`,[instance])).rows[0];
  if(!w)throw new ApplicationError('NO_SHOW_POLICY_REQUIRED');const terms=await this.policies.historicalWithin(tx,w.queue_id);
  if(!terms.document.no_show_review||!terms.document.attendance||terms.id!==w.terms_id||registrationTermsHash(terms.document.attendance)!==registrationTermsHash(w.policy)||w.opens_at.toISOString()!==w.policy.opens_at||w.closes_at.toISOString()!==w.policy.closes_at||w.grace_ends_at.getTime()!==w.closes_at.getTime()+w.policy.grace_seconds*1000||!(await tx.query("SELECT 1 FROM tournament.registration_lifecycle_transition WHERE instance_id=$1 AND action='FINAL_LOCK'",[instance])).rowCount)throw new ApplicationError('NO_SHOW_POLICY_REQUIRED');
  const policy=noShowReviewPolicy(terms.document.no_show_review);return {...w,terms,review_policy:policy};
 }
 private async evidence(tx:Transaction,instance:string,roster:string){
  const m=await this.member(tx,instance,roster),w=await this.window(tx,instance);
  const contacts=(await tx.query<{id:string;sequence:number;channel:string;outcome:string;evidence_note:string;occurred_at:Date}>('SELECT id,sequence,channel,outcome,evidence_note,occurred_at FROM tournament.attendance_contact WHERE instance_id=$1 AND roster_member_id=$2 ORDER BY sequence',[instance,roster])).rows.map(c=>({...c,occurred_at:c.occurred_at.toISOString()}));
  const fact=(await tx.query<{id:string;occurred_at:Date}>('SELECT id,occurred_at FROM tournament.attendance_fact WHERE instance_id=$1 AND roster_member_id=$2',[instance,roster])).rows[0];
  const deliveries=(await this.notifications.evidenceWithin(tx,instance,roster)).map(d=>({...d,occurred_at:d.occurred_at?.toISOString()??null}));
  const snapshot={instance_id:instance,roster_member_id:roster,entry_id:m.entry_id,terms_id:w.terms_id,review_policy:w.review_policy,attendance_policy:w.policy,grace_ends_at:w.grace_ends_at.toISOString(),check_in:fact?{id:fact.id,occurred_at:fact.occurred_at.toISOString()}:null,contacts,deliveries};
  const now=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now;
  return {m,w,now,snapshot,hash:registrationTermsHash(snapshot)};
 }
 private receipt(r:Review){return {id:r.id,instance_id:r.instance_id,roster_member_id:r.roster_member_id,classification:r.classification,evidence_hash:r.evidence_hash,confirmed:!!r.confirmed_at,financial_effects_authorized:false,result_effects_authorized:false};}
 private async review(tx:Transaction,instance:string,id:string){const r=(await tx.query<Review>('SELECT r.*,c.confirmed_at FROM tournament.absence_review r LEFT JOIN tournament.absence_confirmation c ON c.review_id=r.id WHERE r.id=$1 AND r.instance_id=$2',[id,instance])).rows[0];if(!r)throw new NotFoundException();return r;}
 private async staff(tx:Transaction,actor:string,sid:string,instance:string,proposer:string){await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');if(actor===proposer||(await this.members(tx,instance)).some(m=>m.user_id===actor))throw new ForbiddenException('Independent non-participant staff required');}
 private mapError(error:unknown):never{if((error as {code?:string}).code==='P0024')throw new ApplicationError('NO_SHOW_GUARD_NOT_MET');throw error;}
 operatorEvidence(authorization:string|undefined,id:string,rosterId:string,correlation:string){const instance=uuid(id).toLowerCase(),roster=uuid(rosterId).toLowerCase();return this.auth.withSessionActor(authorization,async(tx,actor,store)=>{
  await this.assigned(tx,actor,instance);await this.auth.limit('absence-evidence-actor',actor);const e=await this.evidence(tx,instance,roster);
  await this.audit(tx,store,actor,'ABSENCE_EVIDENCE_ACCESSED',roster,correlation);return {evidence:e.snapshot,evidence_hash:e.hash};
 });}
 list(authorization:string|undefined,id:string){const instance=uuid(id).toLowerCase();return this.auth.withSessionActor(authorization,async(tx,actor)=>{await this.assigned(tx,actor,instance);await this.auth.limit('absence-list-actor',actor);await this.window(tx,instance);const rows=(await tx.query<Review>('SELECT r.*,c.confirmed_at FROM tournament.absence_review r LEFT JOIN tournament.absence_confirmation c ON c.review_id=r.id WHERE r.instance_id=$1 ORDER BY r.proposed_at DESC,r.id DESC LIMIT 51',[instance])).rows;return {items:rows.slice(0,50).map(r=>this.receipt(r)),more:rows.length>50};});}
 async propose(authorization:string|undefined,id:string,value:unknown,key:string|undefined,correlation:string){const instance=uuid(id).toLowerCase(),input=absenceReviewInput(value),mutationKey=idempotencyKey(key);
  const target=await this.auth.withSessionActor(authorization,async(tx,actor)=>{await this.assigned(tx,actor,instance);return (await this.member(tx,instance,input.roster_member_id)).user_id;});
  return this.auth.withSessionActors(authorization,[target],async(tx,actor,store)=>{
   const e=await this.evidence(tx,instance,input.roster_member_id);if(e.m.user_id!==target)throw new NotFoundException();await this.assigned(tx,actor,instance);await this.auth.limit('absence-propose-actor',actor);
   return (await store.executeOnceWithin(tx,{actorId:actor,command:`ABSENCE_PROPOSE:${instance}`,key:mutationKey,requestHash:hashToken(JSON.stringify(input))},async()=>{
    if(e.w.status!=='ROSTER_LOCKED'||e.now<e.w.grace_ends_at||e.snapshot.check_in||(await tx.query('SELECT 1 FROM tournament.absence_confirmation WHERE roster_member_id=$1',[e.m.id])).rowCount)throw new ApplicationError('NO_SHOW_GUARD_NOT_MET');
    const r=(await tx.query<Review>(`INSERT INTO tournament.absence_review(id,instance_id,roster_member_id,proposer_id,terms_id,classification,rationale,evidence,evidence_hash) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,[randomUUID(),instance,e.m.id,actor,e.w.terms_id,input.classification,input.rationale,e.snapshot,e.hash])).rows[0]!;
    await this.record(tx,store,actor,'ABSENCE_REVIEW_PROPOSED',r.id,correlation);return {status:200,body:this.receipt(r)};
   })).body;
  }).catch(error=>this.mapError(error));
 }
 staffRead(authorization:string|undefined,id:string,reviewId:string,correlation:string){const instance=uuid(id).toLowerCase(),rid=uuid(reviewId).toLowerCase();return this.auth.withStaffActor(authorization,'TOURNAMENT_OPERATIONS',async(tx,actor,store,sid)=>{
  const r=await this.review(tx,instance,rid);await this.staff(tx,actor,sid,instance,r.proposer_id);await this.auth.limit('absence-staff-read',actor);await this.window(tx,instance);await this.audit(tx,store,actor,'ABSENCE_EVIDENCE_ACCESSED',rid,correlation);return {...this.receipt(r),rationale:r.rationale,evidence:r.evidence};
 });}
 async confirm(authorization:string|undefined,id:string,reviewId:string,value:unknown,key:string|undefined,correlation:string){
  const instance=uuid(id).toLowerCase(),rid=uuid(reviewId).toLowerCase(),input=strictFields(value,['evidence_hash'],['evidence_hash']),mutationKey=idempotencyKey(key);
  if(typeof input.evidence_hash!=='string'||!/^([a-f0-9]{64})$/.test(input.evidence_hash))throw new BadRequestException();
  const found=await this.auth.withStaffActor(authorization,'TOURNAMENT_OPERATIONS',async(tx,actor,_store,sid)=>{const r=await this.review(tx,instance,rid);await this.staff(tx,actor,sid,instance,r.proposer_id);const m=await this.member(tx,instance,r.roster_member_id);return {subject:m.user_id,proposer:r.proposer_id};});
  return this.auth.withSessionActors(authorization,[found.subject,found.proposer],async(tx,actor,store,sid)=>{
   const r=await this.review(tx,instance,rid);await this.staff(tx,actor,sid,instance,r.proposer_id);const e=await this.evidence(tx,instance,r.roster_member_id);if(r.proposer_id!==found.proposer||e.m.user_id!==found.subject)throw new NotFoundException();await this.assigned(tx,r.proposer_id,instance);await this.auth.limit('absence-confirm-actor',actor);
   return (await store.executeOnceWithin(tx,{actorId:actor,command:`ABSENCE_CONFIRM:${rid}`,key:mutationKey,requestHash:hashToken(JSON.stringify(input))},async()=>{
    if(r.evidence_hash!==input.evidence_hash)throw new ApplicationError('NO_SHOW_REVIEW_CONFLICT');
    const old=(await tx.query<{review_id:string;checker_id:string}>('SELECT review_id,checker_id FROM tournament.absence_confirmation WHERE roster_member_id=$1',[r.roster_member_id])).rows[0];
    if(old){if(old.review_id!==rid)throw new ApplicationError('NO_SHOW_REVIEW_CONFLICT');return {status:200,body:{...this.receipt(r),confirmed:true}};}
    const latest=(await tx.query<{id:string}>('SELECT id FROM tournament.absence_review WHERE roster_member_id=$1 ORDER BY proposed_at DESC,id DESC LIMIT 1',[r.roster_member_id])).rows[0];
    if(latest?.id!==rid||r.evidence_hash!==input.evidence_hash||e.hash!==r.evidence_hash)throw new ApplicationError('NO_SHOW_REVIEW_CONFLICT');
    if(e.w.status!=='ROSTER_LOCKED'||e.now<e.w.grace_ends_at||e.snapshot.check_in||r.classification==='UNRESOLVED')throw new ApplicationError('NO_SHOW_GUARD_NOT_MET');
    if(r.classification==='PLAYER_FAULT'&&!playerFaultEvidenceReady({now:e.now.getTime(),closes:e.w.closes_at.getTime(),graceEnds:e.w.grace_ends_at.getTime(),checkedIn:!!e.snapshot.check_in,intervalSeconds:e.w.policy.contact_interval_seconds,contacts:e.snapshot.contacts.map(c=>({sequence:c.sequence,at:Date.parse(c.occurred_at)})),deliveries:e.snapshot.deliveries.map(d=>({channel:d.channel,status:d.status,at:d.occurred_at===null?NaN:Date.parse(d.occurred_at)}))}))throw new ApplicationError('NO_SHOW_GUARD_NOT_MET');
    await tx.query('INSERT INTO tournament.absence_confirmation(review_id,roster_member_id,checker_id) VALUES ($1,$2,$3)',[rid,r.roster_member_id,actor]);await this.record(tx,store,actor,'ABSENCE_REVIEW_CONFIRMED',rid,correlation);return {status:200,body:{...this.receipt(r),confirmed:true}};
   })).body;
  }).catch(error=>this.mapError(error));
 }
 /** Trusted application command; no HTTP endpoint, delivery-success override, timer or adjudication. */
 async evaluateDue(id:string,correlation:string){const instance=uuid(id).toLowerCase();return this.auth.withSystemTransaction(async(tx,store)=>{
  const found=await this.members(tx,instance);await this.auth.lockIdentitiesWithin(tx,found.map(m=>m.user_id));const w=await this.window(tx,instance);if((await this.members(tx,instance)).map(m=>m.id).join()!==found.map(m=>m.id).join())throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
  const now=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now;const total={requested:0,delivered:0,failed:0};if(w.status!=='ROSTER_LOCKED'||now<w.closes_at||now>=w.grace_ends_at)return total;
  for(const m of found){if((await tx.query('SELECT 1 FROM tournament.attendance_fact WHERE roster_member_id=$1',[m.id])).rowCount)continue;const r=await this.notifications.requestAndDeliverLocalWithin(tx,store,{instance,roster:m.id,user:m.user_id,correlation});total.requested+=r.requested;total.delivered+=r.delivered;total.failed+=r.failed;}return total;
 }).catch(error=>this.mapError(error));}
 /** Bounded one-shot scheduler seam. No always-on deployment or cross-owner SQL. */
 async runDueBatch(correlation:string){const ids=await this.auth.withSystemTransaction(async tx=>(await tx.query<{instance_id:string}>(`SELECT w.instance_id FROM tournament.attendance_window w JOIN tournament.tournament_instance i ON i.id=w.instance_id JOIN tournament.registration_terms t ON t.id=w.terms_id WHERE i.status='ROSTER_LOCKED' AND w.closes_at<=clock_timestamp() AND w.grace_ends_at>clock_timestamp() AND t.document ? 'no_show_review' ORDER BY w.closes_at,w.instance_id LIMIT 20`)).rows);
  const results=[];for(const row of ids)try{results.push({instance_id:row.instance_id,status:'PROCESSED',...await this.evaluateDue(row.instance_id,correlation)});}catch(error){results.push({instance_id:row.instance_id,status:'FAILED',code:error instanceof ApplicationError?error.code:'DEPENDENCY_UNAVAILABLE'});}return {items:results};
 }
 private async audit(tx:Transaction,store:FoundationStore,actor:string,type:string,id:string,correlation:string){await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:type,resourceType:'ABSENCE_REVIEW',resourceId:id,correlationId:correlation,metadata:{review_or_roster_id:id}});}
 private async record(tx:Transaction,store:FoundationStore,actor:string,type:string,id:string,correlation:string){await this.audit(tx,store,actor,type,id,correlation);await store.appendOutbox(tx,{eventId:randomUUID(),eventType:type,eventVersion:1,aggregateType:type==='ABSENCE_REVIEW_PROPOSED'?'ABSENCE_REVIEW':'ABSENCE_CONFIRMATION',aggregateId:id,aggregateVersion:'1',correlationId:correlation,occurredAt:new Date().toISOString(),payload:{review_id:id}});}
 /** Internal Tournament source port: no private notes or authority from a supplied review ID. */
 async confirmedMemberWithin(tx:Transaction,instance:string,roster:string){
  const e=await this.evidence(tx,instance,roster),r=(await tx.query<{id:string;classification:Responsibility;evidence_hash:string;proposer_id:string;checker_id:string}>(`SELECT r.id,r.classification,r.evidence_hash,r.proposer_id,c.checker_id FROM tournament.absence_review r JOIN tournament.absence_confirmation c ON c.review_id=r.id WHERE c.roster_member_id=$1 AND r.instance_id=$2`,[roster,instance])).rows[0];
  return {checked_in:!!e.snapshot.check_in,review_id:r?.id??null,classification:r?.classification??null,confirmed:!!r,proof_valid:!!r&&r.proposer_id!==r.checker_id&&r.evidence_hash===e.hash&&r.classification==='PLAYER_FAULT'&&playerFaultEvidenceReady({now:e.now.getTime(),closes:e.w.closes_at.getTime(),graceEnds:e.w.grace_ends_at.getTime(),checkedIn:!!e.snapshot.check_in,intervalSeconds:e.w.policy.contact_interval_seconds,contacts:e.snapshot.contacts.map(c=>({sequence:c.sequence,at:Date.parse(c.occurred_at)})),deliveries:e.snapshot.deliveries.map(d=>({channel:d.channel,status:d.status,at:d.occurred_at===null?NaN:Date.parse(d.occurred_at)}))})};
 }
}
