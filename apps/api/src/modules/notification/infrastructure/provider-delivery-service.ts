import {BadRequestException,Inject,Injectable} from '@nestjs/common';
import {randomUUID,createHash} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {NOTIFICATION_PROVIDER,type NotificationProviderPort} from '../application/notification-provider-port.js';
import {DurableCommandQueue,type CommandJob} from '../../../infrastructure/persistence/durable-command-queue.js';
import {AbsenceCaseScopePort} from '../../tournament/application/absence-case-scope-port.js';
import {SandboxCommissionPort} from '../../operation/application/sandbox-commission-port.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {uuid,text} from '../../../shared/security/staff-mutation.js';
@Injectable()
export class ProviderDeliveryService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(NOTIFICATION_PROVIDER) private readonly provider:NotificationProviderPort,@Inject(DurableCommandQueue) private readonly jobs:DurableCommandQueue,@Inject(AbsenceCaseScopePort) private readonly scopes:AbsenceCaseScopePort,@Inject(SandboxCommissionPort) private readonly operations:SandboxCommissionPort){}
 async receive(provider:string,raw:Buffer|undefined,headers:Readonly<Record<string,string|string[]|undefined>>,context={method:'POST',request_target:''}){
  if(!/^[a-z][a-z0-9_-]{0,63}$/.test(provider))throw new BadRequestException();if(!this.provider.supports(provider))throw new ApplicationError('NOTIFICATION_PROVIDER_NOT_CONFIGURED');
  if(!raw||raw.length===0||raw.length>65536)throw new BadRequestException();
  let event;try{event=await this.provider.verify(provider,raw,headers,context);}catch(error){if(error instanceof ApplicationError&&error.code==='NOTIFICATION_PROVIDER_NOT_CONFIGURED')throw error;throw new ApplicationError('NOTIFICATION_CALLBACK_INVALID');}
  const key=text(event.key_id,256),eventId=text(event.event_id,256),ref=text(event.message_ref,256);if(!['ACCEPTED','DELIVERED','FAILED'].includes(event.status))throw new ApplicationError('NOTIFICATION_CALLBACK_INVALID');const hash=createHash('sha256').update(raw).digest('hex');
  return this.auth.withSystemTransaction(async(tx,store)=>{
   const binding=await tx.query('SELECT 1 FROM notification.provider_binding b WHERE b.provider=$1 AND b.key_id=$2 AND b.enabled AND NOT EXISTS(SELECT 1 FROM notification.provider_key_revocation r WHERE r.provider=b.provider AND r.key_id=b.key_id)',[provider,key]);if(!binding.rowCount)throw new ApplicationError('NOTIFICATION_PROVIDER_NOT_CONFIGURED');
   const added=(await tx.query<{id:string}>('INSERT INTO notification.callback_inbox(id,provider,event_id,key_id,message_ref,status,body_hash) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(provider,event_id) DO NOTHING RETURNING id',[randomUUID(),provider,eventId,key,ref,event.status,hash])).rows[0];
   const row=(await tx.query<{id:string;body_hash:string;message_ref:string;status:string;key_id:string}>('SELECT id,body_hash,message_ref,status,key_id FROM notification.callback_inbox WHERE provider=$1 AND event_id=$2 FOR UPDATE',[provider,eventId])).rows[0]!;
   if(row.body_hash!==hash||row.message_ref!==ref||row.status!==event.status||row.key_id!==key)throw new ApplicationError('NOTIFICATION_CALLBACK_CONFLICT');await this.jobs.enqueueWithin(tx,'PROCESS_NOTIFICATION_RECEIPT',row.id);
   if(added)await store.appendAudit(tx,{id:randomUUID(),actorId:null,action:'VERIFIED_CALLBACK_RECEIVED',resourceType:'NOTIFICATION_RECEIPT',resourceId:row.id,correlationId:row.id,metadata:{}});return {receipt_id:row.id,status:'RECEIVED' as const};
  });
 }
 async requestDecision(authorization:string|undefined,id:string,key:string|undefined,correlation:string){
  const instance=uuid(id).toLowerCase(),k=idempotencyKey(key),users=await this.auth.withStaffActor(authorization,'TOURNAMENT_OPERATIONS',async tx=>(await this.scopes.outcomeWithin(tx,instance)).participants);
  return this.auth.withSessionActors(authorization,users,async(tx,actor,store,sid)=>{
   await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');const scope=await this.scopes.outcomeWithin(tx,instance);if(scope.participants.join()!==users.join()||users.includes(actor)||(await this.operations.identitiesWithin(tx,instance)).includes(actor))throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');
   return (await store.executeOnceWithin(tx,{actorId:actor,command:`REQUEST_DECISION_NOTICE:${instance}`,key:k,requestHash:hashToken('{}')},async()=>{
    for(const user of users){await tx.query('INSERT INTO notification.decision_notice_request(id,outcome_id,user_id) VALUES($1,$2,$3) ON CONFLICT(outcome_id,user_id) DO NOTHING',[randomUUID(),scope.outcome_id,user]);const request=(await tx.query<{id:string}>('SELECT id FROM notification.decision_notice_request WHERE outcome_id=$1 AND user_id=$2',[scope.outcome_id,user])).rows[0]!;await this.jobs.enqueueWithin(tx,'SEND_NOTIFICATION',request.id,'WALKOVER_DECISION');}
    await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'DECISION_NOTICE_REQUESTED',resourceType:'TOURNAMENT_INSTANCE',resourceId:instance,correlationId:correlation,metadata:{}});return {status:200,body:{instance_id:instance,requested:users.length,delivered:false}};
   })).body;
  });
 }
 async send(job:CommandJob){
  const found=await this.auth.withSystemTransaction(async tx=>{
   const row=job.detail==='CRITICAL_CHECKIN'?(await tx.query<{user_id:string}>('SELECT user_id FROM notification.critical_intent WHERE id=$1 AND channel=\'PUSH\'',[job.scope_id])).rows[0]:(await tx.query<{user_id:string}>('SELECT user_id FROM notification.decision_notice_request WHERE id=$1',[job.scope_id])).rows[0];if(!row)throw new ApplicationError('NOTIFICATION_CALLBACK_INVALID');
   const bindings=(await tx.query<{provider:string;key_id:string}>('SELECT b.provider,b.key_id FROM notification.provider_binding b WHERE b.enabled AND NOT EXISTS(SELECT 1 FROM notification.provider_key_revocation r WHERE r.provider=b.provider AND r.key_id=b.key_id) ORDER BY b.provider,b.key_id LIMIT 16')).rows;const b=bindings.find(v=>this.provider.supports(v.provider));if(!b)throw new ApplicationError('NOTIFICATION_PROVIDER_NOT_CONFIGURED');return {...b,user_id:row.user_id};
  });
  if(!['CRITICAL_CHECKIN','WALKOVER_DECISION'].includes(job.detail))throw new ApplicationError('NOTIFICATION_CALLBACK_INVALID');
  const result=await this.provider.send(found.provider,found.key_id,{kind:job.detail as 'CRITICAL_CHECKIN'|'WALKOVER_DECISION',id:job.scope_id,user_id:found.user_id},job.id);const ref=text(result.message_ref,256);
  await this.auth.withSystemTransaction(async tx=>{await tx.query('INSERT INTO notification.provider_send_attempt(id,provider,key_id,message_ref,intent_kind,intent_id) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(provider,message_ref) DO NOTHING',[randomUUID(),found.provider,found.key_id,ref,job.detail,job.scope_id]);const row=(await tx.query<{intent_kind:string;intent_id:string}>('SELECT intent_kind,intent_id FROM notification.provider_send_attempt WHERE provider=$1 AND message_ref=$2',[found.provider,ref])).rows[0];if(!row||row.intent_kind!==job.detail||row.intent_id!==job.scope_id)throw new ApplicationError('NOTIFICATION_CALLBACK_CONFLICT');});
 }
 async process(job:CommandJob){try{await this.auth.withSystemTransaction(tx=>tx.query('SELECT notification.process_callback($1)',[job.scope_id]));}catch(error){if((error as {code?:string}).code==='P0030')throw new ApplicationError('NOTIFICATION_PROVIDER_NOT_CONFIGURED');throw error;}}
 runOne(){return this.jobs.runOne({SEND_NOTIFICATION:j=>this.send(j),PROCESS_NOTIFICATION_RECEIPT:j=>this.process(j)});}
}
