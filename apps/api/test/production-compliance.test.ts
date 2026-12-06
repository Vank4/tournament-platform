import assert from 'node:assert/strict';
import {isolateAuthBoundary} from './fixtures/isolated-auth-boundary.js';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {ForbiddenException} from '@nestjs/common';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import {AppModule} from '../src/app.module.js';
import {HttpExceptionFilter} from '../src/shared/errors/http-exception.filter.js';
import {ComplianceService} from '../src/modules/compliance/infrastructure/compliance.service.js';
import {TaxAssessmentService} from '../src/modules/compliance/infrastructure/tax-assessment.service.js';
import {PaymentProviderService} from '../src/modules/compliance/infrastructure/payment-provider.service.js';

function fixture(allowed=true){
  let queries=0,audits=0;const capabilities:string[]=[];
  const tx={query:async()=>{queries++;return {rows:[],rowCount:0};}};
  const store={appendAudit:async()=>{audits++;},executeOnceWithin:async(_tx:any,_scope:any,work:any)=>work()};
  const auth:any={
    withSessionActor:async(_header:any,work:any)=>work(tx,'fixture',store,'sid'),
    withStaffActor:async(_header:any,cap:string,work:any)=>{capabilities.push(cap);if(!allowed)throw new ForbiddenException();return work(tx,'fixture',store,'sid');},
  };
  return {auth,tx,capabilities,get queries(){return queries;},get audits(){return audits;}};
}
const code=(expected:string)=>(error:any)=>error.code===expected;

test('Compliance launch always fails closed despite empty/spoofed green database gates',async()=>{
  const f=fixture(),service=new ComplianceService(f.auth);
  const checklist=await service.evaluateLaunchGates('Bearer fixture');
  assert.equal(checklist.canLaunchRealMoney,false);
  assert.ok(checklist.unmetGates.includes('REAL_MONEY_ENTRY'));
  assert.ok(checklist.unmetGates.includes('REAL_MONEY_PAYOUT'));
  for(const capability of ['ENTRY','PAYOUT'] as const)await assert.rejects(()=>service.assertRealMoneyEnabled(f.tx,capability),code('REAL_MONEY_CAPABILITY_DISABLED'));
  const before=f.queries;
  for(const gateKey of ['REAL_MONEY_ENTRY','REAL_MONEY_PAYOUT'] as const)await assert.rejects(()=>service.updateGate('Bearer fixture',{gateKey,isEnabled:true,evidenceReference:'not-provider-proof'},randomUUID()),code('REAL_MONEY_CAPABILITY_DISABLED'));
  assert.equal(f.queries,before);assert.equal(f.audits,0);
});

test('Compliance rejects ordinary sessions at service boundary before reading private data or writing',async()=>{
  const f=fixture(false),service=new ComplianceService(f.auth),tax=new TaxAssessmentService(f.auth),provider=new PaymentProviderService(f.auth);
  for(const work of [
    ()=>service.listGates('Player'),()=>service.evaluateLaunchGates('Player'),
    ()=>service.updateGate('Player',{gateKey:'LEGAL_APPROVAL',isEnabled:false},randomUUID()),
    ()=>service.upsertPublisherProfile('Player',{} as any,randomUUID()),
    ()=>tax.getAssessmentByEntitlement('Player',randomUUID()),
    ()=>tax.calculateAndRecordAssessment('Player',{} as any),
    ()=>provider.executePayout('Player',{} as any),
  ])await assert.rejects(work,ForbiddenException);
  assert.ok(f.capabilities.every(cap=>cap==='FINANCE'));assert.equal(f.queries,0);
});

test('Compliance strict input rejects injected capabilities, unknown gates and false booleans before SQL',async()=>{
  const f=fixture(),service=new ComplianceService(f.auth);
  for(const body of [
    {gateKey:'LEGAL_APPROVAL',isEnabled:false,approvedBy:randomUUID()},
    {gateKey:'UNKNOWN',isEnabled:false},{gateKey:'LEGAL_APPROVAL',isEnabled:'true'},
    {gateKey:'LEGAL_APPROVAL',isEnabled:true,evidenceReference:' '},
  ])await assert.rejects(()=>service.updateGate('fixture',body as any,randomUUID()));
  await assert.rejects(()=>service.upsertPublisherProfile('fixture',{gameId:randomUUID(),commercialTournamentAllowed:true,brandingUsageAllowed:true,broadcastAllowed:true,publisherApprovalRequired:true,isApproved:true,policyVersion:'v2'} as any,randomUUID()));
  assert.equal(f.queries,0);assert.equal(f.audits,0);
});

test('Tax stays source-gated; QueueTerms publication is no longer owned by Compliance',async()=>{
  const f=fixture(),service=new ComplianceService(f.auth),tax=new TaxAssessmentService(f.auth);
  assert.equal('createQueueTermsSnapshot' in service,false,'Reviewed publisher belongs to Tournament, not cross-schema Compliance SQL');
  await assert.rejects(()=>tax.calculateAndRecordAssessment('fixture',{userId:randomUUID(),grossAmount:'9999',policyVersion:'client-policy'} as any),code('CANONICAL_SOURCE_REQUIRED'));
  assert.equal(f.queries,0);assert.equal(f.audits,0);
});

test('Payout and webhook cannot manufacture provider success or update records from arbitrary signatures',async()=>{
  const f=fixture(),service=new PaymentProviderService(f.auth),previous=process.env.PAYMENT_WEBHOOK_SECRET;
  process.env.PAYMENT_WEBHOOK_SECRET='old-local-test-secret';
  try{
    await assert.rejects(()=>service.executePayout('fixture',{userId:randomUUID(),entitlementId:randomUUID(),amount:'1',providerName:'fake',idempotencyKey:randomUUID(),birthDate:'1990-01-01'}),code('PAYMENT_PROVIDER_NOT_CONFIGURED'));
    for(const payload of [undefined,Buffer.from('{"status":"COMPLETED"}'),Buffer.from('not-json')])
      await assert.rejects(()=>service.handleWebhook(payload,'arbitrary-signature'),code('PAYMENT_PROVIDER_NOT_CONFIGURED'));
    assert.equal(f.queries,0);assert.equal(f.audits,0);
  }finally{if(previous===undefined)delete process.env.PAYMENT_WEBHOOK_SECRET;else process.env.PAYMENT_WEBHOOK_SECRET=previous;}
});

test('Age helper rejects malformed, future and minor dates; pure helper never proves provider verification',()=>{
  const service=new ComplianceService({} as any);
  for(const dob of [undefined,'not-date','2999-01-01','2020-01-01','2000-02-31']){
    assert.throws(()=>service.assertAgeEligibilityForPayout(dob),code('MINOR_CASHOUT_BLOCKED'));
    assert.throws(()=>service.assertAgeEligibilityForEntry(dob,1n),code('MINOR_PAID_ENTRY_BLOCKED'));
  }
  service.assertAgeEligibilityForEntry(undefined,0n);service.assertAgeEligibilityForPayout('1990-01-01');
  assert.throws(()=>service.assertSkillCompetitionCompliance({odds:2}));
});

test('Compliance HTTP reads/writes require auth and webhook is unconfigured, not simulated',async context=>{
  const previous={AUTH_LOCAL_ENABLED:process.env.AUTH_LOCAL_ENABLED,AUTH_LOCAL_SIGNING_KEY:process.env.AUTH_LOCAL_SIGNING_KEY,NODE_ENV:process.env.NODE_ENV};
  Object.assign(process.env,{AUTH_LOCAL_ENABLED:'true',AUTH_LOCAL_SIGNING_KEY:'a'.repeat(64),NODE_ENV:'test'});
  try{
    const module=await Test.createTestingModule({imports:[AppModule]}).compile();
    isolateAuthBoundary(module);
    const app=module.createNestApplication({logger:false,rawBody:true});app.setGlobalPrefix('api/v1');app.useGlobalFilters(new HttpExceptionFilter());await app.init();context.after(()=>app.close());
    const http=request(app.getHttpServer());
    assert.equal((await http.get('/api/v1/admin/compliance/gates')).status,401);
    assert.equal((await http.post('/api/v1/admin/compliance/gates').send({gateKey:'LEGAL_APPROVAL',isEnabled:false})).status,401);
    const webhook=await http.post('/api/v1/compliance/webhooks/payment').send({status:'COMPLETED',providerTxId:'fake'});
    assert.equal(webhook.status,503);assert.equal(webhook.body.error.code,'PAYMENT_PROVIDER_NOT_CONFIGURED');
    assert.equal(webhook.headers['cache-control'],'no-store');
  }finally{for(const[key,value]of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
