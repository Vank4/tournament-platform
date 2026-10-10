import assert from 'node:assert/strict';
import test from 'node:test';
import { Test } from '@nestjs/testing';
import { WorkerModule } from '../src/worker.module.js';

test('worker module compiles', async () => {
  const moduleRef = await Test.createTestingModule({ imports: [WorkerModule] }).compile();
  assert.ok(moduleRef);
  await moduleRef.close();
});

