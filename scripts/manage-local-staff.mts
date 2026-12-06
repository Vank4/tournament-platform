import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {createHash,randomUUID} from 'node:crypto';
import pg from 'pg';
import * as OTPAuth from 'otpauth';
import {encryptAdminSecret} from '../apps/api/src/modules/identity/infrastructure/local-admin-secret.js';
import {validateLocalAuth} from '../apps/api/src/modules/identity/infrastructure/local-auth-service.js';
import {staffCapabilities} from '../apps/api/src/modules/identity/infrastructure/local-staff-access.js';

if(existsSync('.env'))process.loadEnvFile('.env');
validateLocalAuth(process.env);
const args=process.argv.slice(2),revoke=args.includes('--revoke'),replace=args.includes('--set-capabilities');
const selection=args.filter(a=>a.startsWith('--capabilities='));
const capabilities=(selection[0]?.slice('--capabilities='.length).split(',')??[]).sort();
if(args.some(a=>!['--revoke','--set-capabilities'].includes(a)&&!a.startsWith('--capabilities='))||
  new Set(args).size!==args.length||selection.length>1||(revoke&&args.length!==1)||
  (!revoke&&(!capabilities.length||new Set(capabilities).size!==capabilities.length||capabilities.some(c=>!(staffCapabilities as readonly string[]).includes(c)))))
  throw new Error('Use --capabilities=CAPABILITY,... to enroll, --set-capabilities with a full nonempty set, or --revoke alone');
if(process.env.AUTH_LOCAL_ENABLED!=='true'||!process.env.MIGRATION_DATABASE_URL)throw new Error('Local mode and migration connection required');
const target=new URL(process.env.MIGRATION_DATABASE_URL);
if(!['127.0.0.1','localhost'].includes(target.hostname)||!(target.pathname==='/tournament'||target.pathname.endsWith('_test')))throw new Error('Loopback local database required');
const rl=createInterface({input:stdin,output:stdout});
const client=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL,connectionTimeoutMillis:10000,query_timeout:10000});
let connected=false;
try{
  const email=(await rl.question('Existing account email (no account will be created): ')).trim().toLowerCase();
  const reason=(await rl.question('Reason for this explicit staff permission change (no personal data): ')).trim();
  if(!reason||reason.length>500||/[\p{Cc}\p{Cs}]/u.test(reason))throw new Error();
  console.log(revoke?'Action: revoke all local staff capabilities and MFA proofs.':`Action: ${replace?'REPLACE capabilities and invalidate MFA proofs':'enroll independent staff MFA'}. Exact capabilities: ${capabilities.join(', ')}. No Rules Admin/reviewer/Operator activation granted.`);
  if((await rl.question('Type CONFIRM to continue: ')).trim()!=='CONFIRM')throw new Error();
  await client.connect();connected=true;
  const user=(await client.query('SELECT id,status,email_verified_at FROM identity.user_account WHERE canonical_email=$1',[email])).rows[0];
  if(!user)throw new Error();
  let cipher:string|undefined,step:number|undefined;
  if(!revoke&&!replace){
    if(user.status!=='ACTIVE'||!user.email_verified_at||(await client.query('SELECT 1 FROM identity.local_staff WHERE user_id=$1',[user.id])).rowCount)throw new Error();
    const otp=new OTPAuth.TOTP({issuer:'Tournament Local',label:'Staff',algorithm:'SHA1',digits:6,period:30,secret:new OTPAuth.Secret({size:20})});
    mkdirSync('.cache',{recursive:true});const path=`.cache/staff-enrollment-${randomUUID()}.txt`;
    writeFileSync(path,`LOCAL SECRET: never commit or share.\n${otp.toString()}\nSecret: ${otp.secret.base32}\n`,{flag:'wx',mode:0o600});
    console.log(`Open ${path} privately to enroll your authenticator; delete it afterwards. Windows inherits workspace ACL.`);
    const code=(await rl.question('Current six-digit code to prove enrollment: ')).trim(),now=Date.now();
    const delta=/^\d{6}$/.test(code)?otp.validate({token:code,timestamp:now,window:1}):null;
    if(delta===null)throw new Error();cipher=encryptAdminSecret(otp.secret.base32,user.id);step=Math.floor(now/30000)+delta;
  }
  await client.query('BEGIN');
  const locked=(await client.query('SELECT status,email_verified_at FROM identity.user_account WHERE id=$1 FOR UPDATE',[user.id])).rows[0];
  if(!locked||(!revoke&&(locked.status!=='ACTIVE'||!locked.email_verified_at)))throw new Error();
  if(revoke||replace){
    const changed=revoke?await client.query('UPDATE identity.local_staff SET revoked_at=clock_timestamp() WHERE user_id=$1 AND revoked_at IS NULL',[user.id]):
      await client.query('UPDATE identity.local_staff SET capabilities=$2 WHERE user_id=$1 AND revoked_at IS NULL',[user.id,capabilities]);
    if(!changed.rowCount)throw new Error();
    await client.query('DELETE FROM identity.local_staff_session WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)',[user.id]);
  }else await client.query('INSERT INTO identity.local_staff(user_id,secret_cipher,last_step,capabilities) VALUES ($1,$2,$3,$4)',[user.id,cipher,step,capabilities]);
  await client.query(`INSERT INTO audit.audit_log(id,actor_id,action,resource_type,resource_id,correlation_id,metadata)
    VALUES ($1,NULL,$2,'IDENTITY',$3,$4,$5)`,[randomUUID(),revoke?'LOCAL_STAFF_REVOKED':replace?'LOCAL_STAFF_CAPABILITIES_REPLACED':'LOCAL_STAFF_ENROLLED',user.id,randomUUID(),
    {reason_hash:createHash('sha256').update(reason).digest('hex'),capabilities:revoke?[]:capabilities}]);
  await client.query('COMMIT');console.log('Explicit staff change committed. Fresh staff MFA required; no existing grant automatically restored.');
}catch{
  if(connected)await client.query('ROLLBACK').catch(()=>{});
  console.error('Staff management failed; no secrets logged. Check explicit capability choice, account, migration 0022 and OTP.');process.exitCode=1;
}finally{rl.close();await client.end();}
