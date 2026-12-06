import assert from 'node:assert/strict';
import {isolateAuthBoundary} from './fixtures/isolated-auth-boundary.js';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {NotFoundException} from '@nestjs/common';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import {AppModule} from '../src/app.module.js';
import {HttpExceptionFilter} from '../src/shared/errors/http-exception.filter.js';
import {TournamentWindowService} from '../src/modules/tournament/infrastructure/tournament-window.service.js';

test('Window discovery never advertises admission and uses database time',async()=>{
  let query='';
  const auth={withSessionActor:async(_:unknown,fn:any)=>fn({query:async(sql:string)=>{query=sql;return {rows:[{queue_id:'q',phase:'FORMATION_OPEN',instance_id:'i',instance_no:2,slot_id:'s',format:'SINGLE_ELIMINATION'}]};}})};
  const s=new TournamentWindowService(auth as any,{} as any);
  const r=await s.getActiveQueueForSlot('Bearer token',randomUUID());
  assert.equal(r.can_register,false);assert.equal(r.instance.instance_no,2);
  assert.match(query,/clock_timestamp\(\)/);assert.match(query,/q.claimed_entries<q.max_entries/);
});
test('Window discovery does not fabricate a queue',async()=>{
  const s=new TournamentWindowService({withSessionActor:async(_:unknown,fn:any)=>fn({query:async()=>({rows:[]})})} as any,{} as any);
  await assert.rejects(s.getActiveQueueForSlot('Bearer token',randomUUID()),NotFoundException);
});
test('Legacy FILL_FIRST entry point cannot write without reviewed parent provenance',async()=>{
  let writes=0;const s=new TournamentWindowService({} as any,{} as any);
  await assert.rejects(s.spawnNextInstanceWithin({query:async()=>{writes++;}} as any,randomUUID(),16),{code:'CANONICAL_SOURCE_REQUIRED'});
  assert.equal(writes,0);
});
test('Window mutations forward session, idempotency key and correlation to canonical lifecycle',async()=>{
  const calls:unknown[][]=[],receipt={status:'APPROVED'};
  const lifecycle={evaluate:async(...args:unknown[])=>{calls.push(args);return {instances:[]};},command:async(...args:unknown[])=>{calls.push(args);return {status:200,body:receipt};}};
  const s=new TournamentWindowService({} as any,lifecycle as any),id=randomUUID(),key=randomUUID(),correlation=randomUUID();
  assert.deepEqual(await s.approveInstance('Bearer token',id,key,correlation),receipt);
  assert.deepEqual(calls[0],['Bearer token','APPROVE',id,key,correlation]);
  assert.deepEqual(await s.evaluateRegistrationWindows('Bearer token',key,correlation),{instances:[]});
  assert.deepEqual(calls[1],['Bearer token',key,correlation]);
});

test('Tournament Window HTTP endpoints validate auth headers and respond correctly', async (context) => {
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

    // 1. GET /api/v1/slots/:slotId/active-queue requires auth -> 401
    const resNoAuth = await request(server)
      .get(`/api/v1/slots/${randomUUID()}/active-queue`);
    assert.equal(resNoAuth.status, 401);

    // 2. POST /api/v1/admin/tournaments/evaluate-windows requires auth -> 401
    const resEvalNoAuth = await request(server)
      .post('/api/v1/admin/tournaments/evaluate-windows');
    assert.equal(resEvalNoAuth.status, 401);

    // 3. POST /api/v1/admin/tournaments/instances/:id/approve requires auth -> 401
    const resApproveNoAuth = await request(server)
      .post(`/api/v1/admin/tournaments/instances/${randomUUID()}/approve`);
    assert.equal(resApproveNoAuth.status, 401);
  } finally {
    if (previousAuth === undefined) delete process.env.AUTH_LOCAL_ENABLED;
    else process.env.AUTH_LOCAL_ENABLED = previousAuth;
    if (previousKey === undefined) delete process.env.AUTH_LOCAL_SIGNING_KEY;
    else process.env.AUTH_LOCAL_SIGNING_KEY = previousKey;
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});
