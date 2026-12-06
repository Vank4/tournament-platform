import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import * as OTPAuth from 'otpauth';
import {encryptAdminSecret} from '../apps/api/src/modules/identity/infrastructure/local-admin-secret.js';
import {validateLocalAuth} from '../apps/api/src/modules/identity/infrastructure/local-auth-service.js';

if (existsSync('.env')) process.loadEnvFile('.env');
validateLocalAuth(process.env);
if (process.env.AUTH_LOCAL_ENABLED!=='true' || !process.env.MIGRATION_DATABASE_URL) throw new Error('Local Auth and migration connection required');
const rl=createInterface({input:stdin,output:stdout});
const client=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL});
try {
  const email=(await rl.question('Email of an existing verified ACTIVE local account: ')).trim().toLowerCase();
  await client.connect();
  const user=(await client.query(`SELECT id FROM identity.user_account WHERE canonical_email=$1 AND email_verified_at IS NOT NULL AND status='ACTIVE'`,[email])).rows[0];
  if (!user) throw new Error('Verified ACTIVE account required');
  if ((await client.query('SELECT 1 FROM identity.local_rules_admin WHERE user_id=$1',[user.id])).rowCount) throw new Error('Grant already exists; no overwrite permitted');
  const otp=new OTPAuth.TOTP({issuer:'Tournament Local',label:'Rules Admin',algorithm:'SHA1',digits:6,period:30,secret:new OTPAuth.Secret({size:20})});
  mkdirSync('.cache',{recursive:true});
  const path=`.cache/admin-enrollment-${randomUUID()}.txt`;
  writeFileSync(path,`LOCAL ONLY - SECRET: never commit/share this file.\nAuthenticator issuer: Tournament Local\nAccount: Rules Admin\nSecret: ${otp.secret.base32}\nURI: ${otp.toString()}\n`,{flag:'wx',mode:0o600});
  console.log(`Open ${path} locally and enter its Secret into your authenticator (time-based, 6 digits, 30 seconds). Delete that file after enrollment. On Windows the file inherits your workspace ACL; keep it private.`);
  const code=(await rl.question('Enter the current six-digit authenticator code to confirm enrollment: ')).trim();
  const now=Date.now();
  const delta=/^\d{6}$/.test(code)?otp.validate({token:code,timestamp:now,window:1}):null;
  if (delta===null) throw new Error('Enrollment verification failed; no permission granted');
  await client.query('BEGIN');
  await client.query(`SELECT id FROM identity.user_account WHERE id=$1 AND email_verified_at IS NOT NULL AND status='ACTIVE' FOR UPDATE`,[user.id]).then(r=>{if(!r.rowCount)throw new Error('Account state changed');});
  await client.query('INSERT INTO identity.local_rules_admin(user_id,secret_cipher,last_step) VALUES ($1,$2,$3)',[user.id,encryptAdminSecret(otp.secret.base32,user.id),Math.floor(now/30000)+delta]);
  await client.query(`INSERT INTO audit.audit_log(id,actor_id,action,resource_type,resource_id,correlation_id,metadata)
    VALUES ($1,NULL,'LOCAL_RULES_ADMIN_BOOTSTRAPPED','IDENTITY',$2,$3,'{}')`,[randomUUID(),user.id,randomUUID()]);
  await client.query('COMMIT');
  console.log('Local RULES_ADMIN granted. Wait for the next authenticator code before logging into /rules. No other admin capability was granted.');
} catch {
  await client.query('ROLLBACK').catch(()=>{});
  console.error('Bootstrap failed; no credentials are logged. Check active verified account, migration 0008 and authenticator enrollment. Existing grants are never overwritten.');
  process.exitCode=1;
} finally {rl.close();await client.end();}
