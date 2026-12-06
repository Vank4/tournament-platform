import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {randomUUID,createHash} from 'node:crypto';
import pg from 'pg';
import * as OTPAuth from 'otpauth';
import {encryptAdminSecret} from '../apps/api/src/modules/identity/infrastructure/local-admin-secret.js';
import {validateLocalAuth} from '../apps/api/src/modules/identity/infrastructure/local-auth-service.js';
if(existsSync('.env'))process.loadEnvFile('.env');
validateLocalAuth(process.env);
const args=process.argv.slice(2);
if(args.some(a=>!['--revoke','--set-permissions','--policy-manager','--assessor'].includes(a))||new Set(args).size!==args.length||
  (args.includes('--revoke')&&args.length!==1))throw new Error('Use --revoke alone, --set-permissions with the full desired flag set, or enrollment flags --policy-manager / --assessor');
if(process.env.AUTH_LOCAL_ENABLED!=='true'||!process.env.MIGRATION_DATABASE_URL)throw new Error('Local mode and migration connection required');
const target=new URL(process.env.MIGRATION_DATABASE_URL);
if(!['127.0.0.1','localhost'].includes(target.hostname)||!(target.pathname==='/tournament'||target.pathname.endsWith('_test')))throw new Error('Loopback local database required');
const rl=createInterface({input:stdin,output:stdout}),client=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL,connectionTimeoutMillis:10000,query_timeout:10000});
let connected=false;
try{
  const email=(await rl.question('Existing account email (no account will be created): ')).trim().toLowerCase();
  const reason=(await rl.question('Reason for this explicit staff permission change (no personal data): ')).trim();
  if(!reason||reason.length>500||/[\p{Cc}\p{Cs}]/u.test(reason))throw new Error();
  const revoke=args.includes('--revoke'),replace=args.includes('--set-permissions'),manage=args.includes('--policy-manager'),assess=args.includes('--assessor');
  console.log(revoke?'Action: revoke all Operator reviewer capabilities and session MFA proofs.':`Action: ${replace?'REPLACE all optional permissions on existing reviewer and invalidate all MFA proofs':'enroll application reviewer'}. Policy management=${manage}; qualification assessment=${assess}. Rules Admin/assignment/finance/verification NOT granted.`);
  if((await rl.question('Type CONFIRM to continue: ')).trim()!=='CONFIRM')throw new Error();
  await client.connect();
  connected=true;
  const user=(await client.query('SELECT id,status,email_verified_at FROM identity.user_account WHERE canonical_email=$1',[email])).rows[0];
  if(!user)throw new Error();
  let cipher:string|undefined,step:number|undefined;
  if(!revoke&&!replace){
    if(user.status!=='ACTIVE'||!user.email_verified_at||(await client.query('SELECT 1 FROM identity.local_operator_reviewer WHERE user_id=$1',[user.id])).rowCount)throw new Error();
    const otp=new OTPAuth.TOTP({issuer:'Tournament Local',label:'Operator Reviewer',algorithm:'SHA1',digits:6,period:30,secret:new OTPAuth.Secret({size:20})});
    mkdirSync('.cache',{recursive:true});const path=`.cache/operator-reviewer-enrollment-${randomUUID()}.txt`;
    writeFileSync(path,`LOCAL SECRET: never commit or share.\n${otp.toString()}\nSecret: ${otp.secret.base32}\n`,{flag:'wx',mode:0o600});
    console.log(`Open ${path} locally to enroll your authenticator; delete the file afterwards. Windows inherits workspace ACL: keep it private.`);
    const code=(await rl.question('Current six-digit code to prove enrollment: ')).trim(),now=Date.now(),delta=/^\d{6}$/.test(code)?otp.validate({token:code,timestamp:now,window:1}):null;
    if(delta===null)throw new Error();cipher=encryptAdminSecret(otp.secret.base32,user.id);step=Math.floor(now/30000)+delta;
  }
  await client.query('BEGIN');
  const locked=(await client.query('SELECT status,email_verified_at FROM identity.user_account WHERE id=$1 FOR UPDATE',[user.id])).rows[0];
  if(!locked||(!revoke&&(locked.status!=='ACTIVE'||!locked.email_verified_at)))throw new Error();
  if(revoke||replace){
    if(replace&&(locked.status!=='ACTIVE'||!locked.email_verified_at))throw new Error();
    const changed=replace?await client.query('UPDATE identity.local_operator_reviewer SET can_manage_policy=$2,can_assess_qualification=$3 WHERE user_id=$1 AND revoked_at IS NULL',[user.id,manage,assess]):
      await client.query('UPDATE identity.local_operator_reviewer SET revoked_at=clock_timestamp() WHERE user_id=$1 AND revoked_at IS NULL',[user.id]);
    if(!changed.rowCount)throw new Error();
    await client.query('DELETE FROM identity.local_operator_reviewer_session WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)',[user.id]);
  }else await client.query('INSERT INTO identity.local_operator_reviewer(user_id,secret_cipher,last_step,can_manage_policy,can_assess_qualification) VALUES ($1,$2,$3,$4,$5)',[user.id,cipher,step,manage,assess]);
  await client.query(`INSERT INTO audit.audit_log(id,actor_id,action,resource_type,resource_id,correlation_id,metadata) VALUES ($1,NULL,$2,'IDENTITY',$3,$4,$5)`,[randomUUID(),revoke?'LOCAL_OPERATOR_REVIEWER_REVOKED':replace?'LOCAL_OPERATOR_REVIEWER_PERMISSIONS_REPLACED':'LOCAL_OPERATOR_REVIEWER_ENROLLED',user.id,randomUUID(),{reason_hash:createHash('sha256').update(reason).digest('hex'),policy_management:manage,qualification_assessment:assess}]);
  await client.query('COMMIT');console.log(revoke?'Operator reviewer revoked; all reviewer MFA proofs removed.':replace?'Optional reviewer permissions replaced; all reviewer MFA proofs removed. Fresh MFA required.':'Operator reviewer enrolled. Wait for a fresh OTP before step-up. No existing grant overwritten.');
}catch{if(connected)await client.query('ROLLBACK').catch(()=>{});console.error('Reviewer management failed; no secrets logged. Check explicit account/permission choice, migration 0013 and OTP. Existing grants are never overwritten/reinstated automatically.');process.exitCode=1;}
finally{rl.close();await client.end();}
