import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {FinalResultSourcePort,type FinalResultSource} from '../application/final-result-source-port.js';
import {CanonicalResultStatisticsPort} from '../../engagement/application/canonical-result-statistics-port.js';
import {strictFields,uuid} from '../../../shared/security/staff-mutation.js';
import {privateStatement} from '../../moderation/domain/exception-case.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
@Injectable()
export class ResultCorrectionService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(FinalResultSourcePort) private readonly source:FinalResultSourcePort,@Inject(CanonicalResultStatisticsPort) private readonly stats:CanonicalResultStatisticsPort){}
 async command(authorization:string|undefined,action:'PROPOSE'|'APPROVE',id:string,body:unknown,keyHeader:string|undefined,correlation:string){
  const target=uuid(id).toLowerCase(),key=idempotencyKey(keyHeader),b=action==='PROPOSE'?strictFields(body,['expected_source_hash','score_a','score_b','statement'],['expected_source_hash','score_a','score_b','statement']):strictFields(body,[],[]);
  if(action==='PROPOSE'&&(typeof b.expected_source_hash!=='string'||! /^[a-f0-9]{64}$/.test(b.expected_source_hash)||![b.score_a,b.score_b].every(s=>Number.isInteger(s)&&Number(s)>=0&&Number(s)<=10000)||b.score_a===b.score_b))throw new BadRequestException();
  let note:string|undefined;if(action==='PROPOSE')try{note=privateStatement(b.statement);}catch{throw new BadRequestException();}
  for(let attempt=0;;attempt++)try{
   const found=await this.auth.withStaffActor(authorization,'MODERATION',async(tx,actor,_store,sid)=>{
    await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');await this.auth.limit('result-correction',actor);
    const match=action==='PROPOSE'?target:(await tx.query<{match_id:string}>('SELECT match_id FROM tournament.result_correction_proposal WHERE id=$1',[target])).rows[0]?.match_id;
    if(!match)throw new NotFoundException();return {match,...await this.source.discoverWithin(tx,match)};
   });
   return await this.auth.withSessionActors(authorization,found.users,async(tx,actor,store,sid)=>{
    for(const cap of ['MODERATION','TOURNAMENT_OPERATIONS'])await this.auth.requireStaffWithin(tx,actor,sid,cap);
    if(found.users.includes(actor))throw new ForbiddenException();
    const source=await this.source.readWithin(tx,found.match),current=await this.source.discoverWithin(tx,found.match);if(current.users.join()!==found.users.join())throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
    const original=(await tx.query<{source_hash:string}>("SELECT encode(public.digest($1::jsonb::text,'sha256'),'hex') source_hash",[source])).rows[0]!.source_hash;
    return (await store.executeOnceWithin(tx,{actorId:actor,command:`RESULT_CORRECTION_${action}:${target}`,key,requestHash:hashToken(JSON.stringify(action==='PROPOSE'?{...b,statement:note}:{}))},async()=>{
     let result:Record<string,unknown>;
     if(action==='PROPOSE'){
      if(b.expected_source_hash!==original)throw new ConflictException('Effective source changed');
      const proposal=randomUUID();await tx.query('INSERT INTO tournament.result_correction_proposal(id,match_id,expected_source_hash,score_a,score_b,statement,evidence_hash,maker_id,session_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[proposal,found.match,original,b.score_a,b.score_b,note,hashToken(note!),actor,sid]);result={proposal_id:proposal,match_id:found.match,source_hash:original,status:'PENDING_REVIEW'};
     }else{
      const p=(await tx.query<{maker_id:string;expected_source_hash:string}>('SELECT maker_id,expected_source_hash FROM tournament.result_correction_proposal WHERE id=$1',[target])).rows[0]!;
      if(p.maker_id===actor)throw new ForbiddenException('Independent checker required');
      const existing=(await tx.query<{id:string;revision:string;source_hash:string}>('SELECT id,revision::text,source_hash FROM tournament.result_correction WHERE id=$1',[target])).rows[0];
      if(existing)return {status:200,body:{correction_id:existing.id,match_id:found.match,revision:existing.revision,source_hash:existing.source_hash,status:'APPLIED'}};
      if(p.expected_source_hash!==original)throw new ConflictException('Effective source changed');
      const c=(await tx.query<{id:string;revision:string;source:FinalResultSource;source_hash:string}>("INSERT INTO tournament.result_correction(id,match_id,revision,checker_id,session_id,source,source_hash,prior_source_hash) VALUES($1,$2,1,$3,$4,'{}',repeat('0',64),$5) RETURNING id,revision::text,source,source_hash",[target,found.match,actor,sid,original])).rows[0]!;
      await this.stats.correctionWithin(tx,c.source,c.source_hash,original);result={correction_id:c.id,match_id:found.match,revision:c.revision,source_hash:c.source_hash,status:'APPLIED'};
      await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'HEAD_RESULT_CORRECTED',eventVersion:1,aggregateType:'MATCH_RESULT_CORRECTION',aggregateId:found.match,aggregateVersion:c.revision,correlationId:correlation,occurredAt:new Date().toISOString(),payload:{match_id:found.match,correction_id:c.id,revision:c.revision}});
     }
     await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:`RESULT_CORRECTION_${action}`,resourceType:'MATCH_RESULT',resourceId:found.match,correlationId:correlation,metadata:{source_hash:original}});return {status:200,body:result};
    })).body;
   });
  }catch(error){const code=(error as {code?:string}).code;if(attempt<2&&['40P01','40001'].includes(code??''))continue;if(code==='P0038')throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');throw error;}
 }
}
