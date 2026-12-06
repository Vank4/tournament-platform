import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import {ForbiddenException} from '@nestjs/common';
import {isolateAuthBoundary} from './fixtures/isolated-auth-boundary.js';
import {AppModule} from '../src/app.module.js';
import {HttpExceptionFilter} from '../src/shared/errors/http-exception.filter.js';
import {TournamentSettlementService} from '../src/modules/tournament/infrastructure/tournament-settlement.service.js';

test('CCR042 legacy cash commands reject before any business SQL, including system entry points',async()=>{
 let queries=0,checks=0;
 const tx={query:async()=>{queries++;throw new Error('Legacy financial SQL must not run');}};
 const auth={withStaffActor:async(_a:string,cap:string,work:any)=>{assert.equal(cap,'FINANCE');return work(tx,randomUUID(),{},randomUUID());},requireStaffWithin:async(_tx:any,_a:string,_s:string,cap:string)=>{assert.equal(cap,'TOURNAMENT_OPERATIONS');checks++;}};
 const service=new TournamentSettlementService(auth as any),id=randomUUID();
 for(const command of [()=>service.captureTournamentRevenue('token',id),()=>service.finalizeTournamentSettlement('token',id),()=>service.captureRevenueAsSystem(id),()=>service.finalizeSettlementAsSystem(id)])await assert.rejects(command,{code:'FINANCIAL_FINALITY_REQUIRED'});
 assert.equal(queries,0);assert.equal(checks,2);
});
test('CCR042 private legacy summaries require both capabilities before reading recipients',async()=>{
 let queries=0;
 const service=new TournamentSettlementService({withStaffActor:async(_a:string,cap:string,work:any)=>{assert.equal(cap,'FINANCE');return work({query:async()=>{queries++;}},randomUUID(),{},randomUUID());},requireStaffWithin:async()=>{throw new ForbiddenException();}} as any);
 for(const command of [()=>service.getTournamentFundSummary('token',randomUUID()),()=>service.reconcileTournamentFund('token',randomUUID())])await assert.rejects(command,{status:403});
 assert.equal(queries,0);
});
test('CCR042 missing FINANCE authority cannot reach cash gate or private summary',async()=>{
 const service=new TournamentSettlementService({withStaffActor:async()=>{throw new ForbiddenException();}} as any);
 await assert.rejects(service.captureTournamentRevenue('player',randomUUID()),{status:403});
 await assert.rejects(service.getTournamentFundSummary('player',randomUUID()),{status:403});
});
test('Tournament Settlement HTTP endpoints require authentication and handle requests', async (context) => {
  const previousAuth = process.env.AUTH_LOCAL_ENABLED;
  const previousKey = process.env.AUTH_LOCAL_SIGNING_KEY;
  const previousEnv = process.env.NODE_ENV;

  try {
    process.env.AUTH_LOCAL_ENABLED = 'true';
    process.env.AUTH_LOCAL_SIGNING_KEY = 'a'.repeat(64);
    process.env.NODE_ENV = 'development';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    isolateAuthBoundary(moduleRef);
    const app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    context.after(() => app.close());

    const server = app.getHttpServer();
    const instanceId = randomUUID();

    // 1. Capture revenue without auth -> 401
    const resCapture = await request(server)
      .post(`/api/v1/admin/tournaments/instances/${instanceId}/capture-revenue`)
      .send({});
    assert.equal(resCapture.status, 401);

    // 2. Finalize settlement without auth -> 401
    const resFinalize = await request(server)
      .post(`/api/v1/admin/tournaments/instances/${instanceId}/finalize-settlement`)
      .send({});
    assert.equal(resFinalize.status, 401);

    // 3. Settlement summary without auth -> 401
    const resSummary = await request(server)
      .get(`/api/v1/tournaments/instances/${instanceId}/settlement-summary`);
    assert.equal(resSummary.status, 401);

    // 4. Reconcile fund without auth -> 401
    const resReconcile = await request(server)
      .get(`/api/v1/admin/tournaments/instances/${instanceId}/reconcile-fund`);
    assert.equal(resReconcile.status, 401);
  } finally {
    if (previousAuth === undefined) delete process.env.AUTH_LOCAL_ENABLED;
    else process.env.AUTH_LOCAL_ENABLED = previousAuth;
    if (previousKey === undefined) delete process.env.AUTH_LOCAL_SIGNING_KEY;
    else process.env.AUTH_LOCAL_SIGNING_KEY = previousKey;
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});

