import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes,randomUUID,createHmac} from 'node:crypto';
import pg from 'pg';
import * as argon2 from 'argon2';
import * as OTPAuth from 'otpauth';
import request from 'supertest';
import {Test} from '@nestjs/testing';
import {AppModule} from '../apps/api/src/app.module.ts';
import {HttpExceptionFilter} from '../apps/api/src/shared/errors/http-exception.filter.ts';
import {LocalAuthService} from '../apps/api/src/modules/identity/infrastructure/local-auth-service.ts';
import {encryptAdminSecret} from '../apps/api/src/modules/identity/infrastructure/local-admin-secret.ts';
import {FoundationStore} from '../apps/api/src/infrastructure/persistence/foundation-store.ts';
import {PaymentProviderService} from '../apps/api/src/modules/compliance/infrastructure/payment-provider.service.ts';

test('CCR-014 real PG/HTTP: privileged admin isolation and no simulated payout effects',{
  skip:process.env.RUN_LOCAL_PRIVILEGED_ADMIN_INTEGRATION!=='1',timeout:120000,
},async context=>{
  for(const value of [process.env.DATABASE_URL,process.env.MIGRATION_DATABASE_URL]){
    assert.ok(value);const url=new URL(value);assert.ok(['127.0.0.1','localhost'].includes(url.hostname)&&url.pathname.endsWith('_test'));
  }
  process.env.NODE_ENV='test';process.env.AUTH_LOCAL_ENABLED='true';process.env.AUTH_LOCAL_SIGNING_KEY=randomBytes(32).toString('hex');process.env.REDIS_URL='redis://127.0.0.1:6379';
  const owner=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL});await owner.connect();context.after(()=>owner.end());
  const module=await Test.createTestingModule({imports:[AppModule]}).compile(),app=module.createNestApplication({logger:false,rawBody:true});
  app.setGlobalPrefix('api/v1');app.useGlobalFilters(new HttpExceptionFilter());await app.init();context.after(()=>app.close());
  const auth=app.get(LocalAuthService),http=request(app.getHttpServer()),limit=auth.limit.bind(auth),namespace=randomUUID();let bucket='setup';
  auth.limit=(action,ip)=>limit(action,`${namespace}:${bucket}:${ip}`);
  const run=(name,work)=>context.test(name,async()=>{bucket=randomUUID();await work();});
  async function actor(capability){
    const id=randomUUID(),email=`admin-${id}@example.com`,password=randomBytes(24).toString('hex');
    await owner.query(`INSERT INTO identity.user_account(id,canonical_email,email,username,status,email_verified_at)
      VALUES ($1,$2,$2,'staff_fixture','ACTIVE',clock_timestamp())`,[id,email]);
    await owner.query('INSERT INTO identity.credential(user_id,password_hash) VALUES ($1,$2)',[id,await argon2.hash(password,{type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1})]);
    const login=await http.post('/api/v1/auth/login').send({email,password});assert.equal(login.status,200);
    const who={id,authorization:`Bearer ${login.body.data.access_token}`};
    if(capability){
      who.otp=new OTPAuth.TOTP({algorithm:'SHA1',digits:6,period:30,secret:new OTPAuth.Secret({size:20})});
      await owner.query('INSERT INTO identity.local_staff(user_id,secret_cipher,capabilities) VALUES ($1,$2,$3)',[id,encryptAdminSecret(who.otp.secret.base32,id),[capability]]);
    }
    return who;
  }
  const player=await actor(),finance=await actor('FINANCE'),event=await actor('SEASON_MANAGEMENT'),unstepped=await actor('FINANCE');
  const post=(path,body={},who=event,key=randomUUID())=>http.post('/api/v1/'+path).set('Authorization',who.authorization).set('Idempotency-Key',key).send(body);
  const get=(path,who)=>http.get('/api/v1/'+path).set('Authorization',who.authorization);
  for(const who of [finance,event])assert.equal((await post('admin/staff/auth/step-up',{code:who.otp.generate()},who)).status,200);
  const gate={gateKey:'LEGAL_APPROVAL',isEnabled:false};
  const template=()=>({code:'test_'+randomUUID(),name:'TEST fixture',category:'WEEKEND'});
  const campaign=()=>({code:'test_'+randomUUID(),name:'TEST fixture',startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+3600000).toISOString(),objectives:[{capability:'MATCH_WON',targetCount:2}],rewards:[{rewardType:'BADGE',rewardValue:1,cosmeticKey:'fixture'}]});
  const adminPaths=[
    ['admin/events/templates',template()],['admin/events/campaigns',campaign()],
    [`admin/events/campaigns/${randomUUID()}/publish`,{}],[`admin/events/campaigns/${randomUUID()}/activate`,{}],[`admin/events/campaigns/${randomUUID()}/end`,{}],
    ['admin/events/evaluate-progress',{userId:player.id,sourceId:randomUUID(),capability:'MATCH_WON',delta:999}],
    [`admin/seasons/${randomUUID()}/reward-fund/estimate`,{platformRevenueOverride:'99999'}],[`admin/seasons/${randomUUID()}/grant-rewards`,{}],
    ['admin/compliance/gates',gate],['admin/compliance/publishers',{}],['admin/compliance/queue-terms',{}],['admin/compliance/tax-assessment',{}],['admin/compliance/payouts',{}],
  ];
  await run('ordinary verified Player cannot read or mutate admin Event/Reward/Compliance',async()=>{
    for(const[path,body]of adminPaths){const r=await post(path,body,player);assert.equal(r.status,403,path);assert.equal(r.headers['cache-control'],'no-store');}
    for(const path of ['admin/compliance/gates','admin/compliance/launch-checklist',`admin/compliance/tax-assessment/${randomUUID()}`])assert.equal((await get(path,player)).status,403);
  });
  await run('capability without fresh MFA is denied before business effects',async()=>{
    for(const path of ['admin/compliance/gates','admin/compliance/payouts',`admin/seasons/${randomUUID()}/grant-rewards`])assert.equal((await post(path,{},unstepped)).status,403);
  });
  await run('unrelated staff capabilities cannot cross Event and Finance boundaries',async()=>{
    assert.equal((await post('admin/events/templates',template(),finance)).status,403);
    assert.equal((await get('admin/compliance/gates',event)).status,403);
    assert.equal((await post(`admin/seasons/${randomUUID()}/grant-rewards`,{},event)).status,403);
    assert.equal((await post('admin/compliance/payouts',{},event)).status,403);
  });
  await run('valid Event staff creates template with canonical replay and rejects key reuse',async()=>{
    const body=template(),key=randomUUID(),responses=await Promise.all([post('admin/events/templates',body,event,key),post('admin/events/templates',body,event,key)]);
    assert.deepEqual(responses.map(r=>r.status),[201,201]);assert.deepEqual(responses[0].body.data,responses[1].body.data);
    assert.equal((await post('admin/events/templates',{...body,name:'changed'},event,key)).body.error.code,'IDEMPOTENCY_KEY_REUSED');
    assert.equal((await owner.query('SELECT 1 FROM engagement.event_template WHERE code=$1',[body.code])).rowCount,1);
    assert.ok(responses[0].body.meta.request_id);assert.equal(responses[0].headers['cache-control'],'no-store');
  });
  let created;
  await run('campaign scope/state guards prevent unknown template and direct draft activation',async()=>{
    assert.equal((await post('admin/events/campaigns',{...campaign(),templateId:randomUUID()})).status,404);
    const response=await post('admin/events/campaigns',campaign());assert.equal(response.status,201);created=response.body.data.campaign;
    assert.equal((await post(`admin/events/campaigns/${created.id}/activate`)).status,400);
    assert.equal((await post(`admin/events/campaigns/${randomUUID()}/publish`)).status,404);
  });
  await run('publish/activate/end operate only on canonical locked state and replay exactly once',async()=>{
    const key=randomUUID(),published=await post(`admin/events/campaigns/${created.id}/publish`,{},event,key);assert.equal(published.status,200);
    assert.deepEqual((await post(`admin/events/campaigns/${created.id}/publish`,{},event,key)).body.data,published.body.data);
    assert.equal((await post(`admin/events/campaigns/${created.id}/publish`)).status,409);
    assert.equal((await post(`admin/events/campaigns/${created.id}/activate`)).status,200);
    assert.equal((await post(`admin/events/campaigns/${created.id}/end`)).status,200);
    assert.equal((await post(`admin/events/campaigns/${created.id}/activate`)).status,400);
  });
  await run('expired campaign cannot activate',async()=>{
    const body={...campaign(),startsAt:new Date(Date.now()-120000).toISOString(),endsAt:new Date(Date.now()-60000).toISOString()};
    const r=await post('admin/events/campaigns',body);assert.equal(r.status,201);const id=r.body.data.campaign.id;
    assert.equal((await post(`admin/events/campaigns/${id}/publish`)).status,200);
    assert.equal((await post(`admin/events/campaigns/${id}/activate`)).status,409);
  });
  await run('Event authoring rejects privilege injection, invalid nested rules, missing keys and queries',async()=>{
    for(const body of [{...template(),capabilities:['FINANCE']},{...template(),category:'UNKNOWN'}])assert.equal((await post('admin/events/templates',body)).status,400);
    for(const body of [{...campaign(),startsAt:'bad'},{...campaign(),objectives:[{capability:'MATCH_WON',targetCount:-1}]},{...campaign(),rewards:[{rewardType:'BADGE',rewardValue:1,verified:true}]}])assert.equal((await post('admin/events/campaigns',body)).status,400);
    assert.equal((await http.post('/api/v1/admin/events/templates').set('Authorization',event.authorization).send(template())).status,400);
    assert.equal((await http.post('/api/v1/admin/events/templates?user_id=x').set('Authorization',event.authorization).set('Idempotency-Key',randomUUID()).send(template())).status,400);
    assert.equal((await post(`admin/events/campaigns/${created.id}/end`,{status:'ACTIVE'})).status,400);
  });
  await run('audit failure rolls back template and idempotency reservation',async()=>{
    const body=template(),key=randomUUID(),original=FoundationStore.prototype.appendAudit;
    FoundationStore.prototype.appendAudit=async function(tx,audit){if(audit.action==='EVENT_TEMPLATE_CREATED')throw new Error('TEST audit failure');return original.call(this,tx,audit);};
    try{assert.equal((await post('admin/events/templates',body,event,key)).status,500);}finally{FoundationStore.prototype.appendAudit=original;}
    assert.equal((await owner.query('SELECT 1 FROM engagement.event_template WHERE code=$1',[body.code])).rowCount,0);
    assert.equal((await owner.query('SELECT 1 FROM infra.idempotency_record WHERE actor_id=$1 AND key=$2',[event.id,key])).rowCount,0);
    assert.equal((await post('admin/events/templates',body,event,key)).status,201);
  });
  await run('Finance reads and gate-disable are protected, idempotent and strictly validated',async()=>{
    assert.equal((await get('admin/compliance/gates',finance)).status,200);
    const key=randomUUID(),r=await post('admin/compliance/gates',gate,finance,key);assert.equal(r.status,200);
    assert.deepEqual((await post('admin/compliance/gates',gate,finance,key)).body.data,r.body.data);
    assert.equal((await post('admin/compliance/gates',{...gate,isEnabled:'false'},finance)).status,400);
    assert.equal((await post('admin/compliance/gates',{...gate,approvedBy:finance.id},finance)).status,400);
    assert.equal((await post('admin/compliance/gates',{gateKey:'LEGAL_APPROVAL',isEnabled:true},finance)).status,400);
  });
  await run('Finance publisher metadata authoring does not enable real money and requires evidence for approval',async()=>{
    const game=randomUUID();await owner.query("INSERT INTO game.game(id,code,name,enabled) VALUES ($1,$2,'TEST publisher',true)",[game,'P_'+randomUUID().replaceAll('-','').toUpperCase()]);
    const body={gameId:game,commercialTournamentAllowed:false,brandingUsageAllowed:false,broadcastAllowed:false,publisherApprovalRequired:true,isApproved:false,policyVersion:'fixture'};
    const key=randomUUID(),r=await post('admin/compliance/publishers',body,finance,key);assert.equal(r.status,200);
    assert.deepEqual((await post('admin/compliance/publishers',body,finance,key)).body.data,r.body.data);
    assert.equal((await post('admin/compliance/publishers',{...body,isApproved:true},finance)).status,400);
    assert.equal((await post('admin/compliance/publishers',{...body,verified:true},finance)).status,400);
  });
  await run('money gates cannot be enabled; even owner-spoofed green rows never report GO',async()=>{
    for(const gateKey of ['REAL_MONEY_ENTRY','REAL_MONEY_PAYOUT'])assert.equal((await post('admin/compliance/gates',{gateKey,isEnabled:true,evidenceReference:'fake'},finance)).body.error.code,'REAL_MONEY_CAPABILITY_DISABLED');
    await owner.query("UPDATE compliance.capability_gate SET is_enabled=true,approved_by=$1,evidence_reference='TEST owner spoof'",[finance.id]);
    try{const r=await get('admin/compliance/launch-checklist',finance);assert.equal(r.status,200);assert.equal(r.body.data.canLaunchRealMoney,false);}finally{await owner.query('UPDATE compliance.capability_gate SET is_enabled=false');}
  });
  async function counts(){
    const names=['compliance.payout_attempt','compliance.tax_assessment','tournament.queue_terms_snapshot','wallet.season_reward_fund','wallet.seasonal_reward_entitlement','engagement.event_progress','engagement.event_reward_claim'];
    const result={};for(const name of names)result[name]=(await owner.query('SELECT count(*)::int n FROM '+name)).rows[0].n;return result;
  }
  await run('canonical-source gates block revenue overrides, fabricated progress, claims, terms and tax without effects',async()=>{
    const before=await counts();
    for(const[path,body,who]of [
      [`admin/seasons/${randomUUID()}/reward-fund/estimate`,{platformRevenueOverride:'999999'},finance],
      [`admin/seasons/${randomUUID()}/grant-rewards`,{},finance],
      ['admin/events/evaluate-progress',{userId:player.id,sourceId:randomUUID(),capability:'MATCH_WON',delta:999},event],
      [`events/${randomUUID()}/rewards/${randomUUID()}/claim`,{},player],
      ['admin/compliance/tax-assessment',{grossAmount:'0',userId:player.id},finance],
    ]){const r=await post(path,body,who);assert.equal(r.status,422,path);assert.equal(r.body.error.code,'CANONICAL_SOURCE_REQUIRED');}
    assert.equal((await post('admin/compliance/queue-terms',{entryFeeV:'0',prizeTotalV:'999999'},finance)).status,403,'Terms publication additionally requires TOURNAMENT_OPERATIONS');
    assert.deepEqual(await counts(),before);
  });
  await run('payout/webhook ignore fake provider configs, DOB, statuses and signed old test secrets',async()=>{
    const before=await counts(),previous=process.env.PAYMENT_WEBHOOK_SECRET;process.env.PAYMENT_WEBHOOK_SECRET='fixture-secret-not-provider';
    try{
      const payout=await post('admin/compliance/payouts',{userId:player.id,birthDate:'1990-01-01',amount:'1',providerName:'fake',idempotencyKey:randomUUID()},finance);
      assert.equal(payout.status,503);assert.equal(payout.body.error.code,'PAYMENT_PROVIDER_NOT_CONFIGURED');
      const raw='{ "providerTxId": "fake", "status": "COMPLETED" }';
      const signature=createHmac('sha256',process.env.PAYMENT_WEBHOOK_SECRET).update(raw).digest('hex');
      const provider=app.get(PaymentProviderService),original=provider.handleWebhook.bind(provider);let observed;
      provider.handleWebhook=(bytes,sig)=>{observed=bytes;return original(bytes,sig);};
      let r;try{r=await http.post('/api/v1/compliance/webhooks/payment').set('Content-Type','application/json').set('x-provider-signature',signature).send(raw);}finally{provider.handleWebhook=original;}
      assert.ok(Buffer.isBuffer(observed));assert.equal(observed.toString('utf8'),raw,'Preserve original signed bytes, not JSON.stringify(body)');
      assert.equal(r.status,503);assert.equal(r.body.error.code,'PAYMENT_PROVIDER_NOT_CONFIGURED');
      assert.deepEqual(await counts(),before);
    }finally{if(previous===undefined)delete process.env.PAYMENT_WEBHOOK_SECRET;else process.env.PAYMENT_WEBHOOK_SECRET=previous;}
  });
  await run('staff revocation and expired MFA invalidate replay too',async()=>{
    const key=randomUUID(),body=template();assert.equal((await post('admin/events/templates',body,event,key)).status,201);
    await owner.query("UPDATE identity.local_staff_session SET verified_until=clock_timestamp()-interval '1 minute' WHERE session_id IN (SELECT id FROM identity.session WHERE user_id=$1)",[event.id]);
    assert.equal((await post('admin/events/templates',body,event,key)).status,403);
    await owner.query('UPDATE identity.local_staff SET revoked_at=clock_timestamp() WHERE user_id=$1',[finance.id]);
    assert.equal((await get('admin/compliance/gates',finance)).status,403);
    assert.equal((await post('admin/compliance/payouts',{},finance)).status,403);
  });
});
