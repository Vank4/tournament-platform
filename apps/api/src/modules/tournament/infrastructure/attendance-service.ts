import {BadRequestException,Inject,Injectable,NotFoundException,ForbiddenException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {DisplayNamesPort} from '../../identity/application/display-names-port.js';
import {OperatorLobbyPort} from '../../operation/application/operator-lobby-port.js';
import {OperatorSanctionPort} from '../../moderation/application/operator-sanction-port.js';
import {ReviewedRegistrationPolicy} from './reviewed-registration-policy.js';
import {registrationTermsHash} from '../application/registration-terms-hash.js';
import {attendancePolicy,attendancePhase,type AttendancePolicy} from '../domain/attendance-policy.js';
import type {QueueTermsDocument} from '../domain/queue-terms-document.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {strictFields,uuid,text,oneOf} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import type {Transaction,FoundationStore} from '../../../infrastructure/persistence/foundation-store.js';

export function contactInput(value:unknown){
 const v=strictFields(value,['roster_member_id','expected_attempts','channel','outcome','evidence_note'],['roster_member_id','expected_attempts','channel','outcome','evidence_note']);
 if(!Number.isInteger(v.expected_attempts)||Number(v.expected_attempts)<0||Number(v.expected_attempts)>2)throw new BadRequestException();
 const note=text(v.evidence_note,1024).normalize('NFC');if(note.length>1024)throw new BadRequestException();
 return {roster_member_id:uuid(v.roster_member_id).toLowerCase(),expected_attempts:Number(v.expected_attempts),channel:oneOf(v.channel,['IN_APP','PHONE','OTHER']),outcome:oneOf(v.outcome,['NO_RESPONSE','REACHED','DELIVERY_FAILED']),evidence_note:note};
}
type Member={id:string;user_id:string;entry_id:string};
type Window={instance_id:string;terms_id:string;policy:AttendancePolicy;opens_at:Date;closes_at:Date;grace_ends_at:Date;status:string;queue_id:string};
type Fact={id:string;occurred_at:Date};
type Contact=Fact&{sequence:number;channel:string;outcome:string};
@Injectable()
export class AttendanceService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(ReviewedRegistrationPolicy) private readonly policy:ReviewedRegistrationPolicy,
  @Inject(OperatorLobbyPort) private readonly operators:OperatorLobbyPort,@Inject(OperatorSanctionPort) private readonly sanctions:OperatorSanctionPort,
  @Inject(DisplayNamesPort) private readonly names:DisplayNamesPort){}
 async initializeWithin(tx:Transaction,_store:FoundationStore,instance:string,terms:string,document:QueueTermsDocument,_correlation:string){
  if(!document.attendance)return;const policy=attendancePolicy(document.attendance,document.scheduling);
  await tx.query(`INSERT INTO tournament.attendance_window(instance_id,terms_id,policy,opens_at,closes_at,grace_ends_at) VALUES ($1,$2,$3,$4,$5,$6)`,[instance,terms,policy,new Date(policy.opens_at),new Date(policy.closes_at),new Date(Date.parse(policy.closes_at)+policy.grace_seconds*1000)]);
 }
 private async membersWithin(tx:Transaction,instance:string){const rows=(await tx.query<Member>(`SELECT r.id,r.user_id,e.id AS entry_id FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=$1 AND r.registration_snapshot_id IS NOT NULL ORDER BY r.id LIMIT 1281`,[instance])).rows;
  if(rows.length>1280||new Set(rows.map(r=>r.user_id)).size!==rows.length)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');return rows;}
 private async memberWithin(tx:Transaction,instance:string,match:(m:Member)=>boolean){const member=(await this.membersWithin(tx,instance)).find(match);if(!member)throw new NotFoundException();return member;}
 private async windowWithin(tx:Transaction,instance:string){
  const w=(await tx.query<Window>(`SELECT w.*,i.status,q.id AS queue_id FROM tournament.attendance_window w JOIN tournament.tournament_instance i ON i.id=w.instance_id JOIN tournament.queue q ON q.instance_id=i.id WHERE w.instance_id=$1 FOR UPDATE OF i`,[instance])).rows[0];
  if(!w)throw new ApplicationError('ATTENDANCE_POLICY_REQUIRED');const terms=await this.policy.historicalWithin(tx,w.queue_id);
  if(!terms.document.attendance||terms.id!==w.terms_id||registrationTermsHash(terms.document.attendance)!==registrationTermsHash(w.policy)||!(await tx.query("SELECT 1 FROM tournament.registration_lifecycle_transition WHERE instance_id=$1 AND action='FINAL_LOCK'",[instance])).rowCount)throw new ApplicationError('ATTENDANCE_POLICY_REQUIRED');
  attendancePolicy(w.policy,terms.document.scheduling);if(w.opens_at.toISOString()!==w.policy.opens_at||w.closes_at.toISOString()!==w.policy.closes_at||w.grace_ends_at.getTime()!==w.closes_at.getTime()+w.policy.grace_seconds*1000)throw new ApplicationError('ATTENDANCE_POLICY_REQUIRED');return w;
 }
 private async now(tx:Transaction){return (await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now;}
 private async fact(tx:Transaction,roster:string){return (await tx.query<Fact>('SELECT id,occurred_at FROM tournament.attendance_fact WHERE roster_member_id=$1',[roster])).rows[0];}
 private async contacts(tx:Transaction,roster:string){return (await tx.query<Contact>('SELECT id,sequence,channel,outcome,occurred_at FROM tournament.attendance_contact WHERE roster_member_id=$1 ORDER BY sequence',[roster])).rows;}
 private checkedReceipt(w:Window,m:Member,f:Fact){return {instance_id:w.instance_id,roster_member_id:m.id,check_in_id:f.id,checked_in_at:f.occurred_at.toISOString(),timing:f.occurred_at<w.closes_at?'ON_TIME':'DURING_GRACE'};}
 private async assigned(tx:Transaction,actor:string,instance:string){await this.auth.requireVerifiedActiveActor(tx,actor);if(await this.sanctions.blockedWithin(tx,actor)||!await this.operators.allowedLockedWithin(tx,actor,instance))throw new ForbiddenException();}
 private mapError(error:unknown):never{const code=(error as {code?:string}).code;if(code==='P0022')throw new ApplicationError('ATTENDANCE_CLOSED');if(code==='P0023')throw new ApplicationError('CONTACT_GUARD_NOT_MET');throw error;}
 read(authorization:string|undefined,id:string){const instance=uuid(id).toLowerCase();return this.auth.withSessionActor(authorization,async(tx,actor)=>{
  await this.auth.limit('attendance-read-actor',actor);const m=await this.memberWithin(tx,instance,m=>m.user_id===actor),w=await this.windowWithin(tx,instance),f=await this.fact(tx,m.id),now=await this.now(tx);
  return {instance_id:instance,roster_member_id:m.id,policy:w.policy,grace_ends_at:w.grace_ends_at.toISOString(),phase:attendancePhase(w.policy,now.getTime(),!!f),open:w.status==='ROSTER_LOCKED'&&now>=w.opens_at&&now<w.grace_ends_at,check_in:f?this.checkedReceipt(w,m,f):null};
 });}
 checkIn(authorization:string|undefined,id:string,value:unknown,key:string|undefined,correlation:string){const instance=uuid(id).toLowerCase();strictFields(value,[],[]);const mutationKey=idempotencyKey(key);
  return this.auth.withSessionActor(authorization,async(tx,actor,store)=>{
   await this.auth.requireVerifiedActiveActor(tx,actor);await this.auth.limit('attendance-checkin-actor',actor);const m=await this.memberWithin(tx,instance,m=>m.user_id===actor),w=await this.windowWithin(tx,instance);
   return (await store.executeOnceWithin(tx,{actorId:actor,command:`ATTENDANCE_CHECK_IN:${instance}`,key:mutationKey,requestHash:hashToken('{}')},async()=>{
    const old=await this.fact(tx,m.id);if(old)return {status:200,body:this.checkedReceipt(w,m,old)};
    const now=await this.now(tx);if(w.status!=='ROSTER_LOCKED'||now<w.opens_at||now>=w.grace_ends_at)throw new ApplicationError('ATTENDANCE_CLOSED');
    const f=(await tx.query<Fact>('INSERT INTO tournament.attendance_fact(id,instance_id,roster_member_id,user_id) VALUES ($1,$2,$3,$4) RETURNING id,occurred_at',[randomUUID(),instance,m.id,actor])).rows[0]!;
    await this.record(tx,store,actor,'TOURNAMENT_MEMBER_CHECKED_IN',f.id,instance,m.id,correlation,f.occurred_at);
    return {status:200,body:this.checkedReceipt(w,m,f)};
   })).body;
  }).catch(error=>this.mapError(error));
 }
 board(authorization:string|undefined,id:string,includeTeams=false){const instance=uuid(id).toLowerCase();return this.auth.withSessionActor(authorization,async(tx,actor)=>{
  await this.auth.limit('attendance-board-actor',actor);const w=await this.windowWithin(tx,instance);await this.assigned(tx,actor,instance);const now=await this.now(tx),items=[];
  for(const m of await this.membersWithin(tx,instance)){const f=await this.fact(tx,m.id);items.push({roster_member_id:m.id,entry_id:m.entry_id,phase:attendancePhase(w.policy,now.getTime(),!!f),check_in:f?this.checkedReceipt(w,m,f):null,contacts:(await this.contacts(tx,m.id)).map(c=>({...c,occurred_at:c.occurred_at.toISOString()}))});}
  const board={instance_id:instance,policy:w.policy,grace_ends_at:w.grace_ends_at.toISOString(),instance_status:w.status,items,no_show_authorized:false};
  if(!includeTeams)return board;
  const roster=(await tx.query<{id:string;user_id:string;entry_id:string;name:string;role:string;uid:string|null}>(`SELECT r.id,r.user_id,e.id AS entry_id,e.team_name AS name,r.role,r.game_account_uid AS uid FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=$1 AND r.registration_snapshot_id IS NOT NULL ORDER BY e.entry_number,r.id LIMIT 1281`,[instance])).rows;
  if(roster.length>1280)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');const names=await this.names.within(tx,roster.map(r=>r.user_id));
  const teams=new Map<string,{id:string;name:string;checkedInCount:number;totalMembers:number;members:{id:string;name:string|null;uid:string|null;isCaptain:boolean;isCheckedIn:boolean;checkinTime:string|null}[]}>();
  for(const r of roster){const fact=items.find(i=>i.roster_member_id===r.id)?.check_in??null,team=teams.get(r.entry_id)??{id:r.entry_id,name:r.name,checkedInCount:0,totalMembers:0,members:[]};team.totalMembers++;if(fact)team.checkedInCount++;team.members.push({id:r.id,name:names.find(n=>n.id===r.user_id)?.name??null,uid:r.uid,isCaptain:r.role==='CAPTAIN',isCheckedIn:!!fact,checkinTime:fact?.checked_in_at??null});teams.set(r.entry_id,team);}
  return {...board,teams:[...teams.values()]};
 });}
 async contact(authorization:string|undefined,id:string,value:unknown,key:string|undefined,correlation:string){const instance=uuid(id).toLowerCase(),input=contactInput(value),mutationKey=idempotencyKey(key);
  const target=await this.auth.withSessionActor(authorization,async(tx,actor)=>{await this.assigned(tx,actor,instance);return (await this.memberWithin(tx,instance,m=>m.id===input.roster_member_id)).user_id;});
  return this.auth.withSessionActors(authorization,[target],async(tx,actor,store)=>{
   await this.auth.limit('attendance-contact-actor',actor);const m=await this.memberWithin(tx,instance,m=>m.id===input.roster_member_id);
   if(m.user_id!==target)throw new NotFoundException();const w=await this.windowWithin(tx,instance);await this.assigned(tx,actor,instance);
   return (await store.executeOnceWithin(tx,{actorId:actor,command:`ATTENDANCE_CONTACT:${instance}`,key:mutationKey,requestHash:hashToken(JSON.stringify(input))},async()=>{
    const contacts=await this.contacts(tx,m.id);if(contacts.length!==input.expected_attempts)throw new ApplicationError('CONTACT_REVISION_CONFLICT');
    const now=await this.now(tx),last=contacts.at(-1);if(w.status!=='ROSTER_LOCKED'||now<w.closes_at||now>=w.grace_ends_at||await this.fact(tx,m.id)||contacts.length>=w.policy.required_contact_attempts||last&&now.getTime()<last.occurred_at.getTime()+w.policy.contact_interval_seconds*1000)throw new ApplicationError('CONTACT_GUARD_NOT_MET');
    const c=(await tx.query<Contact>(`INSERT INTO tournament.attendance_contact(id,instance_id,roster_member_id,operator_user_id,sequence,channel,outcome,evidence_note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,sequence,channel,outcome,occurred_at`,[randomUUID(),instance,m.id,actor,contacts.length+1,input.channel,input.outcome,input.evidence_note])).rows[0]!;
    await this.record(tx,store,actor,'TOURNAMENT_CONTACT_RECORDED',c.id,instance,m.id,correlation,c.occurred_at,c.sequence);
    return {status:200,body:{instance_id:instance,roster_member_id:m.id,...c,occurred_at:c.occurred_at.toISOString()}};
   })).body;
  }).catch(error=>this.mapError(error));
 }
 private async record(tx:Transaction,store:FoundationStore,actor:string,event:string,id:string,instance:string,roster:string,correlation:string,at:Date,sequence?:number){
  const metadata={instance_id:instance,roster_member_id:roster,...(sequence===undefined?{}:{sequence})};
  await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:event,resourceType:'TOURNAMENT_ATTENDANCE',resourceId:id,correlationId:correlation,metadata});
  await store.appendOutbox(tx,{eventId:randomUUID(),eventType:event,eventVersion:1,aggregateType:sequence===undefined?'TOURNAMENT_ATTENDANCE':'TOURNAMENT_CONTACT',aggregateId:id,aggregateVersion:'1',correlationId:correlation,occurredAt:at.toISOString(),payload:metadata});
 }
}
