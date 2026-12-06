import {ConflictException,ForbiddenException,Inject,Injectable,NotFoundException,UnprocessableEntityException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {LocalRulesService} from '../../identity/infrastructure/local-rules-service.js';
import {IDENTITY_VERIFICATION_PORT,satisfiesVerification,type IdentityVerificationPort} from '../../identity/application/identity-verification-port.js';
import {LocalGameModeScope} from '../../game/infrastructure/local-game-mode-scope.js';
import {OperatorTournamentPort} from '../../tournament/application/operator-tournament-port.js';
import {OperatorParticipationPort} from '../../team/application/operator-participation-port.js';
import {OperatorSanctionPort} from '../../moderation/application/operator-sanction-port.js';
import {assignmentEligibility} from '../domain/operator-policy.js';
import {applicationId} from './local-operator-service.js';
import {strictObject,boundedText} from './local-qualification-service.js';
export function assignmentFields(body:unknown){const v=strictObject(body,['tournamentInstanceId','operatorUserId']);return {tournamentInstanceId:applicationId(boundedText(v.tournamentInstanceId,36)),operatorUserId:applicationId(boundedText(v.operatorUserId,36))};}
const receipt=(r:any)=>({id:r.id,state:r.state,revision:r.revision});
@Injectable()
export class LocalAssignmentService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(LocalRulesService) private readonly rules:LocalRulesService,
 @Inject(LocalGameModeScope) private readonly game:LocalGameModeScope,@Inject(OperatorTournamentPort) private readonly tournaments:OperatorTournamentPort,
 @Inject(OperatorParticipationPort) private readonly teams:OperatorParticipationPort,@Inject(OperatorSanctionPort) private readonly sanctions:OperatorSanctionPort,
 @Inject(IDENTITY_VERIFICATION_PORT) private readonly verification:IdentityVerificationPort){}
 private async translate<T>(work:()=>Promise<T>):Promise<T>{try{return await work();}catch(e){if(['23505','23P01'].includes((e as {code?:string}).code??''))throw new ConflictException('Assignment or schedule conflict');throw e;}}
 assign(authorization:string|undefined,input:ReturnType<typeof assignmentFields>,key:string,correlation:string){return this.translate(()=>
  this.auth.withSessionActors(authorization,[input.operatorUserId],async(tx,actor,store,sid)=>{
   await this.auth.requireStaffWithin(tx,actor,sid,'OPERATOR_ASSIGNMENT');if(actor===input.operatorUserId)throw new ForbiddenException('Cannot assign yourself');
   return store.executeOnceWithin(tx,{actorId:actor,command:'LOCAL_ASSIGN_OPERATOR',key,requestHash:hashToken(JSON.stringify(input))},async()=>{
   await this.auth.requireVerifiedActiveActor(tx,input.operatorUserId);await this.rules.assertActorRulesWithin(tx,input.operatorUserId,['OPERATOR_CODE_OF_CONDUCT']);
   const instance=await this.tournaments.contextWithin(tx,input.tournamentInstanceId);this.tournaments.assertAssignable(instance.status);
   const scope=(await tx.query('SELECT s.*,p.* FROM operation.assignment_scope s JOIN operation.assignment_policy p ON p.version=s.policy_version WHERE instance_id=$1',[instance.id])).rows[0];
   if(!scope||!(scope.busy_start<=instance.starts_at&&instance.starts_at<scope.busy_end))throw new UnprocessableEntityException('Reviewed assignment policy/window required');
   const profile=(await tx.query('SELECT status,trust_tier FROM operation.operator_profile WHERE user_id=$1 FOR SHARE',[input.operatorUserId])).rows[0];
   const app=(await tx.query('SELECT state FROM operation.operator_application WHERE user_id=$1 ORDER BY submitted_at DESC,id DESC LIMIT 1',[input.operatorUserId])).rows[0];
   if(!profile||profile.status!=='ACTIVE'||app?.state!=='APPROVED')throw new UnprocessableEntityException('Active approved Operator required');
   const gameId=await this.game.resolveWithin(tx,instance.mode_id,scope.rule_version);
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('operator-qualification:' || $1::text || ':' || $2::text,0))",[gameId,instance.mode_id]);
   const qualification=(await tx.query(`SELECT a.rule_version,a.expires_at,a.policy_version FROM operation.operator_game_qualification q JOIN operation.operator_qualification_attempt a ON a.id=q.attempt_id
    WHERE q.user_id=$1 AND q.game_id=$2 AND q.mode_id=$3 AND a.passed AND a.policy_version=(SELECT version FROM operation.operator_qualification_policy WHERE game_id=$2 AND mode_id=$3 AND effective_from<=clock_timestamp() ORDER BY effective_from DESC LIMIT 1) FOR SHARE OF q`,[input.operatorUserId,gameId,instance.mode_id])).rows[0];
   const reliability=(await tx.query('SELECT reputation_score,policy_version FROM operation.operator_reputation_snapshot WHERE operator_user_id=$1',[input.operatorUserId])).rows[0];
   if(!reliability||reliability.policy_version==='v1'||reliability.policy_version!==scope.reliability_policy_version)throw new UnprocessableEntityException('Reviewed reliability facts required');
   const now=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now;
   if(now>=scope.busy_end)throw new ConflictException('Assignment window has ended');
   const required={identity:scope.require_identity,age:scope.require_age,payout:scope.require_payout};
   const evidence=await this.verification.getEvidence(input.operatorUserId,scope.policy_version);
   if(!satisfiesVerification(evidence,input.operatorUserId,scope.policy_version,required,now))throw new UnprocessableEntityException('Verification required');
   const availability=(await tx.query('SELECT starts_at,ends_at FROM operation.operator_availability WHERE user_id=$1',[input.operatorUserId])).rows;
   const commitments=(await tx.query("SELECT starts_at,ends_at FROM operation.schedule_commitment WHERE user_id=$1 AND state='ACTIVE' AND NOT(instance_id=$2 AND kind='OPERATOR_TOURNAMENT')",[input.operatorUserId,instance.id])).rows;
   // Legacy roster membership is not proof of a free schedule. The owning domain
   // supplies IDs; Operations reconciles only its own commitment records.
   for(const participantInstance of await this.tournaments.activeParticipationInstancesWithin(tx,input.operatorUserId)){
    if(!(await tx.query("SELECT 1 FROM operation.schedule_commitment WHERE user_id=$1 AND instance_id=$2 AND kind='PLAYER_TOURNAMENT' AND state='ACTIVE'",[input.operatorUserId,participantInstance])).rowCount)throw new ConflictException('Unreconciled Player schedule');
   }
   // Legacy live rows without a commitment are unknown workload, never assumed free.
   if((await tx.query(`SELECT 1 FROM operation.operator_assignment a WHERE operator_user_id=$1 AND state IN ('OFFERED','CONFIRMED','LOCKED','CHECKED_IN','ACTIVE') AND NOT EXISTS(SELECT 1 FROM operation.schedule_commitment c WHERE c.assignment_id=a.id AND c.state='ACTIVE')`,[input.operatorUserId])).rowCount)throw new ConflictException('Unreconciled Operator schedule');
   const participant=await this.tournaments.isParticipantWithin(tx,instance.id,input.operatorUserId)||(instance.queue_id?await this.teams.inQueueWithin(tx,instance.queue_id,input.operatorUserId):false);
   const eligibility=assignmentEligibility({accountActive:true,emailVerified:true,currentRules:true,blockingSanction:await this.sanctions.blockedWithin(tx,input.operatorUserId),profileStatus:profile.status,onboarding:profile.trust_tier==='PROBATION'?'PROBATION':'ACTIVE',tier:profile.trust_tier,
    identityVerified:evidence?.identityVerified===true,ageVerified:evidence?.ageVerified===true,payoutVerified:evidence?.payoutVerified===true,
    gameId,modeId:instance.mode_id,ruleVersion:scope.rule_version,now:now.getTime(),qualification:qualification?{gameId,modeId:instance.mode_id,ruleVersion:qualification.rule_version,expiresAt:qualification.expires_at?.getTime()??null}:null,
    source:'ADMIN_ASSIGNED',highRisk:scope.high_risk,reliabilityBp:reliability.reputation_score*100,busy:{start:scope.busy_start.getTime(),end:scope.busy_end.getTime()},availability:availability.map(w=>({start:w.starts_at.getTime(),end:w.ends_at.getTime()})),commitments:commitments.map(w=>({start:w.starts_at.getTime(),end:w.ends_at.getTime()})),participantInTournament:participant},
    {version:scope.policy_version,minimumTier:scope.minimum_tier,minimumReliabilityBp:scope.minimum_reliability_bp,requireIdentity:scope.require_identity,requireAge:scope.require_age,requirePayout:scope.require_payout,allowProbationManualLowRisk:scope.allow_probation_manual_low_risk,allowProbationAutoLowRisk:false});
   if(!eligibility.allowed)throw new UnprocessableEntityException('Operator eligibility requirements not met');
    const row=(await tx.query(`INSERT INTO operation.operator_assignment(id,tournament_instance_id,operator_user_id,policy_version,busy_start,busy_end) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,state,revision`,[randomUUID(),instance.id,input.operatorUserId,scope.policy_version,scope.busy_start,scope.busy_end])).rows[0];
    await tx.query(`INSERT INTO operation.schedule_commitment(id,user_id,instance_id,kind,assignment_id,starts_at,ends_at) VALUES ($1,$2,$3,'OPERATOR_TOURNAMENT',$4,$5,$6)`,[randomUUID(),input.operatorUserId,instance.id,row.id,scope.busy_start,scope.busy_end]);
    await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'LOCAL_OPERATOR_ASSIGNED',resourceType:'OPERATOR_ASSIGNMENT',resourceId:row.id,correlationId:correlation,metadata:{policy_version_hash:hashToken(scope.policy_version)}});return {status:201,body:receipt(row)};
   });
  }));}
 async complete(authorization:string|undefined,id:string,key:string,correlation:string){
  const target=await this.auth.withStaffActor(authorization,'OPERATOR_ASSIGNMENT',async tx=>{const row=(await tx.query('SELECT operator_user_id FROM operation.operator_assignment WHERE id=$1',[id])).rows[0];if(!row)throw new NotFoundException();return row.operator_user_id as string;});
  return this.auth.withSessionActors(authorization,[target],async(tx,actor,store,sid)=>{
   await this.auth.requireStaffWithin(tx,actor,sid,'OPERATOR_ASSIGNMENT');
   const initial=(await tx.query('SELECT tournament_instance_id FROM operation.operator_assignment WHERE id=$1',[id])).rows[0];if(!initial)throw new NotFoundException();
   const instance=await this.tournaments.contextWithin(tx,initial.tournament_instance_id,true);
   return store.executeOnceWithin(tx,{actorId:actor,command:`LOCAL_COMPLETE_OPERATOR_ASSIGNMENT:${id}`,key,requestHash:hashToken('{}')},async()=>{
    const assignment=(await tx.query('SELECT id,state,revision FROM operation.operator_assignment WHERE id=$1 FOR UPDATE',[id])).rows[0];
    if(assignment.state==='COMPLETED')return {status:200,body:receipt(assignment)};
    if(assignment.state!=='ACTIVE'||!(instance.status==='COMPLETED'||await this.tournaments.assignmentCompletionReadyWithin(tx,instance.id,instance.status)))throw new ConflictException('Active assignment and canonical competitive completion required');
    const row=(await tx.query("UPDATE operation.operator_assignment SET state='COMPLETED',completed_at=clock_timestamp(),updated_at=clock_timestamp(),revision=revision+1 WHERE id=$1 RETURNING id,state,revision",[id])).rows[0];
    await tx.query("UPDATE operation.schedule_commitment SET state='RELEASED' WHERE assignment_id=$1",[id]);
    await tx.query("INSERT INTO operation.operator_reliability_event(id,operator_user_id,event_type,source_id,score_impact_bp,details) VALUES ($1,$2,'ASSIGNMENT_COMPLETED',$3,0,'{}')",[randomUUID(),target,id]);
    await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'LOCAL_OPERATOR_ASSIGNMENT_COMPLETED',resourceType:'OPERATOR_ASSIGNMENT',resourceId:id,correlationId:correlation,metadata:{}});return {status:200,body:receipt(row)};
   });
  });
 }
}
