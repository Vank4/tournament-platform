import {BadRequestException,Inject,Injectable,NotFoundException,ForbiddenException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {ReadinessNotificationPort} from '../../notification/application/readiness-notification-port.js';
import {OperatorLobbyPort} from '../../operation/application/operator-lobby-port.js';
import {OperatorSanctionPort} from '../../moderation/application/operator-sanction-port.js';
import {ReviewedRegistrationPolicy} from './reviewed-registration-policy.js';
import {registrationTermsHash} from '../application/registration-terms-hash.js';
import {readinessPolicy,readinessState,latestDueReminder,type ReadinessPolicy} from '../domain/readiness-policy.js';
import type {QueueTermsDocument} from '../domain/queue-terms-document.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {strictFields,uuid,text,oneOf} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import type {Transaction,FoundationStore} from '../../../infrastructure/persistence/foundation-store.js';

export function readinessInput(value:unknown){
 const v=strictFields(value,['state','expected_revision','issue_reason','note'],['state','expected_revision']);
 const state=oneOf(v.state,['READY_CONFIRMED','ISSUE_REPORTED']) as 'READY_CONFIRMED'|'ISSUE_REPORTED';
 if(!Number.isInteger(v.expected_revision)||Number(v.expected_revision)<0||Number(v.expected_revision)>=2147483647)throw new BadRequestException();
 if(state==='READY_CONFIRMED'&&(v.issue_reason!==undefined||v.note!==undefined))throw new BadRequestException();
 const note=v.note===undefined?null:text(v.note,512).normalize('NFC');if(note&&note.length>512)throw new BadRequestException();
 return {state,expected_revision:Number(v.expected_revision),issue_reason:state==='ISSUE_REPORTED'?oneOf(v.issue_reason,['late','device','network','cannot-attend','other']):null,note};
}
type Window={instance_id:string;terms_id:string;policy:ReadinessPolicy;opens_at:Date;closes_at:Date;status:string;queue_id:string;now:Date};
type Member={id:string;user_id:string;entry_id:string};
type ResponseFact={state:'READY_CONFIRMED'|'ISSUE_REPORTED';revision:number;issue_reason:string|null;note:string|null;occurred_at:Date};
@Injectable()
export class ReadinessService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(ReviewedRegistrationPolicy) private readonly policy:ReviewedRegistrationPolicy,
  @Inject(ReadinessNotificationPort) private readonly notifications:ReadinessNotificationPort,@Inject(OperatorLobbyPort) private readonly operators:OperatorLobbyPort,@Inject(OperatorSanctionPort) private readonly operatorSanctions:OperatorSanctionPort){}
 async initializeWithin(tx:Transaction,store:FoundationStore,instance:string,terms:string,document:QueueTermsDocument,correlation:string){
  if(!document.readiness)return;const policy=readinessPolicy(document.readiness);
  const old=(await tx.query<{terms_id:string;policy:ReadinessPolicy}>('SELECT terms_id,policy FROM tournament.readiness_window WHERE instance_id=$1',[instance])).rows[0];
  if(old){if(old.terms_id!==terms||registrationTermsHash(old.policy)!==registrationTermsHash(policy))throw new ApplicationError('READINESS_POLICY_REQUIRED');return;}
  const window=(await tx.query<{opens_at:Date;closes_at:Date}>(`INSERT INTO tournament.readiness_window(instance_id,terms_id,policy,closes_at) VALUES ($1,$2,$3,$4) RETURNING opens_at,closes_at`,[instance,terms,policy,new Date(document.scheduling.starts_at)])).rows[0]!;
  for(const member of await this.membersWithin(tx,instance))await this.notifications.scheduleWithin(tx,store,{instance,user:member.user_id,kind:'READINESS_REQUEST',offset:0,due:window.opens_at,correlation});
 }
 private async membersWithin(tx:Transaction,instance:string):Promise<Member[]>{
  const rows=(await tx.query<Member>(`SELECT r.id,r.user_id,e.id AS entry_id FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=$1 AND r.registration_snapshot_id IS NOT NULL ORDER BY r.id LIMIT 1281`,[instance])).rows;
  if(rows.length>1280||new Set(rows.map(r=>r.user_id)).size!==rows.length)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');return rows;
 }
 private async windowWithin(tx:Transaction,instance:string):Promise<Window>{
  const w=(await tx.query<Window>(`SELECT w.*,i.status,q.id AS queue_id,clock_timestamp() AS now FROM tournament.readiness_window w JOIN tournament.tournament_instance i ON i.id=w.instance_id JOIN tournament.queue q ON q.instance_id=i.id WHERE w.instance_id=$1 FOR UPDATE OF i`,[instance])).rows[0];
  if(!w)throw new ApplicationError('READINESS_POLICY_REQUIRED');const terms=await this.policy.historicalWithin(tx,w.queue_id);
  if(!terms.document.readiness||terms.id!==w.terms_id||registrationTermsHash(terms.document.readiness)!==registrationTermsHash(w.policy)||w.closes_at.toISOString()!==terms.document.scheduling.starts_at||!(await tx.query("SELECT 1 FROM tournament.registration_lifecycle_transition WHERE instance_id=$1 AND action='FINAL_LOCK'",[instance])).rowCount)throw new ApplicationError('READINESS_POLICY_REQUIRED');
  readinessPolicy(w.policy);return w;
 }
 private async latestWithin(tx:Transaction,member:string):Promise<ResponseFact|undefined>{return (await tx.query<ResponseFact>('SELECT state,revision,issue_reason,note,occurred_at FROM tournament.readiness_response WHERE roster_member_id=$1 ORDER BY revision DESC LIMIT 1',[member])).rows[0];}
 private receipt(w:Window,m:Member,r:ResponseFact|undefined){return {instance_id:w.instance_id,roster_member_id:m.id,state:readinessState(r,w.now.getTime(),w.closes_at.getTime()),revision:r?.revision??0,policy_version:w.policy.policy_version,opens_at:w.opens_at.toISOString(),closes_at:w.closes_at.toISOString()};}
 private async ownedWithin(tx:Transaction,instance:string,actor:string){const m=(await this.membersWithin(tx,instance)).find(m=>m.user_id===actor);if(!m)throw new NotFoundException();return m;}
 read(authorization:string|undefined,id:string){const instance=uuid(id).toLowerCase();return this.auth.withSessionActor(authorization,async(tx,actor)=>{
  await this.auth.limit('readiness-read-actor',actor);const m=await this.ownedWithin(tx,instance,actor),w=await this.windowWithin(tx,instance),r=await this.latestWithin(tx,m.id);
  return {...this.receipt(w,m,r),open:w.status==='ROSTER_LOCKED'&&w.now>=w.opens_at&&w.now<w.closes_at,issue_reason:r?.issue_reason??null,note:r?.note??null};
 });}
 respond(authorization:string|undefined,id:string,value:unknown,key:string|undefined,correlation:string){const instance=uuid(id).toLowerCase(),input=readinessInput(value),mutationKey=idempotencyKey(key);
  return this.auth.withSessionActor(authorization,async(tx,actor,store)=>{
   await this.auth.requireVerifiedActiveActor(tx,actor);await this.auth.limit('readiness-response-actor',actor);const m=await this.ownedWithin(tx,instance,actor),w=await this.windowWithin(tx,instance);
   return (await store.executeOnceWithin(tx,{actorId:actor,command:`READINESS_RESPONSE:${instance}`,key:mutationKey,requestHash:hashToken(JSON.stringify(input))},async()=>{
    if(w.status!=='ROSTER_LOCKED'||w.now<w.opens_at||w.now>=w.closes_at)throw new ApplicationError('READINESS_CLOSED');
    const old=await this.latestWithin(tx,m.id);if((old?.revision??0)!==input.expected_revision)throw new ApplicationError('READINESS_REVISION_CONFLICT');
    if(old&&old.state===input.state&&old.issue_reason===input.issue_reason&&old.note===input.note)return {status:200,body:this.receipt(w,m,old)};
    const r=(await tx.query<ResponseFact>(`INSERT INTO tournament.readiness_response(id,instance_id,roster_member_id,user_id,revision,state,issue_reason,note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING state,revision,issue_reason,note,occurred_at`,[randomUUID(),instance,m.id,actor,input.expected_revision+1,input.state,input.issue_reason,input.note])).rows[0]!;
    await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'READINESS_RESPONSE_RECORDED',resourceType:'TOURNAMENT_ROSTER',resourceId:m.id,correlationId:correlation,metadata:{instance_id:instance,state:r.state,revision:r.revision}});
    await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'READINESS_RESPONSE_RECORDED',eventVersion:1,aggregateType:'TOURNAMENT_READINESS_MEMBER',aggregateId:m.id,aggregateVersion:String(r.revision),correlationId:correlation,occurredAt:r.occurred_at.toISOString(),payload:{instance_id:instance,roster_member_id:m.id,state:r.state,revision:r.revision}});
    return {status:200,body:this.receipt(w,m,r)};
   })).body;
  }).catch(error=>{if((error as {code:string}).code==='P0021')throw new ApplicationError('READINESS_CLOSED');throw error;});
 }
 attention(authorization:string|undefined,id:string){const instance=uuid(id).toLowerCase();return this.auth.withSessionActor(authorization,async(tx,actor)=>{
  await this.auth.requireVerifiedActiveActor(tx,actor);await this.auth.limit('readiness-attention-actor',actor);if(await this.operatorSanctions.blockedWithin(tx,actor)||!await this.operators.allowedWithin(tx,actor,instance))throw new ForbiddenException();const w=await this.windowWithin(tx,instance),items=[];
  for(const m of await this.membersWithin(tx,instance)){const r=await this.latestWithin(tx,m.id),state=readinessState(r,w.now.getTime(),w.closes_at.getTime());if(state!=='READY_CONFIRMED')items.push({roster_member_id:m.id,entry_id:m.entry_id,state,issue_reason:r?.issue_reason??null});}
  return {instance_id:instance,items,attendance_confirmed:false};
 });}
 /** Trusted worker application command only; no HTTP endpoint or automatic timer. */
 async evaluateDue(id:string,correlation:string){const instance=uuid(id).toLowerCase();return this.auth.withSystemTransaction(async(tx,store)=>{
  const members=await this.membersWithin(tx,instance);await this.auth.lockIdentitiesWithin(tx,members.map(m=>m.user_id));const w=await this.windowWithin(tx,instance);
  if((await this.membersWithin(tx,instance)).map(m=>m.id).join()!==members.map(m=>m.id).join())throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
  if(w.status!=='ROSTER_LOCKED')return {reminders:0,no_responses:0};let reminders=0,noResponses=0;
  for(const m of members){const response=await this.latestWithin(tx,m.id);if(response?.state==='READY_CONFIRMED')continue;
   if(w.now>=w.closes_at){if(response)continue;const added=await tx.query('INSERT INTO tournament.readiness_deadline_fact(roster_member_id,instance_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING roster_member_id',[m.id,instance]);
    if(added.rowCount){noResponses++;await store.appendAudit(tx,{id:randomUUID(),actorId:null,action:'READINESS_NO_RESPONSE_RECORDED',resourceType:'TOURNAMENT_ROSTER',resourceId:m.id,correlationId:correlation,metadata:{instance_id:instance}});
     await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'READINESS_NO_RESPONSE_RECORDED',eventVersion:1,aggregateType:'TOURNAMENT_READINESS_MEMBER',aggregateId:m.id,aggregateVersion:'1',correlationId:correlation,occurredAt:w.now.toISOString(),payload:{instance_id:instance,roster_member_id:m.id}});}
   }else{const offset=latestDueReminder(w.policy,w.opens_at.getTime(),w.closes_at.getTime(),w.now.getTime());if(offset!==undefined&&await this.notifications.scheduleWithin(tx,store,{instance,user:m.user_id,kind:'READINESS_REMINDER',offset,due:new Date(w.closes_at.getTime()-offset*60000),correlation}))reminders++;}
  }return {reminders,no_responses:noResponses};
 });}
}
