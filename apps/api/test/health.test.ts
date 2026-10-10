import assert from 'node:assert/strict';
import test from 'node:test';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';

test('GET /api/v1/health returns service health and request id', async (context) => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app: INestApplication = moduleRef.createNestApplication();
  app.setGlobalPrefix('api/v1');
  await app.init();
  context.after(() => app.close());

  const response = await request(app.getHttpServer())
    .get('/api/v1/health')
    .set('x-request-id', 'health-test-request');

  assert.equal(response.status, 200);
  assert.equal(response.headers['x-request-id'], 'health-test-request');
  assert.deepEqual(response.body, {
    status: 'ok',
    service: 'api',
    version: '0.1.0',
  });
});

