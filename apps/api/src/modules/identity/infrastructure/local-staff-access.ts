import {BadRequestException,ForbiddenException,Inject,Injectable} from '@nestjs/common';
import * as OTPAuth from 'otpauth';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,fields} from './local-auth-service.js';
import {decryptAdminSecret} from './local-admin-secret.js';
export const staffCapabilities=['OPERATOR_ASSIGNMENT','TOURNAMENT_OPERATIONS','MODERATION','FINANCE','SEASON_MANAGEMENT'] as const;
@Injectable()
export class LocalStaffAccess {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService){}
 stepUp(authorization:string|undefined,body:unknown,correlation:string){
  const {code}=fields(body,{code:[6,6]});if(!/^\d{6}$/.test(code!))throw new BadRequestException();
  return this.auth.withSessionActor(authorization,async(tx,actor,store,sid)=>{
   await this.auth.requireVerifiedActiveActor(tx,actor);
   const grant=(await tx.query('SELECT secret_cipher,last_step FROM identity.local_staff WHERE user_id=$1 AND revoked_at IS NULL FOR UPDATE',[actor])).rows[0];
   if(!grant)throw new ForbiddenException();
   const now=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now.getTime();
   const otp=new OTPAuth.TOTP({algorithm:'SHA1',digits:6,period:30,secret:OTPAuth.Secret.fromBase32(decryptAdminSecret(grant.secret_cipher,actor))});
   const delta=otp.validate({token:code!,timestamp:now,window:1}),step=Math.floor(now/30000)+(delta??0);
   if(delta===null||step<=Number(grant.last_step))throw new ForbiddenException();
   await tx.query('UPDATE identity.local_staff SET last_step=$2 WHERE user_id=$1',[actor,step]);
   const proof=(await tx.query(`INSERT INTO identity.local_staff_session(session_id,verified_until) VALUES ($1,clock_timestamp()+interval '15 minutes') ON CONFLICT(session_id) DO UPDATE SET verified_until=EXCLUDED.verified_until RETURNING verified_until`,[sid])).rows[0];
   await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'LOCAL_STAFF_MFA_VERIFIED',resourceType:'IDENTITY',resourceId:sid,correlationId:correlation,metadata:{}});return proof;
  });
 }
}
