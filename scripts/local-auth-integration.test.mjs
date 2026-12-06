import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import request from 'supertest';
import { Test } from '@nestjs/testing';
import { SignJWT, decodeJwt } from 'jose';
import { AppModule } from '../apps/api/src/app.module.ts';
import { HttpExceptionFilter } from '../apps/api/src/shared/errors/http-exception.filter.ts';
import { LocalAuthService, hashToken } from '../apps/api/src/modules/identity/infrastructure/local-auth-service.ts';
import { LocalRulesService } from '../apps/api/src/modules/identity/infrastructure/local-rules-service.ts';
import * as OTPAuth from 'otpauth';
import { encryptAdminSecret } from '../apps/api/src/modules/identity/infrastructure/local-admin-secret.ts';
import { FoundationStore } from '../apps/api/src/infrastructure/persistence/foundation-store.ts';

test('local Auth HTTP with real PostgreSQL, Redis and captured SMTP: rotation, reuse, revocation and validation', {
  skip: process.env.RUN_LOCAL_AUTH_INTEGRATION !== '1',
}, async (context) => {
  for (const value of [process.env.DATABASE_URL, process.env.MIGRATION_DATABASE_URL]) {
    assert.ok(value && new URL(value).pathname.endsWith('_test'), 'Dedicated *_test database required');
  }
  process.env.NODE_ENV = 'test';
  process.env.AUTH_LOCAL_ENABLED = 'true';
  process.env.AUTH_LOCAL_SIGNING_KEY = randomBytes(32).toString('hex');
  process.env.REDIS_URL = 'redis://127.0.0.1:6379';
  const admin = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await admin.connect();
  context.after(() => admin.end());
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = module.createNestApplication({ logger: false });
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new HttpExceptionFilter());
  await app.init();
  context.after(() => app.close());
  const auth = app.get(LocalAuthService);
  const originalLimit = auth.limit.bind(auth);
  const testNamespace = randomUUID();
  auth.limit = (action, ip) => originalLimit(action, `${testNamespace}:${ip}`);
  const http = request(app.getHttpServer());
  const email = `local-${randomUUID()}@example.com`;
  const password = randomBytes(24).toString('hex');
  const correlation = randomUUID();
  const post = (path, body) => http.post(`/api/v1/${path}`).set('x-correlation-id', correlation).send(body);
  const registered = await post('auth/register', { email, username: 'local_player', password });
  assert.equal(registered.status, 201);
  assert.equal(registered.body.data.email_verified, false);
  assert.equal(registered.headers['cache-control'], 'no-store');
  assert.equal(registered.body.data.access_token, undefined);
  const id = registered.body.data.id;
  const credential = (await admin.query('SELECT password_hash FROM identity.credential WHERE user_id=$1', [id])).rows[0];
  assert.ok(credential.password_hash.startsWith('$argon2id$'));
  assert.notEqual(credential.password_hash, password);
  assert.equal((await post('auth/register', { email: email.toUpperCase(), username: 'another', password })).status, 409);
  assert.equal((await post('auth/login', { email, password })).body.error.code, 'EMAIL_NOT_VERIFIED');
  assert.equal((await post('auth/login', { email, password: 'incorrect-password' })).body.error.code, 'AUTH_INVALID_TOKEN');

  async function captureToken() {
    const response = await fetch('http://127.0.0.1:8025/api/v1/messages');
    assert.equal(response.status, 200);
    const mailbox = await response.json();
    const message = mailbox.messages.find((m) => m.To.some((recipient) => recipient.Address === email));
    assert.ok(message, 'Verification email must be captured, not delivered externally');
    const full = await (await fetch(`http://127.0.0.1:8025/api/v1/message/${message.ID}`)).json();
    const token = full.Text.match(/\b[a-f0-9]{64}\b/)?.[0];
    assert.ok(token, 'Email contains a body token, not a URL query parameter');
    return token;
  }
  const firstToken = await captureToken();
  assert.equal((await post('auth/resend-verification', { email })).status, 202);
  const token = await captureToken();
  assert.notEqual(firstToken, token);
  assert.equal((await post('auth/verify-email', { token: firstToken })).status, 401);
  await admin.query("UPDATE identity.email_verification SET expires_at=now()-interval '1 minute' WHERE token_hash=$1", [hashToken(token)]);
  assert.equal((await post('auth/verify-email', { token })).status, 401, 'Expired verification must fail');
  await admin.query("UPDATE identity.email_verification SET expires_at=now()+interval '30 minutes' WHERE token_hash=$1", [hashToken(token)]);
  const verified = await post('auth/verify-email', { token });
  assert.equal(verified.status, 200);
  assert.equal(verified.body.data.email_verified, true);
  assert.equal((await post('auth/verify-email', { token })).status, 401);
  const tokenRow = (await admin.query('SELECT token_hash,consumed_at FROM identity.email_verification WHERE token_hash=$1', [hashToken(token)])).rows[0];
  assert.ok(tokenRow.consumed_at);
  assert.notEqual(tokenRow.token_hash, token);

  const login = await post('auth/login', { email, password });
  assert.equal(login.status, 200);
  const initial = login.body.data;
  assert.equal(initial.expires_in, 900);
  const me = (access) => http.get('/api/v1/users/me').set('Authorization', `Bearer ${access}`);
  assert.equal((await me(initial.access_token)).body.data.id, id);
  assert.equal((await me(initial.access_token.slice(0, -5) + 'xxxxx')).status, 401);
  const claims = decodeJwt(initial.access_token);
  const expiredAccess = await new SignJWT({ sid:claims.sid, kind:'access' }).setProtectedHeader({ alg:'HS256' })
    .setSubject(id).setIssuer('tournament-local').setAudience('tournament-player')
    .setIssuedAt(Math.floor(Date.now()/1000)-100).setExpirationTime(Math.floor(Date.now()/1000)-10)
    .sign(Buffer.from(process.env.AUTH_LOCAL_SIGNING_KEY, 'hex'));
  assert.equal((await me(expiredAccess)).status, 401);

  // Rule content and commands use the same real session, no client actor authority.
  const rules = app.get(LocalRulesService);
  const authorization = `Bearer ${initial.access_token}`;
  const currentRules = () => http.get('/api/v1/rules').set('Authorization', authorization);
  const rulePost = (body) => post('users/me/rule-acceptances', body).set('Authorization', authorization);
  let effects = 0;
  const protectedWork = () => rules.withEligibility(authorization, ['PLAYER_CODE_OF_CONDUCT'], async () => { effects++; return true; });
  await assert.rejects(protectedWork(), { code:'REQUIRED_RULE_NOT_ACCEPTED' });
  assert.equal(effects, 0);
  const ruleVersion = `local-${randomUUID()}`;
  const publish = async (type,version,effective, contentPresent=true) => {
    const content = `TEST FIXTURE ONLY — not legal text. ${type} ${version}`;
    const hash = hashToken(content);
    await admin.query('BEGIN');
    try {
      await admin.query("SELECT pg_advisory_xact_lock(hashtextextended('identity-rule:' || $1::text,0))", [type]);
      await admin.query(`INSERT INTO identity.rule_document(rule_type,version,effective_from,content_ref,content_hash,required)
        VALUES ($1,$2,$3,'test-only://rules',$4,true)`, [type,version,effective,hash]);
      if (contentPresent) await admin.query('INSERT INTO identity.rule_document_content(rule_type,rule_version,content_hash,content) VALUES ($1,$2,$3,$4)', [type,version,hash,content]);
      await admin.query('COMMIT');
    } catch (error) { await admin.query('ROLLBACK'); throw error; }
    return { rule_type:type, rule_version:version, content_hash:hash };
  };
  const effective = new Date(Date.now()-1000);
  const community = await publish('COMMUNITY_RULES',ruleVersion,effective);
  const playerRule = await publish('PLAYER_CODE_OF_CONDUCT',ruleVersion,effective);
  const listed = await currentRules();
  assert.equal(listed.status, 200);
  assert.equal(listed.body.data.find((r) => r.rule_type === 'COMMUNITY_RULES').rule_version, ruleVersion);
  assert.equal(hashToken(listed.body.data.find((r) => r.rule_type === 'COMMUNITY_RULES').content), community.content_hash);
  const future = await publish('COMMUNITY_RULES',`${ruleVersion}-future`,new Date(Date.now()+86400000));
  assert.equal((await rulePost(future)).status, 422);
  assert.equal((await rulePost({ ...community,content_hash:'0'.repeat(64) })).status, 422);
  assert.equal((await rulePost({ ...community,user_id:randomUUID() })).status, 400);
  assert.equal((await rulePost({ ...community,accepted_at:'2000-01-01' })).status, 400);
  const versionBefore = (await admin.query('SELECT version FROM identity.user_account WHERE id=$1',[id])).rows[0].version;
  const duplicates = await Promise.all([rulePost(community),rulePost(community)]);
  assert.deepEqual(duplicates.map((r) => r.status), [200,200]);
  assert.deepEqual(duplicates[0].body.data,duplicates[1].body.data);
  assert.equal(BigInt((await admin.query('SELECT version FROM identity.user_account WHERE id=$1',[id])).rows[0].version), BigInt(versionBefore)+1n);
  assert.equal((await admin.query("SELECT count(*)::int AS n FROM infra.outbox_event WHERE aggregate_id=$1 AND event_type='RULE_ACCEPTED'",[id])).rows[0].n, 1);
  await assert.rejects(protectedWork(), { code:'REQUIRED_RULE_NOT_ACCEPTED' });
  assert.equal((await rulePost(playerRule)).status, 200);
  assert.equal(await protectedWork(), true);
  const history = await http.get('/api/v1/users/me/rule-acceptances').set('Authorization', authorization);
  assert.equal(history.status, 200);
  assert.equal(history.body.data.length, 2);
  const nextRule = await publish('COMMUNITY_RULES',`${ruleVersion}-next`,new Date(Date.now()-100));
  await assert.rejects(protectedWork(), { code:'REQUIRED_RULE_NOT_ACCEPTED' });
  assert.equal((await rulePost(community)).status, 422, 'old acceptance must not satisfy newer effective rules');
  assert.equal((await rulePost(nextRule)).status, 200);
  assert.equal(await protectedWork(), true);
  const protectedVersion = (await admin.query('SELECT version FROM identity.user_account WHERE id=$1',[id])).rows[0].version;
  await assert.rejects(rules.withEligibility(authorization, [], async (tx) => {
    await tx.query('UPDATE identity.user_account SET version=version+1 WHERE id=$1',[id]);
    throw new Error('simulated protected command failure');
  }));
  assert.equal((await admin.query('SELECT version FROM identity.user_account WHERE id=$1',[id])).rows[0].version, protectedVersion);
  const noContent = await publish('COMMUNITY_RULES',`${ruleVersion}-missing-content`,new Date(),false);
  assert.equal((await currentRules()).status, 503);
  assert.equal((await rulePost(noContent)).status, 503);
  assert.equal((await rulePost(nextRule)).status, 503, 'missing current content must not fall back to an older version');
  await assert.rejects(protectedWork());
  await assert.rejects(admin.query('INSERT INTO identity.rule_document_content(rule_type,rule_version,content_hash,content) VALUES ($1,$2,$3,$4)', ['COMMUNITY_RULES',noContent.rule_version,noContent.content_hash,'wrong text']), { code:'23514' });
  await assert.rejects(admin.query("UPDATE identity.rule_document_content SET content='changed' WHERE rule_type=$1 AND rule_version=$2",['COMMUNITY_RULES',ruleVersion]));
  const runtimeCheck = new pg.Client({ connectionString:process.env.DATABASE_URL });
  await runtimeCheck.connect();
  try {
    await assert.rejects(runtimeCheck.query('INSERT INTO identity.rule_document_content(rule_type,rule_version,content_hash,content) VALUES ($1,$2,$3,$4)', ['COMMUNITY_RULES',noContent.rule_version,noContent.content_hash,'bad']));
  } finally { await runtimeCheck.end(); }
  // Local Admin: no role from client, encrypted TOTP, fresh proof bound to session.
  const adminPost=(path,body)=>post(`admin/${path}`,path.endsWith('/publish')?{reason:'Isolated integration test publication',...body}:body).set('Authorization',authorization);
  const adminGet=(path)=>http.get(`/api/v1/admin/${path}`).set('Authorization',authorization);
  assert.equal((await adminGet('rules/drafts')).status,403,'Player cannot read Admin drafts');
  assert.equal((await adminPost('auth/step-up',{code:'123456'})).status,403,'No public privilege grant');
  const otp=new OTPAuth.TOTP({algorithm:'SHA1',digits:6,period:30,secret:new OTPAuth.Secret({size:20})});
  const cipher=encryptAdminSecret(otp.secret.base32,id);
  assert.equal(cipher.includes(otp.secret.base32),false);
  await admin.query('INSERT INTO identity.local_rules_admin(user_id,secret_cipher) VALUES ($1,$2)',[id,cipher]);
  assert.equal((await adminGet('rules/drafts')).status,403,'Grant alone is insufficient');
  const mfaCode=otp.generate();
  const proof=await adminPost('auth/step-up',{code:mfaCode});
  assert.equal(proof.status,200);
  assert.equal(proof.body.data.capability,'RULES_ADMIN');
  assert.equal((await adminPost('auth/step-up',{code:mfaCode})).status,403,'TOTP replay denied');
  const draftBody={rule_type:'OPERATOR_CODE_OF_CONDUCT',rule_version:`admin-${randomUUID()}`,content:'TEST ONLY: Operator rules v1, không phải nội dung pháp lý.'};
  assert.equal((await adminPost('rules/drafts',{...draftBody,user_id:id})).status,400);
  const draftResponse=await adminPost('rules/drafts',draftBody);
  assert.equal(draftResponse.status,200);
  const draft=draftResponse.body.data;
  const edits=await Promise.all(['A','B'].map(suffix=>http.patch(`/api/v1/admin/rules/drafts/${draft.id}`).set('Authorization',authorization).send({...draftBody,content:draftBody.content+suffix,expected_revision:1})));
  assert.deepEqual(edits.map(r=>r.status).sort(),[200,409]);
  const edited=edits.find(r=>r.status===200).body.data;
  assert.equal(edited.revision,2);
  assert.equal((await adminPost(`rules/drafts/${draft.id}/publish`,{expected_revision:1})).status,409);
  assert.equal((await adminPost(`rules/drafts/${draft.id}/publish`,{expected_revision:2,effective_from:'2020-01-01T00:00:00Z'})).status,400);
  const pubs=await Promise.all([1,2].map(()=>adminPost(`rules/drafts/${draft.id}/publish`,{expected_revision:2})));
  assert.deepEqual(pubs.map(r=>r.status),[200,200]);
  assert.equal(pubs[0].body.data.published_at,pubs[1].body.data.published_at);
  const saved=(await admin.query('SELECT * FROM identity.rule_document_content WHERE rule_type=$1 AND rule_version=$2',[draftBody.rule_type,draftBody.rule_version])).rows[0];
  assert.equal(saved.content,edited.content);assert.equal(saved.content_hash,hashToken(edited.content));
  assert.equal((await admin.query("SELECT count(*)::int AS n FROM audit.audit_log WHERE action='LOCAL_RULE_PUBLISHED' AND resource_id=$1",[draft.id])).rows[0].n,1);
  assert.equal((await http.patch(`/api/v1/admin/rules/drafts/${draft.id}`).set('Authorization',authorization).send({...draftBody,expected_revision:2})).status,409);
  await assert.rejects(admin.query('UPDATE identity.rule_draft SET content=\'changed\' WHERE id=$1',[draft.id]),/immutable/);
  const runtime=new pg.Client({connectionString:process.env.DATABASE_URL});await runtime.connect();
  try {await assert.rejects(runtime.query('INSERT INTO identity.local_rules_admin(user_id,secret_cipher) VALUES ($1,$2)',[randomUUID(),cipher]),{code:'42501'});}
  finally {await runtime.end();}
  assert.equal((await adminGet('rules/versions')).body.data.some(v=>v.rule_version===draftBody.rule_version),true);
  // Duplicate version/scheduled history can never overwrite published content.
  const duplicate=(await adminPost('rules/drafts',draftBody)).body.data;
  assert.equal((await adminPost(`rules/drafts/${duplicate.id}/publish`,{expected_revision:1})).status,409);
  // Audit failure rolls back publication metadata, text and draft state together.
  const failedDraft=(await adminPost('rules/drafts',{...draftBody,rule_version:draftBody.rule_version+'-rollback'})).body.data;
  const originalAudit=FoundationStore.prototype.appendAudit;
  FoundationStore.prototype.appendAudit=async function(tx,event){if(event.action==='LOCAL_RULE_PUBLISHED'&&event.resourceId===failedDraft.id)throw new Error('Injected transaction-only test failure');return originalAudit.call(this,tx,event);};
  try{assert.equal((await adminPost(`rules/drafts/${failedDraft.id}/publish`,{expected_revision:1})).status,500);}
  finally{FoundationStore.prototype.appendAudit=originalAudit;}
  assert.equal((await admin.query('SELECT published_at FROM identity.rule_draft WHERE id=$1',[failedDraft.id])).rows[0].published_at,null);
  assert.equal((await admin.query('SELECT 1 FROM identity.rule_document WHERE rule_type=$1 AND version=$2',[draftBody.rule_type,failedDraft.rule_version])).rowCount,0);
  const acceptedOperator=await rules.accept(authorization,{ruleType:draftBody.rule_type,ruleVersion:draftBody.rule_version,contentHash:saved.content_hash},correlation);
  assert.equal(acceptedOperator.rule_version,draftBody.rule_version);
  const nextOperator=(await adminPost('rules/drafts',{...draftBody,rule_version:draftBody.rule_version+'-next',content:'TEST ONLY: revised Operator policy'})).body.data;
  assert.equal((await adminPost(`rules/drafts/${nextOperator.id}/publish`,{expected_revision:1})).status,200);
  await assert.rejects(rules.accept(authorization,{ruleType:draftBody.rule_type,ruleVersion:draftBody.rule_version,contentHash:saved.content_hash},correlation),{code:'REQUIRED_RULE_NOT_ACCEPTED'});
  const nextHash=hashToken(nextOperator.content);
  await rules.accept(authorization,{ruleType:draftBody.rule_type,ruleVersion:nextOperator.rule_version,contentHash:nextHash},correlation);
  assert.equal((await admin.query('SELECT count(*)::int AS n FROM identity.rule_acceptance WHERE user_id=$1 AND rule_type=$2',[id,draftBody.rule_type])).rows[0].n,2,'Earlier acceptances retained');
  const futureDraft=(await adminPost('rules/drafts',{...draftBody,rule_version:draftBody.rule_version+'-future'})).body.data;
  assert.equal((await adminPost(`rules/drafts/${futureDraft.id}/publish`,{expected_revision:1,effective_from:new Date(Date.now()+86400000).toISOString()})).status,200);
  const stillCurrent=await rules.accept(authorization,{ruleType:draftBody.rule_type,ruleVersion:nextOperator.rule_version,contentHash:nextHash},correlation);
  assert.equal(stillCurrent.rule_version,nextOperator.rule_version,'Future publication does not replace current version');
  await admin.query('UPDATE identity.local_rules_admin SET revoked_at=now() WHERE user_id=$1',[id]);
  assert.equal((await adminGet('rules/drafts')).status,403);
  await admin.query('UPDATE identity.local_rules_admin SET revoked_at=NULL WHERE user_id=$1',[id]);
  await admin.query("UPDATE identity.user_account SET status='RESTRICTED' WHERE id=$1",[id]);
  assert.equal((await adminGet('rules/drafts')).status,403,'Restricted staff cannot operate');
  await admin.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[id]);
  await admin.query('UPDATE identity.local_admin_session SET verified_until=now()-interval \'1 second\' WHERE session_id=$1',[claims.sid]);
  assert.equal((await adminGet('rules/drafts')).status,403,'MFA expiry cannot be extended by refresh');
  const rotated = await post('auth/refresh', { refresh_token: initial.refresh_token });
  assert.equal(rotated.status, 200);
  assert.notEqual(rotated.body.data.refresh_token, initial.refresh_token);
  assert.equal((await post('auth/refresh', { refresh_token: initial.refresh_token })).status, 401);
  assert.equal((await me(rotated.body.data.access_token)).status, 401, 'Reuse must commit family revocation');
  assert.equal((await http.get('/api/v1/rules').set('Authorization',`Bearer ${rotated.body.data.access_token}`)).status, 401);
  assert.equal((await post('auth/refresh', { refresh_token: rotated.body.data.refresh_token })).status, 401);

  const fresh = (await post('auth/login', { email, password })).body.data;
  const races = await Promise.all([
    post('auth/refresh', { refresh_token: fresh.refresh_token }),
    post('auth/refresh', { refresh_token: fresh.refresh_token }),
  ]);
  assert.deepEqual(races.map((r) => r.status).sort(), [200,401]);
  assert.equal((await me(races.find((r) => r.status === 200).body.data.access_token)).status, 401);
  const sessionA = (await post('auth/login', { email, password })).body.data;
  const sessionB = (await post('auth/login', { email, password })).body.data;
  assert.equal((await http.get('/api/v1/admin/rules/drafts').set('Authorization',`Bearer ${sessionB.access_token}`)).status,403,'A new session does not inherit another session MFA');
  assert.equal((await http.post('/api/v1/auth/logout').set('Authorization', `Bearer ${sessionA.access_token}`)).status, 200);
  assert.equal((await me(sessionA.access_token)).status, 401);
  assert.equal((await me(sessionB.access_token)).status, 200);
  assert.equal((await http.post('/api/v1/auth/logout-all').set('Authorization', `Bearer ${sessionB.access_token}`)).status, 200);
  assert.equal((await me(sessionB.access_token)).status, 401);

  const sanctioned = (await post('auth/login', { email, password })).body.data;
  await admin.query("UPDATE identity.user_account SET status='TEMPORARILY_SUSPENDED' WHERE id=$1", [id]);
  assert.equal((await me(sanctioned.access_token)).body.error.code, 'ACCOUNT_SUSPENDED');
  assert.equal((await rulePost(community).set('Authorization',`Bearer ${sanctioned.access_token}`)).body.error.code,'ACCOUNT_SUSPENDED');
  assert.equal((await http.get('/api/v1/admin/rules/drafts').set('Authorization',`Bearer ${sanctioned.access_token}`)).status,403);
  await admin.query("UPDATE identity.user_account SET status='PERMANENTLY_BANNED' WHERE id=$1", [id]);
  assert.equal((await me(sanctioned.access_token)).body.error.code, 'ACCOUNT_BANNED');
  assert.equal((await rulePost(community).set('Authorization',`Bearer ${sanctioned.access_token}`)).body.error.code,'ACCOUNT_BANNED');
  assert.equal((await post('auth/refresh', { refresh_token: sanctioned.refresh_token })).body.error.code, 'ACCOUNT_BANNED');
  const audit = (await admin.query('SELECT metadata FROM audit.audit_log WHERE actor_id=$1', [id])).rows;
  assert.ok(audit.length > 5);
  const encodedAudit = JSON.stringify(audit);
  for (const secret of [email, password, token, initial.refresh_token, initial.access_token]) assert.equal(encodedAudit.includes(secret), false);
  const ip = randomUUID();
  for (let i=0; i<5; i++) await auth.limit('register', ip);
  await assert.rejects(auth.limit('register', ip), { code:'AUTH_RATE_LIMITED' });
  assert.equal((await post('auth/register', { email, username:'bad', password, role:'ADMIN' })).status, 400);
});
