import assert from 'node:assert/strict';
import test from 'node:test';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { ReadinessService } from '../src/modules/health/presentation/readiness.controller.js';
import { readinessStatus } from '../src/infrastructure/health/dependency-readiness.js';

test('core readiness degrades Redis but rejects failed PostgreSQL', async () => {
  const ok = async () => {};
  const failed = async () => { throw new Error('private DSN'); };
  assert.deepEqual(await readinessStatus({ postgres: ok, redis: failed }), { ready: true, postgres: 'ok', redis: 'degraded' });
  assert.equal((await readinessStatus({ postgres: failed, redis: ok })).ready, false);
});
test('live is independent and readiness sanitizes failure with 503', async (context) => {
  let fail = false;
  let checks = 0;
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ReadinessService).useValue({ check: async () => {
      checks++;
      if (fail) throw new Error('postgresql://private');
      return { ready: true, postgres: 'ok', redis: 'degraded' };
    } }).compile();
  const app = module.createNestApplication();
  app.setGlobalPrefix('api/v1');
  await app.init();
  context.after(() => app.close());
  const live = await request(app.getHttpServer()).get('/api/v1/live');
  assert.equal(live.status, 200);
  assert.equal(checks, 0);
  const ready = await request(app.getHttpServer()).get('/api/v1/ready');
  assert.equal(ready.status, 200);
  assert.equal(ready.body.data.redis, 'degraded');
  fail = true;
  const unavailable = await request(app.getHttpServer()).get('/api/v1/ready');
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.body.success, false);
  assert.equal(unavailable.body.error.code, 'HTTP_ERROR');
  assert.equal(unavailable.body.error.details.postgres, 'unavailable');
  assert.equal(JSON.stringify(unavailable.body).includes('private'), false);
  assert.match(unavailable.body.meta.request_id, /^[0-9a-f-]{36}$/);
});
