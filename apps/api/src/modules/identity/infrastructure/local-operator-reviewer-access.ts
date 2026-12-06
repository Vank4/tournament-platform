import {BadRequestException,ForbiddenException,Inject,Injectable} from '@nestjs/common';
import * as OTPAuth from 'otpauth';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,fields} from './local-auth-service.js';
import {decryptAdminSecret} from './local-admin-secret.js';
import type {FoundationStore,Transaction} from '../../../infrastructure/persistence/foundation-store.js';
@Injectable()
export class LocalOperatorReviewerAccess {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService) {}
  private async grant(tx:Transaction,actor:string) {
    await this.auth.requireActiveActor(tx,actor);
    const row=(await tx.query<{secret_cipher:string;last_step:string}>('SELECT secret_cipher,last_step FROM identity.local_operator_reviewer WHERE user_id=$1 AND revoked_at IS NULL FOR UPDATE',[actor])).rows[0];
    if(!row)throw new ForbiddenException('Operator reviewer permission required');return row;
  }
  async assertWithin(tx:Transaction,actor:string,sid:string):Promise<void> {
    await this.grant(tx,actor);
    if(!(await tx.query('SELECT 1 FROM identity.local_operator_reviewer_session WHERE session_id=$1 AND verified_until>clock_timestamp()',[sid])).rowCount)throw new ForbiddenException('Fresh Operator reviewer MFA required');
  }
  withReviewer<T>(authorization:string|undefined,work:(tx:Transaction,actor:string,store:FoundationStore,sid:string)=>Promise<T>) {
    return this.auth.withSessionActor(authorization,async(tx,actor,store,sid)=>{await this.assertWithin(tx,actor,sid);return work(tx,actor,store,sid);});
  }
  async assertCapability(tx:Transaction,actor:string,sid:string,capability:'POLICY_MANAGEMENT'|'QUALIFICATION_ASSESSMENT'):Promise<void> {
    await this.assertWithin(tx,actor,sid);
    const grant=(await tx.query<{can_manage_policy:boolean;can_assess_qualification:boolean}>('SELECT can_manage_policy,can_assess_qualification FROM identity.local_operator_reviewer WHERE user_id=$1',[actor])).rows[0];
    if(!grant||(capability==='POLICY_MANAGEMENT'?!grant.can_manage_policy:!grant.can_assess_qualification))throw new ForbiddenException('Additional Operator capability required');
  }
  async stepUp(authorization:string|undefined,body:unknown,correlation:string) {
    const {code}=fields(body,{code:[6,6]});if(!/^\d{6}$/.test(code!))throw new BadRequestException();
    return this.auth.withSessionActor(authorization,async(tx,actor,store,sid)=>{
      const grant=await this.grant(tx,actor),now=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now.getTime();
      const totp=new OTPAuth.TOTP({algorithm:'SHA1',digits:6,period:30,secret:OTPAuth.Secret.fromBase32(decryptAdminSecret(grant.secret_cipher,actor))});
      const delta=totp.validate({token:code!,timestamp:now,window:1}),step=Math.floor(now/30000)+(delta??0);
      if(delta===null||step<=Number(grant.last_step))throw new ForbiddenException('Reviewer MFA invalid or used');
      await tx.query('UPDATE identity.local_operator_reviewer SET last_step=$2 WHERE user_id=$1',[actor,step]);
      const proof=(await tx.query(`INSERT INTO identity.local_operator_reviewer_session(session_id,verified_until) VALUES ($1,clock_timestamp()+interval '15 minutes')
        ON CONFLICT(session_id) DO UPDATE SET verified_until=EXCLUDED.verified_until RETURNING verified_until`,[sid])).rows[0]!;
      await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'LOCAL_OPERATOR_REVIEWER_MFA_VERIFIED',resourceType:'IDENTITY',resourceId:sid,correlationId:correlation,metadata:{}});
      return {capability:'OPERATOR_APPLICATION_REVIEW',verified_until:proof.verified_until};
    });
  }
}
