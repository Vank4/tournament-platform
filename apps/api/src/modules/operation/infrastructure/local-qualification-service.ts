import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {LocalRulesService} from '../../identity/infrastructure/local-rules-service.js';
import {LocalOperatorReviewerAccess} from '../../identity/infrastructure/local-operator-reviewer-access.js';
import {LocalGameModeScope} from '../../game/infrastructure/local-game-mode-scope.js';
import {applicationId} from './local-operator-service.js';
import {assessQualification} from '../domain/qualification.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import type {FoundationStore,Transaction} from '../../../infrastructure/persistence/foundation-store.js';
export function strictObject(body:unknown,keys:readonly string[]):Record<string,unknown>{
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==keys.length||Object.keys(body).some(k=>!keys.includes(k)))throw new BadRequestException();return body as Record<string,unknown>;
}
export function boundedText(v:unknown,max=128):string {if(typeof v!=='string'||!v.trim()||v!==v.trim()||v.length>max||/[\p{Cc}\p{Cs}]/u.test(v))throw new BadRequestException();return v;}
export function score(v:unknown):number{if(!Number.isInteger(v)||Number(v)<0||Number(v)>10000)throw new BadRequestException();return Number(v);}
export function onboardingPolicyFields(body:unknown){
  const v=strictObject(body,['version','require_identity','require_age','require_payout','allow_reapply_rejected','allow_reapply_withdrawn','reason']);
  for(const k of ['require_identity','require_age','require_payout','allow_reapply_rejected','allow_reapply_withdrawn'])if(typeof v[k]!=='boolean')throw new BadRequestException();
  return {version:boundedText(v.version),reason:boundedText(v.reason,500),require_identity:v.require_identity as boolean,require_age:v.require_age as boolean,require_payout:v.require_payout as boolean,allow_reapply_rejected:v.allow_reapply_rejected as boolean,allow_reapply_withdrawn:v.allow_reapply_withdrawn as boolean};
}
export function qualificationPolicyFields(body:unknown){
  const v=strictObject(body,['version','game_id','mode_id','rule_version','passing_score','expiry_days','reason']);
  if(v.expiry_days!==null&&(!Number.isInteger(v.expiry_days)||Number(v.expiry_days)<1||Number(v.expiry_days)>3650))throw new BadRequestException();
  return {version:boundedText(v.version),game_id:applicationId(boundedText(v.game_id,36)),mode_id:applicationId(boundedText(v.mode_id,36)),rule_version:boundedText(v.rule_version),passing_score:score(v.passing_score),expiry_days:v.expiry_days as number|null,reason:boundedText(v.reason,500)};
}
export function assessmentFields(body:unknown){const v=strictObject(body,['game_id','mode_id','rule_version','score_bp','reason']);return {game_id:applicationId(boundedText(v.game_id,36)),mode_id:applicationId(boundedText(v.mode_id,36)),rule_version:boundedText(v.rule_version),score_bp:score(v.score_bp),reason:boundedText(v.reason,500)};}
@Injectable()
export class LocalQualificationService {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(LocalRulesService) private readonly rules:LocalRulesService,
    @Inject(LocalOperatorReviewerAccess) private readonly reviewers:LocalOperatorReviewerAccess,@Inject(LocalGameModeScope) private readonly game:LocalGameModeScope){}
  private audit(tx:Transaction,store:FoundationStore,actor:string,action:string,id:string,correlation:string,reason:string,policyVersion:string){return store.appendAudit(tx,{id:randomUUID(),actorId:actor,action,resourceType:'OPERATOR_POLICY_OR_QUALIFICATION',resourceId:id,correlationId:correlation,metadata:{reason_hash:hashToken(reason),policy_version_hash:hashToken(policyVersion)}});}
  listPolicies(authorization:string|undefined,qualification=false){return this.reviewers.withReviewer(authorization,async(tx,actor,_store,sid)=>{
    await this.reviewers.assertCapability(tx,actor,sid,'POLICY_MANAGEMENT');return (await tx.query(qualification?'SELECT * FROM operation.operator_qualification_policy ORDER BY effective_from DESC LIMIT 100':'SELECT * FROM operation.operator_onboarding_policy ORDER BY effective_from DESC LIMIT 100')).rows;
  });}
  publishOnboarding(authorization:string|undefined,v:ReturnType<typeof onboardingPolicyFields>,key:string,correlation:string){return this.reviewers.withReviewer(authorization,async(tx,actor,store,sid)=>{
    await this.reviewers.assertCapability(tx,actor,sid,'POLICY_MANAGEMENT');
    await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('operator-onboarding-policy',0))");
    return store.executeOnceWithin(tx,{actorId:actor,command:'LOCAL_PUBLISH_OPERATOR_POLICY',key,requestHash:hashToken(JSON.stringify(v))},async()=>{
      if((await tx.query('SELECT 1 FROM operation.operator_onboarding_policy WHERE version=$1',[v.version])).rowCount)throw new ConflictException('Policy version exists');
      const row=(await tx.query(`INSERT INTO operation.operator_onboarding_policy(version,mode,effective_from,require_identity,require_age,require_payout,allow_reapply_rejected,allow_reapply_withdrawn)
        VALUES ($1,'SANDBOX',clock_timestamp(),$2,$3,$4,$5,$6) RETURNING *`,[v.version,v.require_identity,v.require_age,v.require_payout,v.allow_reapply_rejected,v.allow_reapply_withdrawn])).rows[0];
      await this.audit(tx,store,actor,'LOCAL_OPERATOR_POLICY_PUBLISHED',randomUUID(),correlation,v.reason,v.version);return {status:200,body:row};
    });
  });}
  publishQualification(authorization:string|undefined,v:ReturnType<typeof qualificationPolicyFields>,key:string,correlation:string){return this.reviewers.withReviewer(authorization,async(tx,actor,store,sid)=>{
    await this.reviewers.assertCapability(tx,actor,sid,'POLICY_MANAGEMENT');await this.game.assertWithin(tx,v.game_id,v.mode_id,v.rule_version);
    await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('operator-qualification-policy-version:' || $1::text,0))",[v.version]);
    await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('operator-qualification:' || $1::text || ':' || $2::text,0))",[v.game_id,v.mode_id]);
    return store.executeOnceWithin(tx,{actorId:actor,command:'LOCAL_PUBLISH_QUALIFICATION_POLICY',key,requestHash:hashToken(JSON.stringify(v))},async()=>{
      if((await tx.query('SELECT 1 FROM operation.operator_qualification_policy WHERE version=$1',[v.version])).rowCount)throw new ConflictException('Policy version exists');
      const row=(await tx.query(`INSERT INTO operation.operator_qualification_policy(version,game_id,mode_id,rule_version,passing_score,expiry_days) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,[v.version,v.game_id,v.mode_id,v.rule_version,v.passing_score,v.expiry_days])).rows[0];
      await this.audit(tx,store,actor,'LOCAL_QUALIFICATION_POLICY_PUBLISHED',randomUUID(),correlation,v.reason,v.version);return {status:200,body:row};
    });
  });}
  async record(authorization:string|undefined,id:string,v:ReturnType<typeof assessmentFields>,key:string,correlation:string){
    const target=await this.reviewers.withReviewer(authorization,async(tx,actor,_store,sid)=>{
      await this.reviewers.assertCapability(tx,actor,sid,'QUALIFICATION_ASSESSMENT');const row=(await tx.query('SELECT user_id FROM operation.operator_application WHERE id=$1',[id])).rows[0];if(!row)throw new NotFoundException();return row.user_id as string;
    });
    return this.auth.withSessionActors(authorization,[target],async(tx,actor,store,sid)=>{
      await this.reviewers.assertCapability(tx,actor,sid,'QUALIFICATION_ASSESSMENT');if(actor===target)throw new ForbiddenException('Cannot assess yourself');
      await this.auth.requireVerifiedActiveActor(tx,target);await this.rules.assertActorRulesWithin(tx,target,['OPERATOR_CODE_OF_CONDUCT']);
      const profile=(await tx.query<{status:string}>('SELECT status FROM operation.operator_profile WHERE user_id=$1 FOR SHARE',[target])).rows[0];
      if(profile&&profile.status!=='ACTIVE')throw new ApplicationError('OPERATOR_APPLICATION_NOT_ELIGIBLE');
      const application=(await tx.query("SELECT state FROM operation.operator_application WHERE id=$1 AND user_id=$2 FOR SHARE",[id,target])).rows[0];
      if(application?.state!=='APPROVED')throw new ConflictException('Approved application required');
      await this.game.assertWithin(tx,v.game_id,v.mode_id,v.rule_version);
      await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('operator-qualification:' || $1::text || ':' || $2::text,0))",[v.game_id,v.mode_id]);
      const policy=(await tx.query(`SELECT * FROM operation.operator_qualification_policy WHERE game_id=$1 AND mode_id=$2 AND rule_version=$3 AND effective_from<=clock_timestamp() ORDER BY effective_from DESC LIMIT 1`,[v.game_id,v.mode_id,v.rule_version])).rows[0];
      if(!policy)throw new ApplicationError('OPERATOR_ONBOARDING_POLICY_REQUIRED');
      return store.executeOnceWithin(tx,{actorId:actor,command:`LOCAL_RECORD_QUALIFICATION:${id}`,key,requestHash:hashToken(JSON.stringify(v))},async()=>{
        const now=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now,outcome=assessQualification(v.score_bp,{version:policy.version,passingScore:policy.passing_score,expiryDays:policy.expiry_days},now),attemptId=randomUUID();
        await tx.query(`INSERT INTO operation.operator_qualification_attempt(id,user_id,application_id,assessor_id,game_id,mode_id,rule_version,policy_version,score_bp,passed,source,reason,assessed_at,expires_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'STAFF_ASSESSMENT',$11,$12,$13)`,[attemptId,target,id,actor,v.game_id,v.mode_id,v.rule_version,policy.version,v.score_bp,outcome.passed,v.reason,outcome.assessedAt,outcome.expiresAt]);
        if(outcome.passed)await tx.query(`INSERT INTO operation.operator_game_qualification(user_id,game_id,mode_id,attempt_id) VALUES ($1,$2,$3,$4)
          ON CONFLICT(user_id,game_id,mode_id) DO UPDATE SET attempt_id=EXCLUDED.attempt_id`,[target,v.game_id,v.mode_id,attemptId]);
        await this.audit(tx,store,actor,'LOCAL_QUALIFICATION_ASSESSED',attemptId,correlation,v.reason,policy.version);
        return {status:200,body:{id:attemptId,passed:outcome.passed,policy_version:policy.version,rule_version:v.rule_version,expires_at:outcome.expiresAt,can_receive_assignments:false}};
      });
    });
  }
  mine(authorization:string|undefined){return this.auth.withSessionActor(authorization,async(tx,actor)=>{
    const rows=(await tx.query(`SELECT a.id,a.game_id,a.mode_id,a.rule_version,a.policy_version,a.assessed_at,a.expires_at,a.passed,
      (a.expires_at IS NULL OR a.expires_at>clock_timestamp()) AND a.policy_version=(SELECT version FROM operation.operator_qualification_policy p WHERE p.game_id=a.game_id AND p.mode_id=a.mode_id AND p.effective_from<=clock_timestamp() ORDER BY effective_from DESC LIMIT 1) AS current_policy_and_time
      FROM operation.operator_game_qualification q JOIN operation.operator_qualification_attempt a ON a.id=q.attempt_id WHERE q.user_id=$1 ORDER BY a.game_id,a.mode_id LIMIT 100`,[actor])).rows;
    // Acquire catalog locks in consistent order. Disabled catalog never remains effective.
    for(const row of rows){row.effective=row.current_policy_and_time===true&&await this.game.enabledWithin(tx,row.game_id,row.mode_id,row.rule_version);delete row.current_policy_and_time;row.can_receive_assignments=false;}
    return rows;
  });}
}
