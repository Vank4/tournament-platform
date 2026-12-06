import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken,fields} from '../../identity/infrastructure/local-auth-service.js';
import {LocalRulesService} from '../../identity/infrastructure/local-rules-service.js';
import {LocalOperatorReviewerAccess} from '../../identity/infrastructure/local-operator-reviewer-access.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import type {FoundationStore,Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {reviewTransition,type ApplicationState,type OnboardingPolicy,type ReviewAction} from '../domain/operator-application.js';
export function emptyApplicationBody(body:unknown):void {if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length)throw new BadRequestException();}
export function applicationId(id:string):string {if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))throw new BadRequestException();return id.toLowerCase();}
export function applicationRevision(body:unknown):number {
  if(!body||typeof body!=='object'||Array.isArray(body))throw new BadRequestException();
  const v=body as Record<string,unknown>;
  if(Object.keys(v).some(k=>k!=='expected_revision')||!Number.isSafeInteger(v.expected_revision)||Number(v.expected_revision)<1||Number(v.expected_revision)>2147483646)throw new BadRequestException();return Number(v.expected_revision);
}
export function reviewFields(body:unknown) {
  if(!body||typeof body!=='object'||Array.isArray(body))throw new BadRequestException();
  const {expected_revision,...text}=body as Record<string,unknown>,revision=applicationRevision({expected_revision});
  const v=fields(text,{action:[1,16],reason:[1,500]});
  if(!['START_REVIEW','APPROVE','REJECT'].includes(v.action!)||!v.reason!.trim()||/[\p{Cc}\p{Cs}]/u.test(v.reason!))throw new BadRequestException();
  return {action:v.action as ReviewAction,reason:v.reason!.trim(),revision};
}
type Row={id:string;user_id:string;state:ApplicationState;onboarding_state:string;revision:number;policy_version:string|null;submitted_at:Date;updated_at:Date};
const columns='id,user_id,state,onboarding_state,revision,policy_version,submitted_at,updated_at';
const receipt=(r:Row)=>({id:r.id,state:r.state,onboarding_state:r.onboarding_state,revision:r.revision,can_receive_assignments:false});
const privateView=(r:Row)=>({ ...receipt(r),policy_version:r.policy_version,submitted_at:r.submitted_at,updated_at:r.updated_at });
@Injectable()
export class LocalOperatorService {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(LocalRulesService) private readonly rules:LocalRulesService,@Inject(LocalOperatorReviewerAccess) private readonly reviewers:LocalOperatorReviewerAccess) {}
  private async profileGuard(tx:Transaction,actor:string) {
    const profile=(await tx.query<{status:string}>('SELECT status FROM operation.operator_profile WHERE user_id=$1 FOR SHARE',[actor])).rows[0];
    if(profile&&profile.status!=='ACTIVE')throw new ApplicationError('OPERATOR_APPLICATION_NOT_ELIGIBLE');
  }
  private async policy(tx:Transaction):Promise<OnboardingPolicy|undefined> {
    const r=(await tx.query(`SELECT * FROM operation.operator_onboarding_policy WHERE effective_from<=clock_timestamp() ORDER BY effective_from DESC LIMIT 1`)).rows[0];
    return r?{version:r.version,requireIdentity:r.require_identity,requireAge:r.require_age,requirePayout:r.require_payout,allowReapplyRejected:r.allow_reapply_rejected,allowReapplyWithdrawn:r.allow_reapply_withdrawn}:undefined;
  }
  private async effects(tx:Transaction,store:FoundationStore,actor:string,row:Row,action:string,correlation:string,metadata:Record<string,unknown>={}) {
    await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action,resourceType:'OPERATOR_APPLICATION',resourceId:row.id,correlationId:correlation,metadata:{state:row.state,revision:row.revision,...metadata}});
    if(['OPERATOR_APPLICATION_SUBMITTED','OPERATOR_APPLICATION_APPROVED','OPERATOR_APPLICATION_REJECTED'].includes(action))await store.appendOutbox(tx,{
      eventId:randomUUID(),eventType:action,eventVersion:1,aggregateType:'OPERATOR_APPLICATION',aggregateId:row.id,aggregateVersion:String(row.revision),correlationId:correlation,occurredAt:new Date().toISOString(),
      payload:{application_id:row.id,state:row.state,onboarding_state:row.onboarding_state,revision:row.revision},
    });
  }
  submit(authorization:string|undefined,key:string,correlation:string) {
    return this.rules.withEligibility(authorization,['OPERATOR_CODE_OF_CONDUCT'],async(tx,actor,store)=>{
      await this.profileGuard(tx,actor);
      return store.executeOnceWithin(tx,{actorId:actor,command:'LOCAL_SUBMIT_OPERATOR_APPLICATION',key,requestHash:hashToken('{}')},async()=>{
        const previous=(await tx.query<Row>(`SELECT ${columns} FROM operation.operator_application WHERE user_id=$1 ORDER BY submitted_at DESC,id DESC LIMIT 1 FOR UPDATE`,[actor])).rows[0];
        if(previous&&['DRAFT','SUBMITTED','UNDER_REVIEW','APPROVED'].includes(previous.state))return {status:200,body:receipt(previous)};
        if(previous){const policy=await this.policy(tx);if(!policy||(previous.state==='REJECTED'&&!policy.allowReapplyRejected)||(previous.state==='WITHDRAWN'&&!policy.allowReapplyWithdrawn))throw new ApplicationError('OPERATOR_APPLICATION_NOT_ELIGIBLE');}
        const row=(await tx.query<Row>(`INSERT INTO operation.operator_application(id,user_id,state) VALUES ($1,$2,'SUBMITTED') RETURNING ${columns}`,[randomUUID(),actor])).rows[0]!;
        await this.effects(tx,store,actor,row,'OPERATOR_APPLICATION_SUBMITTED',correlation);
        return {status:200,body:receipt(row)};
      });
    });
  }
  mine(authorization:string|undefined) {
    return this.auth.withSessionActor(authorization,async(tx,actor)=>{
      const row=(await tx.query<Row>(`SELECT ${columns} FROM operation.operator_application WHERE user_id=$1 ORDER BY submitted_at DESC,id DESC LIMIT 1`,[actor])).rows[0];
      if(!row)return null;
      const reason=row.state==='REJECTED'?(await tx.query('SELECT reason FROM operation.operator_application_decision WHERE application_id=$1 AND action=\'REJECT\' ORDER BY application_revision DESC LIMIT 1',[row.id])).rows[0]?.reason:undefined;
      return {...privateView(row),...(reason?{rejection_reason:reason}:{})};
    });
  }
  profile(authorization:string|undefined) {
    return this.auth.withSessionActor(authorization,async(tx,actor)=>{
      const profile=(await tx.query('SELECT status,trust_tier FROM operation.operator_profile WHERE user_id=$1',[actor])).rows[0];
      const app=(await tx.query<Row>(`SELECT ${columns} FROM operation.operator_application WHERE user_id=$1 ORDER BY submitted_at DESC,id DESC LIMIT 1`,[actor])).rows[0];
      return {profile_status:profile?.status??null,trust_tier:profile?.trust_tier??null,onboarding_state:app?.onboarding_state??'NOT_APPLIED',
        verification_integration_ready:false,qualification_integration_ready:false,can_receive_assignments:false};
    });
  }
  withdraw(authorization:string|undefined,revision:number,key:string,correlation:string) {
    return this.auth.withSessionActor(authorization,async(tx,actor,store)=>store.executeOnceWithin(tx,{actorId:actor,command:'LOCAL_WITHDRAW_OPERATOR_APPLICATION',key,requestHash:hashToken(JSON.stringify({revision}))},async()=>{
      const current=(await tx.query<Row>(`SELECT ${columns} FROM operation.operator_application WHERE user_id=$1 ORDER BY submitted_at DESC,id DESC LIMIT 1 FOR UPDATE`,[actor])).rows[0];
      if(!current)throw new NotFoundException();
      if(current.revision!==revision||!['SUBMITTED','UNDER_REVIEW'].includes(current.state))throw new ConflictException('Application changed or cannot withdraw');
      const row=(await tx.query<Row>(`UPDATE operation.operator_application SET state='WITHDRAWN',onboarding_state='NOT_APPLIED',revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 RETURNING ${columns}`,[current.id])).rows[0]!;
      await this.effects(tx,store,actor,row,'LOCAL_OPERATOR_APPLICATION_WITHDRAWN',correlation);
      return {status:200,body:receipt(row)};
    }));
  }
  list(authorization:string|undefined) {return this.reviewers.withReviewer(authorization,async tx=>(await tx.query<Row>(`SELECT ${columns} FROM operation.operator_application ORDER BY submitted_at DESC,id DESC LIMIT 100`)).rows.map(privateView));}
  async review(authorization:string|undefined,id:string,input:ReturnType<typeof reviewFields>,key:string,correlation:string) {
    const target=await this.reviewers.withReviewer(authorization,async tx=>{
      const row=(await tx.query<{user_id:string}>('SELECT user_id FROM operation.operator_application WHERE id=$1',[id])).rows[0];if(!row)throw new NotFoundException();return row.user_id;
    });
    return this.auth.withSessionActors(authorization,[target],async(tx,actor,store,sid)=>{
      await this.reviewers.assertWithin(tx,actor,sid);
      if(actor===target)throw new ForbiddenException('Cannot review your own application');
      let policy:OnboardingPolicy|undefined;
      if(input.action==='APPROVE') {
        await this.auth.requireVerifiedActiveActor(tx,target);
        await this.rules.assertActorRulesWithin(tx,target,['OPERATOR_CODE_OF_CONDUCT']);
        await this.profileGuard(tx,target);
        policy=await this.policy(tx);if(!policy)throw new ApplicationError('OPERATOR_ONBOARDING_POLICY_REQUIRED');
      }
      return store.executeOnceWithin(tx,{actorId:actor,command:`LOCAL_REVIEW_OPERATOR_APPLICATION:${id}`,key,requestHash:hashToken(JSON.stringify(input))},async()=>{
        const current=(await tx.query<Row>(`SELECT ${columns} FROM operation.operator_application WHERE id=$1 AND user_id=$2 FOR UPDATE`,[id,target])).rows[0];
        if(!current)throw new NotFoundException();if(current.revision!==input.revision)throw new ConflictException('Application revision changed');
        let transition;try{transition=reviewTransition(current.state,input.action,policy);}catch{throw new ConflictException('Invalid application transition');}
        const row=(await tx.query<Row>(`UPDATE operation.operator_application SET state=$2,onboarding_state=$3,revision=revision+1,updated_at=clock_timestamp(),policy_version=COALESCE($4,policy_version)
          WHERE id=$1 RETURNING ${columns}`,[id,transition.state,transition.onboardingState,policy?.version??null])).rows[0]!;
        const decision=randomUUID();
        await tx.query('INSERT INTO operation.operator_application_decision(id,application_id,reviewer_id,action,reason,application_revision) VALUES ($1,$2,$3,$4,$5,$6)',[decision,id,actor,input.action,input.reason,row.revision]);
        const action=input.action==='APPROVE'?'OPERATOR_APPLICATION_APPROVED':input.action==='REJECT'?'OPERATOR_APPLICATION_REJECTED':'LOCAL_OPERATOR_APPLICATION_REVIEW_STARTED';
        await this.effects(tx,store,actor,row,action,correlation,{decision_id:decision,reason_hash:hashToken(input.reason),from_state:current.state});
        return {status:200,body:receipt(row)};
      });
    });
  }
}
