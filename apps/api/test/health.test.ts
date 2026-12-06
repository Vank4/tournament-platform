import assert from 'node:assert/strict';
import test from 'node:test';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { HttpExceptionFilter } from '../src/shared/errors/http-exception.filter.js';

test('GET /api/v1/health returns service health and request id', async (context) => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app: INestApplication = moduleRef.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new HttpExceptionFilter());
  await app.init();
  context.after(() => app.close());

  const response = await request(app.getHttpServer())
    .get('/api/v1/health')
    .set('x-request-id', '11111111-1111-4111-8111-111111111111');

  assert.equal(response.status, 200);
  assert.equal(response.headers['x-request-id'], '11111111-1111-4111-8111-111111111111');
  assert.deepEqual(response.body, {
    status: 'ok',
    service: 'api',
    version: '0.1.0',
  });
  const missing = await request(app.getHttpServer())
    .get('/api/v1/missing?token=private-secret')
    .set('x-request-id', 'invalid request id')
    .set('x-correlation-id', '22222222-2222-4222-8222-222222222222');
  assert.equal(missing.status, 404);
  assert.match(String(missing.headers['x-request-id']), /^[0-9a-f-]{36}$/);
  assert.equal(missing.body.meta.correlation_id, '22222222-2222-4222-8222-222222222222');
  assert.equal(missing.body.error.code, 'HTTP_ERROR');
  assert.equal(JSON.stringify(missing.body).includes('private-secret'), false);
});

