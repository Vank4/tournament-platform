import {BadRequestException,ForbiddenException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import type {Transaction,FoundationStore} from '../../../infrastructure/persistence/foundation-store.js';
import {AbsenceCaseScopePort,type ExceptionCaseScope} from '../../tournament/application/absence-case-scope-port.js';
import {registrationTermsHash} from '../../tournament/application/registration-terms-hash.js';
import {SandboxCommissionPort} from '../../operation/application/sandbox-commission-port.js';
import {WalkoverNoticePort} from '../../notification/application/walkover-notice-port.js';
import {ExceptionObligationReviewPort} from '../../wallet/application/exception-obligation-review-port.js';
import {walkoverAppealWindow} from '../../tournament/application/final-walkover-port.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {strictFields,uuid} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {caseActions,caseCapabilities,dismissalCapabilities,actionForKind,privateStatement,caseRevision,type CaseAction} from '../domain/exception-case.js';
type CaseRow={id:string;kind:string;instance_id:string;review_id:string|null;outcome_id:string|null;subject_id:string|null;source_hash:string;target_kind:string|null;target_id:string|null;revision:string;closed_at:Date|null};
type Unit={tx:Transaction;store:FoundationStore;actor:string;sid:string;scope:ExceptionCaseScope};
type Resolver=(tx:Transaction)=>Promise<ExceptionCaseScope>;
const receipt=(c:CaseRow)=>({case_id:c.id,kind:c.kind,revision:c.revision,closed:!!c.closed_at});
@Injectable()
export class ExceptionCaseService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(AbsenceCaseScopePort) private readonly scopes:AbsenceCaseScopePort,@Inject(SandboxCommissionPort) private readonly operations:SandboxCommissionPort,@Inject(WalkoverNoticePort) private readonly notices:WalkoverNoticePort,@Inject(ExceptionObligationReviewPort) private readonly wallet:ExceptionObligationReviewPort){}
 private statement(v:unknown){try{return privateStatement(v);}catch{throw new BadRequestException();}}
 private revision(v:unknown){try{return caseRevision(v);}catch{throw new BadRequestException();}}
 private async row(tx:Transaction,id:string,lock=false):Promise<CaseRow>{const c=(await tx.query<CaseRow>(`SELECT *,revision::text FROM moderation.exception_case WHERE id=$1${lock?' FOR UPDATE':''}`,[id])).rows[0];if(!c)throw new NotFoundException();return c;}
 private async caseScope(tx:Transaction,id:string){const c=await this.row(tx,id);const scope=c.review_id?await this.scopes.reviewWithin(tx,c.review_id):await this.scopes.outcomeWithin(tx,c.instance_id);if(c.kind==='REVOCATION')scope.source_hash=registrationTermsHash({source_hash:scope.source_hash,target_kind:c.target_kind,target_id:c.target_id});if(scope.source_hash!==c.source_hash)throw new ApplicationError('EXCEPTION_CASE_CONFLICT');return scope;}
 private async access(u:Unit,caps:string[],owner:boolean,operators:string[]){
  if(owner&&u.actor===u.scope.subject_id)return;
  for(const cap of caps)await this.auth.requireStaffWithin(u.tx,u.actor,u.sid,cap);
  if([...u.scope.participants,...u.scope.original_reviewers,...operators].includes(u.actor))throw new ForbiddenException('Independent review staff required');
 }
 private async run<T>(authorization:string|undefined,resolve:Resolver,caps:string[],owner:boolean,work:(u:Unit)=>Promise<T>,extra:string[]=[]):Promise<T>{
  for(let attempt=0;;attempt++)try{
   const found=await this.auth.withSessionActor(authorization,async(tx,actor,store,sid)=>{const scope=await resolve(tx),operators=await this.operations.identitiesWithin(tx,scope.instance_id);if(operators.length>128)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');await this.access({tx,actor,store,sid,scope},caps,owner,operators);return {scope,users:[...new Set([...scope.participants,...operators,...extra])].sort()};});
   return await this.auth.withSessionActors(authorization,found.users,async(tx,actor,store,sid)=>{
    await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('exception:'||$1::text,0))",[found.scope.instance_id]);
    const scope=await resolve(tx),operators=await this.operations.identitiesWithin(tx,scope.instance_id),users=[...new Set([...scope.participants,...operators,...extra])].sort();
    if(scope.source_hash!==found.scope.source_hash||users.join()!==found.users.join())throw new ApplicationError('EXCEPTION_CASE_CONFLICT');const u={tx,actor,store,sid,scope};await this.access(u,caps,owner,operators);await this.auth.limit('exception-case',actor);return work(u);
   });
  }catch(error){if(attempt<2&&['40P01','40001'].includes((error as {code?:string}).code??''))continue;if(['P0029','23505'].includes((error as {code?:string}).code??''))throw new ApplicationError('EXCEPTION_CASE_CONFLICT');throw error;}
 }
 private async once(u:Unit,command:string,key:string|undefined,input:unknown,work:()=>Promise<Record<string,unknown>>){return (await u.store.executeOnceWithin(u.tx,{actorId:u.actor,command,key:idempotencyKey(key),requestHash:hashToken(JSON.stringify(input))},async()=>({status:200,body:await work()}))).body;}
 private async record(u:Unit,type:string,id:string,correlation:string,version:string){
  await u.store.appendAudit(u.tx,{id:randomUUID(),actorId:u.actor,action:type,resourceType:'EXCEPTION_CASE',resourceId:id,correlationId:correlation,metadata:{instance_id:u.scope.instance_id}});
  await u.store.appendOutbox(u.tx,{eventId:randomUUID(),eventType:type,eventVersion:1,aggregateType:'EXCEPTION_CASE',aggregateId:id,aggregateVersion:version,correlationId:correlation,occurredAt:new Date().toISOString(),payload:{case_id:id}});
 }
 private async beforeDeadline(u:Unit){
  const s=u.scope;if(!s.outcome_id||!s.policy||!s.decision_at)return;
  let n;try{n=await this.notices.deliveredWithin(u.tx,s.outcome_id,s.participants,s.decision_at);}catch(error){if(error instanceof ApplicationError&&error.code==='EXCEPTION_NOTICE_REQUIRED')return;throw error;}
  const now=(await u.tx.query<{now:Date}>('SELECT clock_timestamp() now')).rows[0]!.now;
  if(walkoverAppealWindow({policy:s.policy,decision_notice_id:n.id,decision_at:s.decision_at.toISOString(),delivered_at:n.delivered_at.toISOString(),server_now:now.toISOString(),blocking_appeal_count:0}).ready)throw new ApplicationError('APPEAL_WINDOW_CLOSED');
 }
 private async create(u:Unit,kind:string,statement:string,correlation:string,target?:{kind:string;id:string}){
  const id=randomUUID();await u.tx.query('INSERT INTO moderation.exception_case(id,kind,instance_id,review_id,outcome_id,subject_id,source_hash,created_by,target_kind,target_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[id,kind,u.scope.instance_id,u.scope.review_id,u.scope.outcome_id,u.scope.subject_id,u.scope.source_hash,u.actor,target?.kind??null,target?.id??null]);
  await u.tx.query('INSERT INTO moderation.exception_case_evidence(id,case_id,sequence,author_id,statement,content_hash) VALUES($1,$2,1,$3,$4,$5)',[randomUUID(),id,u.actor,statement,hashToken(statement)]);
  await u.tx.query('SELECT moderation.block_case_clearances($1)',[id]);await this.record(u,'EXCEPTION_CASE_OPENED',id,correlation,'1');return receipt(await this.row(u.tx,id));
 }
 open(authorization:string|undefined,reviewId:string,statement:unknown,key:string|undefined,correlation:string){const review=uuid(reviewId).toLowerCase(),note=this.statement(statement);return this.run(authorization,tx=>this.scopes.reviewWithin(tx,review),['MODERATION'],true,u=>this.once(u,`OPEN_EXCEPTION_CASE:${review}`,key,{statement:note},async()=>{if(u.actor!==u.scope.subject_id)throw new ForbiddenException('Only affected member can appeal');await this.beforeDeadline(u);return this.create(u,'APPEAL',note,correlation);}));}
 evidence(authorization:string|undefined,id:string,body:unknown,key:string|undefined,correlation:string){const cid=uuid(id).toLowerCase(),b=strictFields(body,['expected_revision','statement'],['expected_revision','statement']),rev=this.revision(b.expected_revision),note=this.statement(b.statement);return this.run(authorization,tx=>this.caseScope(tx,cid),['MODERATION'],true,u=>this.once(u,`EXCEPTION_EVIDENCE:${cid}`,key,{expected_revision:rev,statement:note},async()=>{
  const c=await this.row(u.tx,cid,true);if(c.closed_at||c.revision!==rev)throw new ApplicationError('EXCEPTION_CASE_CONFLICT');
  await u.tx.query('UPDATE moderation.exception_case SET revision=revision+1 WHERE id=$1',[cid]);const n=(await u.tx.query<{n:number}>('SELECT COALESCE(max(sequence),0)+1 n FROM moderation.exception_case_evidence WHERE case_id=$1',[cid])).rows[0]!.n;
  await u.tx.query('INSERT INTO moderation.exception_case_evidence(id,case_id,sequence,author_id,statement,content_hash) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),cid,n,u.actor,note,hashToken(note)]);await u.tx.query('SELECT moderation.block_case_clearances($1)',[cid]);const current=await this.row(u.tx,cid);await this.record(u,'EXCEPTION_EVIDENCE_ADDED',cid,correlation,current.revision);return receipt(current);
 }));}
 propose(authorization:string|undefined,id:string,body:unknown,key:string|undefined,correlation:string){const cid=uuid(id).toLowerCase(),b=strictFields(body,['expected_revision','action'],['expected_revision','action']),rev=this.revision(b.expected_revision);if(typeof b.action!=='string'||!caseActions.includes(b.action as CaseAction))throw new BadRequestException();const action=b.action as CaseAction;
  return this.run(authorization,tx=>this.caseScope(tx,cid),caseCapabilities(action),false,u=>this.once(u,`EXCEPTION_PROPOSE:${cid}`,key,{expected_revision:rev,action},async()=>{
   const c=await this.row(u.tx,cid,true);if(c.closed_at||c.revision!==rev||!actionForKind(c.kind,action,c.target_kind))throw new ApplicationError('EXCEPTION_CASE_CONFLICT');
   if(action==='DISMISS_REQUEST')for(const cap of dismissalCapabilities(c.kind,c.target_kind))await this.auth.requireStaffWithin(u.tx,u.actor,u.sid,cap);
   if(action==='WAIVE_ADDITIONAL_OBLIGATION')await this.wallet.obligationWithin(u.tx,c.review_id!,c.subject_id!,c.instance_id);
   await u.tx.query('UPDATE moderation.exception_case SET revision=revision+1 WHERE id=$1',[cid]);const current=await this.row(u.tx,cid),digest=(await u.tx.query<{hash:string}>('SELECT moderation.case_evidence_digest($1,$2,$3) hash',[cid,action,current.revision])).rows[0]!.hash,pid=randomUUID();
   await u.tx.query('INSERT INTO moderation.exception_case_proposal(id,case_id,revision,action,maker_id,session_id,evidence_hash) VALUES($1,$2,$3,$4,$5,$6,$7)',[pid,cid,current.revision,action,u.actor,u.sid,digest]);await this.record(u,'EXCEPTION_RESOLUTION_PROPOSED',cid,correlation,current.revision);return {proposal_id:pid,case_id:cid,revision:current.revision,action,evidence_hash:digest};
  }));
 }
 async approve(authorization:string|undefined,id:string,key:string|undefined,correlation:string){const pid=uuid(id).toLowerCase();
  const proposal=await this.auth.withStaffActor(authorization,'MODERATION',async tx=>{const p=(await tx.query<{case_id:string;action:CaseAction;maker_id:string}>('SELECT case_id,action,maker_id FROM moderation.exception_case_proposal WHERE id=$1',[pid])).rows[0];if(!p)throw new NotFoundException();return p;});
  return this.run(authorization,tx=>this.caseScope(tx,proposal.case_id),caseCapabilities(proposal.action),false,u=>this.once(u,`EXCEPTION_APPROVE:${pid}`,key,{},async()=>{
   if(u.actor===proposal.maker_id)throw new ForbiddenException('Maker cannot approve own proposal');
   if(proposal.action==='DISMISS_REQUEST'){const c=await this.row(u.tx,proposal.case_id,true);for(const cap of dismissalCapabilities(c.kind,c.target_kind))await this.auth.requireStaffWithin(u.tx,u.actor,u.sid,cap);}
   const old=(await u.tx.query<{receipt:Record<string,unknown>}>('SELECT r.receipt FROM moderation.exception_case_resolution r JOIN moderation.exception_case_approval a ON a.id=r.approval_id WHERE a.proposal_id=$1',[pid])).rows[0];if(old)return old.receipt;
   const aid=randomUUID();await u.tx.query('INSERT INTO moderation.exception_case_approval(id,proposal_id,checker_id,session_id) VALUES($1,$2,$3,$4)',[aid,pid,u.actor,u.sid]);const result=(await u.tx.query<{receipt:Record<string,unknown>}>('SELECT moderation.finish_exception_case($1) receipt',[aid])).rows[0]!.receipt;await this.record(u,'EXCEPTION_RESOLUTION_APPROVED',proposal.case_id,correlation,String(result.revision));return result;
  }),[proposal.maker_id]);
 }
 read(authorization:string|undefined,id:string,correlation:string){const cid=uuid(id).toLowerCase();return this.run(authorization,tx=>this.caseScope(tx,cid),['MODERATION'],true,async u=>{
  const c=await this.row(u.tx,cid),evidence=(await u.tx.query('SELECT id,sequence,author_id,statement,content_hash,created_at FROM moderation.exception_case_evidence WHERE case_id=$1 ORDER BY sequence LIMIT 101',[cid])).rows;
  await u.store.appendAudit(u.tx,{id:randomUUID(),actorId:u.actor,action:'EXCEPTION_PRIVATE_CASE_READ',resourceType:'EXCEPTION_CASE',resourceId:cid,correlationId:correlation,metadata:{}});return {...receipt(c),evidence:evidence.slice(0,100),older_evidence:evidence.length>100};
 });}
 queue(authorization:string|undefined,page:number,limit:number,state:'OPEN'|'CLOSED'|'ALL'){
  return this.auth.withStaffActor(authorization,'MODERATION',async(tx,actor)=>{
   await this.auth.limit('exception-case-queue',actor);
   const where="($1='ALL' OR ($1='OPEN' AND closed_at IS NULL) OR ($1='CLOSED' AND closed_at IS NOT NULL))";
   const total=(await tx.query<{total:string}>(`SELECT count(*)::text AS total FROM moderation.exception_case WHERE ${where}`,[state])).rows[0]!.total;
   const items=(await tx.query(`SELECT id,kind,instance_id,revision::text,created_at,closed_at FROM moderation.exception_case WHERE ${where} ORDER BY created_at DESC,id DESC LIMIT $2 OFFSET $3`,[state,limit,(page-1)*limit])).rows;
   return {items,total,page,limit};
  });
 }
 history(authorization:string|undefined,id:string,after:number,limit:number,correlation:string){const cid=uuid(id).toLowerCase();return this.run(authorization,tx=>this.caseScope(tx,cid),['MODERATION'],true,async u=>{
  const rows=(await u.tx.query<{sequence:number}>('SELECT id,sequence,author_id,statement,content_hash,created_at FROM moderation.exception_case_evidence WHERE case_id=$1 AND sequence>$2 ORDER BY sequence LIMIT $3',[cid,after,limit+1])).rows;
  const items=rows.slice(0,limit),hasMore=rows.length>limit;
  await u.store.appendAudit(u.tx,{id:randomUUID(),actorId:u.actor,action:'EXCEPTION_PRIVATE_EVIDENCE_READ',resourceType:'EXCEPTION_CASE',resourceId:cid,correlationId:correlation,metadata:{after,limit}});
  return {case_id:cid,items,has_more:hasMore,next_after:hasMore?items.at(-1)!.sequence:null};
 });}
 clearance(authorization:string|undefined,id:string,key:string|undefined,correlation:string){const instance=uuid(id).toLowerCase();return this.run(authorization,tx=>this.scopes.outcomeWithin(tx,instance),['MODERATION','TOURNAMENT_OPERATIONS'],false,u=>this.once(u,`EXCEPTION_CLEARANCE_CASE:${instance}`,key,{},async()=>{
  if(!u.scope.policy||!u.scope.outcome_id||!u.scope.decision_at)throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');const n=await this.notices.deliveredWithin(u.tx,u.scope.outcome_id,u.scope.participants,u.scope.decision_at),now=(await u.tx.query<{now:Date}>('SELECT clock_timestamp() now')).rows[0]!.now;
  if(!walkoverAppealWindow({policy:u.scope.policy,decision_notice_id:n.id,decision_at:u.scope.decision_at.toISOString(),delivered_at:n.delivered_at.toISOString(),server_now:now.toISOString(),blocking_appeal_count:0}).ready)throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');return this.create(u,'CLEARANCE','Independent review of delivered decision and completed appeal window.',correlation);
 }));}
 reopen(authorization:string|undefined,reviewId:string,statement:unknown,key:string|undefined,correlation:string){const review=uuid(reviewId).toLowerCase(),note=this.statement(statement);return this.run(authorization,tx=>this.scopes.reviewWithin(tx,review),['MODERATION','FINANCE'],false,u=>this.once(u,`EXCEPTION_REOPEN_CASE:${review}`,key,{statement:note},async()=>{if(!await this.wallet.executedWithin(u.tx,u.scope.instance_id))throw new ApplicationError('EXCEPTION_REOPEN_REQUIRED');return this.create(u,'REOPEN',note,correlation);}));}
 revoke(authorization:string|undefined,kind:'CLEARANCE'|'WAIVER',id:string,statement:unknown,key:string|undefined,correlation:string){
  if(!['CLEARANCE','WAIVER'].includes(kind))throw new BadRequestException();const target=uuid(id).toLowerCase(),note=this.statement(statement);
  const resolve:Resolver=async tx=>{let scope:ExceptionCaseScope;
   if(kind==='CLEARANCE'){const row=(await tx.query<{outcome_id:string}>('SELECT outcome_id FROM moderation.walkover_clearance WHERE id=$1',[target])).rows[0];if(!row)throw new NotFoundException();scope=await this.scopes.outcomeIdWithin(tx,row.outcome_id);}
   else{const row=(await tx.query<{obligation_id:string}>('SELECT obligation_id FROM moderation.obligation_waiver_evidence WHERE id=$1',[target])).rows[0];if(!row)throw new NotFoundException();scope=await this.scopes.reviewWithin(tx,await this.wallet.referenceWithin(tx,row.obligation_id));}
   return {...scope,source_hash:registrationTermsHash({source_hash:scope.source_hash,target_kind:kind,target_id:target})};
  };
  return this.run(authorization,resolve,caseCapabilities(kind==='CLEARANCE'?'REVOKE_CLEARANCE':'REVOKE_WAIVER'),false,u=>this.once(u,`EXCEPTION_REVOKE_CASE:${kind}:${target}`,key,{statement:note},()=>this.create(u,'REVOCATION',note,correlation,{kind,id:target})));
 }
}
