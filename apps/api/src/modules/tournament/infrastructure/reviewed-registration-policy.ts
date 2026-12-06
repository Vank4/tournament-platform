import {BadRequestException,ForbiddenException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import type {FoundationStore,Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {RegistrationGameScopePort} from '../../game/application/registration-game-scope-port.js';
import {RegistrationTeamPort} from '../../team/application/registration-team-port.js';
import {PlayerScheduleCommitmentPort} from '../../operation/application/player-schedule-commitment-port.js';
import {ParticipationHoldPort} from '../../wallet/application/participation-hold-port.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {strictFields,text,uuid} from '../../../shared/security/staff-mutation.js';
import {RegistrationContractError,disclosedNoShowAmounts} from '../domain/registration-contract.js';
import {queueTermsDocument,type QueueTermsDocument} from '../domain/queue-terms-document.js';
import {registrationTermsHash} from '../application/registration-terms-hash.js';
import {RegistrationConfigurationPort} from './registration-configuration.js';
import {QueueTermsReader} from './queue-terms-reader.js';

type Candidate={id:string;queue_id:string;config_revision:number;source_document:Omit<QueueTermsDocument,'snapshot_id'|'published_at'>;source_hash:string;configuration_hash:string;author_id:string;legal_document_id:string;created_at:Date;reviewer_id:string|null};
const sourceOf=(d:QueueTermsDocument)=>{const {snapshot_id,published_at,...source}=d;return source;};
const receipt=(c:Candidate)=>({id:c.id,queue_id:c.queue_id,config_revision:c.config_revision,source_hash:c.source_hash});
function digest(value:unknown):string{if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value))throw new BadRequestException();return value;}

@Injectable()
export class ReviewedRegistrationPolicy {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,
    @Inject(RegistrationConfigurationPort) private readonly config:RegistrationConfigurationPort,
    @Inject(RegistrationGameScopePort) private readonly game:RegistrationGameScopePort,
    @Inject(RegistrationTeamPort) private readonly teams:RegistrationTeamPort,
    @Inject(PlayerScheduleCommitmentPort) private readonly schedule:PlayerScheduleCommitmentPort,
    @Inject(ParticipationHoldPort) private readonly wallet:ParticipationHoldPort,
    @Inject(QueueTermsReader) private readonly reader:QueueTermsReader){}
  private staff<T>(authorization:string|undefined,work:(tx:Transaction,actor:string,store:FoundationStore)=>Promise<T>){
    return this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,store,sid)=>{
      await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');
      await this.auth.limit('registration-policy-actor',actor);return work(tx,actor,store);
    });
  }
  private async candidateWithin(tx:Transaction,id:string):Promise<Candidate>{
    const c=(await tx.query<Candidate>(`SELECT c.*,a.reviewer_id FROM tournament.registration_policy_candidate c
      LEFT JOIN tournament.registration_policy_approval a ON a.candidate_id=c.id WHERE c.id=$1`,[id])).rows[0];
    if(!c)throw new NotFoundException();return c;
  }
  private async currentSourceWithin(tx:Transaction,c:Candidate){
    const source=c.source_document;
    const document=queueTermsDocument({...source,snapshot_id:randomUUID(),published_at:c.created_at.toISOString()});
    if(registrationTermsHash(source)!==c.source_hash||document.queue_id!==c.queue_id||document.config_revision!==c.config_revision||document.legal_document_id!==c.legal_document_id)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
    const legal=(await tx.query<{content:string;content_hash:string}>('SELECT content,content_hash FROM tournament.registration_legal_document WHERE id=$1',[c.legal_document_id])).rows[0];
    if(!legal||legal.content!==document.legal_content||legal.content_hash!==document.legal_content_hash||hashToken(legal.content)!==legal.content_hash)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
    const configuration=await this.config.currentWithin(tx,c.queue_id);
    await this.game.assertRosterWithin(tx,configuration.game_mode_id,configuration.roster_size,configuration.participant_type);
    const game=await this.game.currentWithin(tx,configuration.game_mode_id,document.game.game_mode_rule_version,document.game.server);
    if(registrationTermsHash({configuration,game:{...document.game,...game}})!==c.configuration_hash)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
    return document;
  }
  private async provenanceWithin(tx:Transaction,queue:string){
    const terms=await this.reader.currentWithin(tx,queue);
    const provenance=(await tx.query<{policy_candidate_id:string|null}>('SELECT policy_candidate_id FROM tournament.registration_terms WHERE id=$1',[terms.id])).rows[0];
    if(!provenance?.policy_candidate_id)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    const c=await this.candidateWithin(tx,provenance.policy_candidate_id);
    if(!c.reviewer_id||c.reviewer_id===c.author_id||c.queue_id!==queue||registrationTermsHash(sourceOf(terms.document))!==c.source_hash)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    return {terms,candidate:c};
  }
  /** Original reviewed facts for recovery: disabled/changed live config must not trap held funds. */
  async historicalWithin(tx:Transaction,queue:string){return (await this.provenanceWithin(tx,queue)).terms;}
  /** Admission/final-lock recheck current canonical sources under caller locks. */
  async publishedWithin(tx:Transaction,queue:string){const source=await this.provenanceWithin(tx,queue);await this.currentSourceWithin(tx,source.candidate);return source.terms;}
  private async editableWithin(tx:Transaction,queue:string){
    const q=await this.config.lockQueueWithin(tx,queue);
    const cfg=await this.config.currentWithin(tx,queue);
    if(cfg.max_entries!==cfg.required_entries)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    const now=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now;
    if(!['OPEN','CAPACITY_FILLED','PENDING_ADMIN_APPROVAL','APPROVED'].includes(q.status)||!['FORMATION_OPEN','CONSOLIDATION'].includes(q.phase)||now.getTime()>=Date.parse(cfg.final_lock_at))throw new ApplicationError('REGISTRATION_LOCKED');
    return {cfg,now};
  }
  async read(authorization:string|undefined,id:string){return this.staff(authorization,async tx=>{const c=await this.candidateWithin(tx,uuid(id));return {...receipt(c),document:c.source_document,approved:!!c.reviewer_id};});}
  create(authorization:string|undefined,body:unknown,key:string|undefined,correlation:string){
    return this.staff(authorization,async(tx,actor,store)=>{
      const v=strictFields(body,['queue_id','legal_document_id','legal_content','game_mode_rule_version','server','required_verification','verification_policy_version','pricing_policy_version','scheduling','no_show','rules','settlement_policy','readiness_policy','attendance_policy','no_show_review_policy','no_show_outcome_policy','exception_settlement_policy','walkover_finality_policy','battle_royale_policy','head_to_head_policy']);
      const settlement=v.settlement_policy===undefined?undefined:strictFields(v.settlement_policy,['policy_version','split'],['policy_version','split']);
      const queue=uuid(v.queue_id).toLowerCase(),legalId=uuid(v.legal_document_id).toLowerCase();
      if(typeof v.legal_content!=='string'||!v.legal_content.trim()||v.legal_content.length>16384||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v.legal_content))throw new BadRequestException();
      const legal=v.legal_content.normalize('NFC');
      const s=strictFields(v.scheduling,['policy_version','duration_mode','player_busy_from','player_busy_until']);
      const n=strictFields(v.no_show,['policy_version','disclosure','refund_content','appeal_content','excused_system_game_fault_content','unpaid_restriction_content']);
      const result=await store.executeOnceWithin(tx,{actorId:actor,command:'CREATE_REGISTRATION_POLICY',key:idempotencyKey(key),requestHash:hashToken(JSON.stringify(v))},async()=>{
        const {cfg,now}=await this.editableWithin(tx,queue);
        if(v.battle_royale_policy!==undefined&&cfg.format!=='BATTLE_ROYALE')throw new BadRequestException('BR policy requires BR template');
        if(v.head_to_head_policy!==undefined&&cfg.format!=='SINGLE_ELIMINATION')throw new BadRequestException('Head result policy requires Single Elimination template');
        const revision=Number((await tx.query<{revision:number}>('SELECT COALESCE(max(config_revision),0)+1 AS revision FROM tournament.registration_policy_candidate WHERE queue_id=$1',[queue])).rows[0]!.revision);
        const game=await this.game.currentWithin(tx,cfg.game_mode_id,text(v.game_mode_rule_version),text(v.server,64));
        await this.game.assertRosterWithin(tx,cfg.game_mode_id,cfg.roster_size,cfg.participant_type);
        let document:QueueTermsDocument;
        try{document=queueTermsDocument({snapshot_id:randomUUID(),queue_id:queue,instance_id:cfg.instance_id,slot_id:cfg.slot_id,version:`r${revision}`,published_at:now.toISOString(),mode:'SANDBOX',currency:'FAKE_V',config_revision:revision,
          ...(settlement?{settlement:{policy_version:text(settlement.policy_version),split:settlement.split,pricing_plan_id:cfg.pricing_id,prize_positions:cfg.prize_positions}}:{}),
          ...(v.readiness_policy===undefined?{}:{readiness:v.readiness_policy}),
          ...(v.attendance_policy===undefined?{}:{attendance:v.attendance_policy}),
          ...(v.no_show_review_policy===undefined?{}:{no_show_review:v.no_show_review_policy}),
          ...(v.no_show_outcome_policy===undefined?{}:{no_show_outcome:v.no_show_outcome_policy}),
          ...(v.exception_settlement_policy===undefined?{}:{exception_settlement:v.exception_settlement_policy}),
          ...(v.walkover_finality_policy===undefined?{}:{walkover_finality:v.walkover_finality_policy}),
          ...(v.battle_royale_policy===undefined?{}:{battle_royale:v.battle_royale_policy}),
          ...(v.head_to_head_policy===undefined?{}:{head_to_head:v.head_to_head_policy}),
          legal_document_id:legalId,legal_content:legal,legal_content_hash:hashToken(legal),game:{...game,required_verification:v.required_verification,verification_policy_version:v.verification_policy_version},
          pricing:{policy_version:v.pricing_policy_version,required_entries:cfg.required_entries,roster_size:cfg.roster_size,fee_v:cfg.fee_v,expected_gross_v:cfg.expected_gross_v,prize_v:cfg.prize_v,platform_v:cfg.platform_v,operator_v:cfg.operator_v},
          scheduling:{...s,opens_at:cfg.opens_at,final_lock_at:cfg.final_lock_at,starts_at:cfg.starts_at},
          no_show:{...n,...disclosedNoShowAmounts(cfg.fee_v,cfg.roster_size),penalty_surplus_destination:'PLATFORM_REVENUE',operator_controls_amount:false},rules:v.rules});
        }catch(error){if(error instanceof RegistrationContractError)throw new BadRequestException();throw error;}
        await tx.query(`INSERT INTO tournament.registration_legal_document(id,content,content_hash,author_id) VALUES ($1,$2,$3,$4) ON CONFLICT(id) DO NOTHING`,[legalId,legal,document.legal_content_hash,actor]);
        const existing=(await tx.query<{content_hash:string}>('SELECT content_hash FROM tournament.registration_legal_document WHERE id=$1',[legalId])).rows[0];
        if(existing?.content_hash!==document.legal_content_hash)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
        const source=sourceOf(document),id=randomUUID(),hash=registrationTermsHash(source);
        await tx.query(`INSERT INTO tournament.registration_policy_candidate(id,queue_id,config_revision,legal_document_id,source_document,source_hash,configuration_hash,author_id,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[id,queue,revision,legalId,source,hash,registrationTermsHash({configuration:cfg,game:document.game}),actor,now]);
        await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'REGISTRATION_POLICY_CREATED',resourceType:'REGISTRATION_POLICY',resourceId:id,correlationId:correlation,metadata:{queue_id:queue,config_revision:revision,source_hash:hash}});
        return {status:201,body:{id,queue_id:queue,config_revision:revision,source_hash:hash}};
      });return result.body;
    });
  }
  approve(authorization:string|undefined,id:string,body:unknown,key:string|undefined,correlation:string){
    return this.staff(authorization,async(tx,actor,store)=>{
      const candidate=uuid(id),v=strictFields(body,['source_hash','reason'],['source_hash','reason']),hash=digest(v.source_hash),reason=text(v.reason,512);
      const result=await store.executeOnceWithin(tx,{actorId:actor,command:`APPROVE_REGISTRATION_POLICY:${candidate}`,key:idempotencyKey(key),requestHash:hashToken(JSON.stringify({hash,reason}))},async()=>{
        const c=await this.candidateWithin(tx,candidate);await this.editableWithin(tx,c.queue_id);
        if(c.author_id===actor)throw new ForbiddenException('Independent reviewer required');
        if(c.source_hash!==hash)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
        await this.currentSourceWithin(tx,c);
        const inserted=await tx.query('INSERT INTO tournament.registration_policy_approval(candidate_id,reviewer_id,reason) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING candidate_id',[candidate,actor,reason]);
        if(inserted.rowCount)await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'REGISTRATION_POLICY_APPROVED',resourceType:'REGISTRATION_POLICY',resourceId:candidate,correlationId:correlation,metadata:{queue_id:c.queue_id,source_hash:hash}});
        return {status:200,body:{...receipt(c),approved:true}};
      });return result.body;
    });
  }
  publish(authorization:string|undefined,body:unknown,key:string|undefined,correlation:string){
    return this.staff(authorization,async(tx,actor,store)=>{
      const v=strictFields(body,['queue_id','expected_config_revision','legal_document_id','legal_content_hash'],['queue_id','expected_config_revision','legal_document_id','legal_content_hash']);
      const queue=uuid(v.queue_id).toLowerCase(),legal=uuid(v.legal_document_id).toLowerCase(),legalHash=digest(v.legal_content_hash);
      if(!Number.isSafeInteger(v.expected_config_revision)||Number(v.expected_config_revision)<1||Number(v.expected_config_revision)>2147483647)throw new BadRequestException();
      const result=await store.executeOnceWithin(tx,{actorId:actor,command:`PUBLISH_REGISTRATION_TERMS:${queue}`,key:idempotencyKey(key),requestHash:hashToken(JSON.stringify({queue,revision:v.expected_config_revision,legal,legalHash}))},async()=>{
        const {cfg,now}=await this.editableWithin(tx,queue);
        const latest=(await tx.query<{id:string}>('SELECT id FROM tournament.registration_policy_candidate WHERE queue_id=$1 ORDER BY config_revision DESC LIMIT 1',[queue])).rows[0];
        if(!latest)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
        const c=await this.candidateWithin(tx,latest.id);
        if(!c.reviewer_id)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
        if(c.config_revision!==v.expected_config_revision||c.legal_document_id!==legal||c.source_document.legal_content_hash!==legalHash)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
        await this.currentSourceWithin(tx,c);
        const old=(await tx.query<{policy_candidate_id:string|null}>('SELECT policy_candidate_id FROM tournament.registration_terms WHERE queue_id=$1',[queue])).rows[0];
        if(old){if(old.policy_candidate_id!==c.id)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');return {status:201,body:await this.reader.currentWithin(tx,queue)};}
        if(await this.teams.hasHistoryWithin(tx,queue)||await this.schedule.hasInstanceCommitmentsWithin(tx,cfg.instance_id)||await this.wallet.hasQueueCommitmentsWithin(tx,queue))throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
        const publishedAt=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now;
        if(publishedAt.getTime()>=Date.parse(cfg.final_lock_at))throw new ApplicationError('REGISTRATION_LOCKED');
        const document=queueTermsDocument({...c.source_document,snapshot_id:randomUUID(),published_at:publishedAt.toISOString()}),hash=registrationTermsHash(document);
        await tx.query(`INSERT INTO tournament.registration_terms(id,queue_id,version,terms_hash,document,published_at,policy_candidate_id)
          VALUES ($1,$2,$3,$4,$5,$6,$7)`,[document.snapshot_id,queue,document.version,hash,document,publishedAt,c.id]);
        await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'REGISTRATION_TERMS_PUBLISHED',resourceType:'QUEUE_TERMS',resourceId:document.snapshot_id,correlationId:correlation,metadata:{queue_id:queue,policy_candidate_id:c.id,terms_hash:hash}});
        return {status:201,body:await this.reader.currentWithin(tx,queue)};
      });return result.body;
    });
  }
}
