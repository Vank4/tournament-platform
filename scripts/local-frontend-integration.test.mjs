import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import pg from 'pg';
import * as argon2 from 'argon2';
import {Test} from '@nestjs/testing';
import {AppModule} from '../apps/api/src/app.module.ts';
import {HttpExceptionFilter} from '../apps/api/src/shared/errors/http-exception.filter.ts';
import {localCorsOptions} from '../apps/api/src/infrastructure/config/local-cors.ts';
import {LocalAuthService} from '../apps/api/src/modules/identity/infrastructure/local-auth-service.ts';
import {createTournamentClient} from '../packages/api-contracts/src/index.ts';

test('Frontend local SDK + real PostgreSQL/session/Redis and browser CORS',{
 skip:process.env.RUN_LOCAL_FRONTEND_INTEGRATION!=='1',timeout:30000,
},async t=>{
 for(const value of [process.env.DATABASE_URL,process.env.MIGRATION_DATABASE_URL]){const u=new URL(value);assert.ok(['127.0.0.1','localhost'].includes(u.hostname)&&u.pathname.endsWith('_test'),'Disposable loopback *_test only');}
 process.env.NODE_ENV='test';process.env.AUTH_LOCAL_ENABLED='true';process.env.AUTH_LOCAL_SIGNING_KEY=randomBytes(32).toString('hex');process.env.REDIS_URL='redis://127.0.0.1:6379';
 const owner=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL});await owner.connect();t.after(()=>owner.end());
 const module=await Test.createTestingModule({imports:[AppModule]}).compile(),app=module.createNestApplication({logger:false});
 app.setGlobalPrefix('api/v1');app.useGlobalFilters(new HttpExceptionFilter());app.enableCors(localCorsOptions(process.env));await app.listen(0,'127.0.0.1');t.after(()=>app.close());
 const baseUrl='http://127.0.0.1:'+app.getHttpServer().address().port+'/api/v1',auth=app.get(LocalAuthService),limit=auth.limit.bind(auth),prefix=randomUUID();auth.limit=(action,ip)=>limit(action,prefix+':'+ip);
 const id=randomUUID(),email='frontend-'+id+'@example.com',password=randomBytes(24).toString('hex');
 await owner.query("INSERT INTO identity.user_account(id,canonical_email,email,username,status,email_verified_at) VALUES ($1,$2,$2,'frontend_fixture','ACTIVE',clock_timestamp())",[id,email]);
 await owner.query('INSERT INTO identity.credential(user_id,password_hash) VALUES ($1,$2)',[id,await argon2.hash(password,{type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1})]);
 let token;const api=createTournamentClient({baseUrl,getAccessToken:()=>token});
 await t.test('Smoke command checks readiness and exact preflight without credentials or mutations',async()=>{
  const result=await promisify(execFile)(process.execPath,['scripts/check-frontend-local.mjs'],{env:{...process.env,FRONTEND_API_URL:baseUrl},windowsHide:true});assert.match(result.stdout,/OK local browser CORS/);
 });
 await t.test('Real credential login yields private profile through generated SDK',async()=>{
  const login=await api.POST('/auth/login',{body:{email,password}});assert.equal(login.response.status,200);assert.ok(login.data?.data.access_token);token=login.data.data.access_token;
  const profile=await api.GET('/users/me');assert.equal(profile.response.status,200);assert.equal(profile.data.data.id,id);assert.equal(profile.data.data.email_verified,true);
  assert.equal(profile.response.headers.get('cache-control'),'no-store');
 });
 await t.test('Browser origin cannot supply authority and unknown origin receives no allow-origin',async()=>{
  const unauthorized=await fetch(baseUrl+'/users/me',{headers:{Origin:'http://127.0.0.1:4200'}});assert.equal(unauthorized.status,401);assert.equal(unauthorized.headers.get('access-control-allow-origin'),'http://127.0.0.1:4200');
  const denied=await fetch(baseUrl+'/health',{headers:{Origin:'https://evil.invalid'}});assert.equal(denied.headers.get('access-control-allow-origin'),null);
  const staff=await api.POST('/admin/staff/auth/step-up',{body:{code:'000000'}});assert.equal(staff.response.status,403);
 });
 await t.test('Logout is not masked by SDK retry and revoked session is rejected',async()=>{
  const logout=await api.POST('/auth/logout');assert.equal(logout.response.status,200);assert.equal((await api.GET('/users/me')).response.status,401);token=undefined;
 });
});
