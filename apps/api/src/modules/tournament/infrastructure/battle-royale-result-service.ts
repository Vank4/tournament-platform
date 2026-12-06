import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException,UnprocessableEntityException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {OperatorLobbyPort} from '../../operation/application/operator-lobby-port.js';
import {OperatorSanctionPort} from '../../moderation/application/operator-sanction-port.js';
import {DurableCommandQueue} from '../../../infrastructure/persistence/durable-command-queue.js';
import type {Transaction,FoundationStore} from '../../../infrastructure/persistence/foundation-store.js';
import {QueueTermsReader} from './queue-terms-reader.js';
import {battleRoyalePolicy,scoreBattleRoyale} from '../domain/battle-royale-policy.js';
import {registrationTermsHash} from '../application/registration-terms-hash.js';
import {privateStatement} from '../../moderation/domain/exception-case.js';
import {strictFields,uuid} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
type Revision={id:string;match_id:string;revision:string;terms_id:string;author_id:string;policy:unknown;placements:unknown;computed:unknown;source_hash:string};
const revision=(v:unknown)=>{if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,17})$/.test(v))throw new BadRequestException('Invalid expected_revision');return v;};
const statement=(v:unknown)=>{try{return privateStatement(v);}catch{throw new BadRequestException('Invalid evidence statement');}};
@Injectable()
export class BattleRoyaleResultService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(OperatorLobbyPort) private readonly operators:OperatorLobbyPort,
 @Inject(OperatorSanctionPort) private readonly sanctions:OperatorSanctionPort,@Inject(QueueTermsReader) private readonly terms:QueueTermsReader,
 @Inject(DurableCommandQueue) private readonly jobs:DurableCommandQueue){}
 private async scope(tx:Transaction,match:string){
  const discovered=(await tx.query<{instance_id:string}>(`SELECT tournament_instance_id AS instance_id FROM tournament.match WHERE id=$1`,[match])).rows[0];if(!discovered)throw new NotFoundException();
  await tx.query('SELECT id FROM tournament.tournament_instance WHERE id=$1 FOR UPDATE',[discovered.instance_id]);
  const row=(await tx.query<{instance_id:string;queue_id:string;status:string;format:string;next_match_id:string|null}>(`SELECT i.id AS instance_id,q.id AS queue_id,i.status,t.format,m.next_match_id FROM tournament.match m JOIN tournament.tournament_instance i ON i.id=m.tournament_instance_id JOIN tournament.queue q ON q.instance_id=i.id JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id JOIN tournament.tournament_template t ON t.id=s.template_id WHERE m.id=$1`,[match])).rows[0];
  if(!row||row.format!=='BATTLE_ROYALE'||row.next_match_id)throw new BadRequestException('BR fixed session required');
  const terms=await this.terms.currentWithin(tx,row.queue_id);if(!terms.document.battle_royale||!await tx.query('SELECT 1 FROM tournament.registration_terms WHERE id=$1 AND policy_candidate_id IS NOT NULL',[terms.id]).then(r=>r.rowCount))throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
  const policy=battleRoyalePolicy(terms.document.battle_royale),entries=(await tx.query<{id:string}>(`SELECT e.id FROM tournament.match_participant p JOIN tournament.competition_entry e ON e.id=p.entry_id WHERE p.match_id=$1 AND e.tournament_instance_id=$2 ORDER BY e.id LIMIT 129`,[match,row.instance_id])).rows.map(r=>r.id);
  const total=(await tx.query<{n:number}>('SELECT count(*)::int AS n FROM tournament.competition_entry WHERE tournament_instance_id=$1',[row.instance_id])).rows[0]!.n;
  if(entries.length!==policy.entry_count||new Set(entries).size!==entries.length||total!==entries.length)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
  return {...row,terms,policy,entries};
 }
 private async editor(tx:Transaction,actor:string,sid:string,instance:string,review=false){
  await this.auth.requireVerifiedActiveActor(tx,actor);
  if(review){await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');await this.auth.requireStaffWithin(tx,actor,sid,'MODERATION');}
  else if(!await this.operators.allowedLockedWithin(tx,actor,instance))await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');
  if(await this.sanctions.blockedWithin(tx,actor)||!!(await tx.query(`SELECT 1 FROM tournament.competition_entry e JOIN tournament.tournament_roster_member r ON r.competition_entry_id=e.id WHERE e.tournament_instance_id=$1 AND r.user_id=$2`,[instance,actor])).rowCount)throw new ForbiddenException();
  if(review&&await this.operators.hasAssignmentWithin(tx,actor,instance))throw new ForbiddenException('Independent reviewer required');
 }
 private async latest(tx:Transaction,match:string){return (await tx.query<Revision>('SELECT r.*,r.revision::text FROM tournament.br_revision r WHERE match_id=$1 ORDER BY r.revision DESC LIMIT 1',[match])).rows[0];}
 private async effect(tx:Transaction,store:FoundationStore,actor:string,match:string,rev:string,stage:string,correlation:string){
  await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:`BR_RESULT_${stage}`,resourceType:'BATTLE_ROYALE_RESULT',resourceId:match,correlationId:correlation,metadata:{revision:rev}});
  await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'BATTLE_ROYALE_RESULT_CHANGED',eventVersion:1,aggregateType:'BATTLE_ROYALE_RESULT',aggregateId:match,aggregateVersion:rev,correlationId:correlation,occurredAt:new Date().toISOString(),payload:{match_id:match,revision:rev,stage}});
 }
 save(auth:string|undefined,id:string,value:unknown,key:string|undefined,correlation:string){return this.mutate(auth,id,'DRAFT',value,key,correlation);}
 submit(auth:string|undefined,id:string,value:unknown,key:string|undefined,correlation:string){return this.mutate(auth,id,'PROVISIONAL',value,key,correlation);}
 review(auth:string|undefined,id:string,value:unknown,key:string|undefined,correlation:string){return this.mutate(auth,id,'REVIEWED',value,key,correlation);}
 finalize(auth:string|undefined,id:string,value:unknown,key:string|undefined,correlation:string){return this.mutate(auth,id,'FINAL',value,key,correlation);}
 private async mutate(auth:string|undefined,id:string,stage:'DRAFT'|'PROVISIONAL'|'REVIEWED'|'FINAL',value:unknown,key:string|undefined,correlation:string){
  const match=uuid(id).toLowerCase(),allowed=stage==='DRAFT'?['expected_revision','placements','evidence_statement']:stage==='REVIEWED'?['expected_revision','evidence_statement']:stage==='FINAL'?[]:['expected_revision'];
  const body=strictFields(value,allowed,allowed),expected=stage==='FINAL'?undefined:revision(body.expected_revision),note=stage==='DRAFT'||stage==='REVIEWED'?statement(body.evidence_statement):undefined,k=idempotencyKey(key);
  try{return await this.auth.withSessionActor(auth,async(tx,actor,store,sid)=>{
   const scope=await this.scope(tx,match);await this.editor(tx,actor,sid,scope.instance_id,stage==='REVIEWED');if(stage==='FINAL')await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');
   return (await store.executeOnceWithin(tx,{actorId:actor,command:`BR_${stage}:${match}`,key:k,requestHash:hashToken(JSON.stringify(body))},async()=>{
    const oldFinal=(await tx.query<{revision_id:string}>('SELECT revision_id FROM tournament.br_final WHERE match_id=$1',[match])).rows[0],latest=await this.latest(tx,match);
    if(oldFinal){if(stage==='FINAL')return {status:200,body:{match_id:match,revision:latest!.revision,state:'FINAL'}};throw new ConflictException('FINAL BR result is immutable');}
    if(!['ROSTER_LOCKED','IN_PROGRESS'].includes(scope.status))throw new ConflictException('BR session is not active');
    if(stage!=='FINAL'&&(latest?.revision??'0')!==expected)throw new ConflictException('Stale BR revision');
    let response:Record<string,unknown>;
    if(stage==='DRAFT'){
     let computed;try{computed=scoreBattleRoyale(scope.policy,scope.entries,body.placements);}catch{throw new BadRequestException('Invalid complete BR placement/score input');}
     const placements=computed.map(({entry_id,placement,kills,penalties})=>({entry_id,placement,kills,penalties})),next=(BigInt(latest?.revision??'0')+1n).toString(),frame={match_id:match,terms_id:scope.terms.id,terms_hash:scope.terms.terms_hash,revision:next,policy:scope.policy,placements,computed};
     await tx.query('INSERT INTO tournament.br_revision(id,match_id,revision,terms_id,author_id,session_id,policy,placements,computed,source_hash,evidence_statement) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[randomUUID(),match,next,scope.terms.id,actor,sid,scope.policy,JSON.stringify(placements),JSON.stringify(computed),registrationTermsHash(frame),note]);response={match_id:match,revision:next,state:'DRAFT',computed};
    }else{
     if(!latest)throw new ConflictException('BR draft required');
     const computed=scoreBattleRoyale(scope.policy,scope.entries,latest.placements),frame={match_id:match,terms_id:scope.terms.id,terms_hash:scope.terms.terms_hash,revision:latest.revision,policy:scope.policy,placements:latest.placements,computed};
     if(latest.terms_id!==scope.terms.id||registrationTermsHash(frame)!==latest.source_hash||registrationTermsHash(computed)!==registrationTermsHash(latest.computed))throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
     if(stage==='PROVISIONAL'){
      if(latest.author_id!==actor)throw new ForbiddenException('Draft author must submit');await tx.query('INSERT INTO tournament.br_submission(revision_id,author_id,session_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[latest.id,actor,sid]);response={match_id:match,revision:latest.revision,state:'PROVISIONAL'};
     }else if(stage==='REVIEWED'){
      if(latest.author_id===actor)throw new ForbiddenException('Maker cannot review own result');if(!(await tx.query('SELECT 1 FROM tournament.br_submission WHERE revision_id=$1',[latest.id])).rowCount)throw new ConflictException('Submit before review');
      await tx.query("INSERT INTO tournament.br_review(revision_id,reviewer_id,session_id,evidence_statement,dispute_closes_at) VALUES($1,$2,$3,$4,clock_timestamp()) ON CONFLICT DO NOTHING",[latest.id,actor,sid,note]);const r=(await tx.query<{dispute_closes_at:Date}>('SELECT dispute_closes_at FROM tournament.br_review WHERE revision_id=$1',[latest.id])).rows[0]!;response={match_id:match,revision:latest.revision,state:'PROVISIONAL',dispute_closes_at:r.dispute_closes_at.toISOString()};
     }else{
      const r=(await tx.query<{dispute_closes_at:Date;ready:boolean}>(`SELECT dispute_closes_at,dispute_closes_at<=clock_timestamp() AS ready FROM tournament.br_review WHERE revision_id=$1`,[latest.id])).rows[0];
      if(!r?.ready||(await tx.query("SELECT 1 FROM tournament.match_dispute WHERE match_id=$1 AND status IN('OPEN','UNDER_REVIEW')",[match])).rowCount)throw new UnprocessableEntityException('BR dispute/review window is not final');
      for(const row of computed)await tx.query('UPDATE tournament.match_participant SET placement=$3 WHERE match_id=$1 AND entry_id=$2',[match,row.entry_id,row.rank]);
      await tx.query("UPDATE tournament.match SET state='FINAL',winner_entry_id=$2,dispute_closes_at=$3,completed_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=$1",[match,computed[0]!.entry_id,r.dispute_closes_at]);
      await tx.query('INSERT INTO tournament.br_final(match_id,revision_id,finalized_by,session_id) VALUES($1,$2,$3,$4)',[match,latest.id,actor,sid]);await this.jobs.enqueueWithin(tx,'FINAL_RESULT_EFFECTS',match);response={match_id:match,revision:latest.revision,state:'FINAL'};
     }
    }
    await this.effect(tx,store,actor,match,String(response.revision),stage,correlation);return {status:200,body:response};
   })).body;
  });}catch(error){if(['P0032','23505'].includes((error as {code?:string}).code??''))throw new ConflictException('BR source/revision/finality conflict');throw error;}
 }
}
