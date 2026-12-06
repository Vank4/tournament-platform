import {Inject,Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import type {Transaction} from './foundation-store.js';
import {LocalAuthService} from '../../modules/identity/infrastructure/local-auth-service.js';
import {ApplicationError} from '../../shared/errors/application-error.js';
import {uuid} from '../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../shared/validation/idempotency-key.js';
export const commandNames=['SEND_NOTIFICATION','PROCESS_NOTIFICATION_RECEIPT','FINAL_RESULT_EFFECTS','FINAL_LOCK_DEADLINE','READINESS_DEADLINE','ABSENCE_DEADLINE'] as const;
export type CommandName=typeof commandNames[number];
export type CommandJob={id:string;command:CommandName;scope_id:string;detail:string;lease_id:string;attempts:number};
export type CommandHandler=(job:CommandJob)=>Promise<void>;
@Injectable()
export class DurableCommandQueue {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService){}
 async enqueueWithin(tx:Transaction,command:CommandName,scope:string,detail=''){
  if(!commandNames.includes(command)||!['','CRITICAL_CHECKIN','WALKOVER_DECISION','CLOSE'].includes(detail)&&!/^REMINDER:[1-9][0-9]{0,4}$/.test(detail))throw new Error('Command is not allowlisted');
  await tx.query('INSERT INTO infra.command_job(id,command,scope_id,detail) VALUES($1,$2,$3,$4) ON CONFLICT(command,scope_id,detail) DO NOTHING',[randomUUID(),command,scope,detail]);
 }
 async claim(commands:readonly CommandName[]):Promise<CommandJob|undefined>{
  if(!commands.length)return;
  if(commands.some(c=>!commandNames.includes(c)))throw new Error('Command is not allowlisted');
  return this.auth.withSystemTransaction(async tx=>{
  await tx.query("UPDATE infra.command_job SET state='DEAD',lease_id=NULL,lease_until=NULL,last_error_code='LEASE_EXHAUSTED' WHERE command=ANY($1::text[]) AND state='LEASED' AND lease_until<=clock_timestamp() AND attempts>=8",[commands]);
  const row=(await tx.query<{id:string}>(`SELECT id FROM infra.command_job WHERE command=ANY($1::text[]) AND attempts<8 AND ((state='PENDING' AND due_at<=clock_timestamp()) OR (state='LEASED' AND lease_until<=clock_timestamp())) ORDER BY due_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`,[commands])).rows[0];if(!row)return;
  return (await tx.query<CommandJob>("UPDATE infra.command_job SET state='LEASED',attempts=attempts+1,lease_id=$2,lease_until=clock_timestamp()+interval '30 seconds' WHERE id=$1 RETURNING id,command,scope_id,detail,lease_id,attempts",[row.id,randomUUID()])).rows[0];
 });}
 async finish(job:CommandJob,error?:unknown){return this.auth.withSystemTransaction(async tx=>{
  const code=error?(error as {code?:string}).code??'HANDLER_FAILED':null,stable=code&&/^[A-Z0-9_]{1,64}$/.test(code)?code:code?'HANDLER_FAILED':null;
  const blocked=['NOTIFICATION_PROVIDER_NOT_CONFIGURED','SOURCE_HANDLER_NOT_CONFIGURED'].includes(stable??'');
  const state=!error?'DONE':blocked?'BLOCKED':job.attempts>=8?'DEAD':'PENDING';
  const result=await tx.query("UPDATE infra.command_job SET state=$3,lease_id=NULL,lease_until=NULL,last_error_code=$4,due_at=clock_timestamp()+make_interval(secs=>$5::double precision) WHERE id=$1 AND state='LEASED' AND lease_id=$2 AND lease_until>clock_timestamp() RETURNING id",[job.id,job.lease_id,state,stable,Math.min(300,2**Math.min(job.attempts-1,8))]);
  if(result.rowCount!==1)throw new ApplicationError('COMMAND_LEASE_LOST');return {job_id:job.id,state};
 });}
 async runOne(handlers:Partial<Record<CommandName,CommandHandler>>){const names=(Object.keys(handlers) as CommandName[]).filter(k=>typeof handlers[k]==='function'),job=await this.claim(names);if(!job)return {state:'IDLE'};try{await handlers[job.command]!(job);return this.finish(job);}catch(error){return this.finish(job,error);}}
 resume(authorization:string|undefined,id:string,key:string|undefined,correlation:string){const job=uuid(id).toLowerCase(),k=idempotencyKey(key);return this.auth.withStaffActor(authorization,'TOURNAMENT_OPERATIONS',async(tx,actor,store)=>
  (await store.executeOnceWithin(tx,{actorId:actor,command:`RESUME_COMMAND_JOB:${job}`,key:k,requestHash:'44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a'},async()=>{
   if((await tx.query("UPDATE infra.command_job SET state='PENDING',due_at=clock_timestamp(),last_error_code=NULL WHERE id=$1 AND state='BLOCKED' AND attempts<8 RETURNING id",[job])).rowCount!==1)throw new ApplicationError('COMMAND_NOT_RESUMABLE');
   await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'COMMAND_JOB_RESUMED',resourceType:'COMMAND_JOB',resourceId:job,correlationId:correlation,metadata:{}});return {status:200,body:{job_id:job,state:'PENDING'}};
  })).body);
 }
}
