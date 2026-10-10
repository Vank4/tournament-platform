import assert from 'node:assert/strict';
import test from 'node:test';
import { Test } from '@nestjs/testing';
import { RealtimeModule } from '../src/realtime.module.js';

test('realtime module compiles', async () => {
  const moduleRef = await Test.createTestingModule({ imports: [RealtimeModule] }).compile();
  assert.ok(moduleRef);
  await moduleRef.close();
});

