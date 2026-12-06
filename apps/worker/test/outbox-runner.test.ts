import assert from 'node:assert/strict';
import test from 'node:test';
import { OutboxRunner } from '../src/outbox/outbox-runner.js';
import { OutboxLifecycleService } from '../src/outbox/outbox-lifecycle.service.js';

test('idle runner waits and shuts down without busy polling', async () => {
  const abort = new AbortController();
  const waits: number[] = [];
  const runner = new OutboxRunner({ dispatchOne: async () => false }, async (wait) => { waits.push(wait); abort.abort(); });
  await runner.run(abort.signal);
  assert.deepEqual(waits, [250]);
  assert.deepEqual(runner.metrics, { delivered: 0, failures: 0, idle: 1 });
});
test('transport errors back off and reset after successful delivery', async () => {
  const abort = new AbortController();
  const waits: number[] = [];
  let calls = 0;
  const runner = new OutboxRunner({ dispatchOne: async () => {
    calls++;
    if (calls === 3) return true;
    throw new Error('private transport details');
  } }, async (wait) => { waits.push(wait); if (calls === 4) abort.abort(); });
  await runner.run(abort.signal);
  assert.deepEqual(waits, [500, 1000, 500]);
  assert.equal(runner.metrics.delivered, 1);
  assert.equal(runner.metrics.failures, 3);
});
test('shutdown drains a transaction in flight without starting another', async () => {
  const abort = new AbortController();
  let calls = 0;
  const runner = new OutboxRunner({ dispatchOne: async () => { calls++; abort.abort(); return true; } });
  await runner.run(abort.signal);
  assert.equal(calls, 1);
  assert.equal(runner.metrics.delivered, 1);
});
test('unconfigured lifecycle is explicitly disabled, not a fake publisher', async () => {
  const lifecycle = new OutboxLifecycleService();
  lifecycle.onApplicationBootstrap();
  assert.equal(lifecycle.snapshot().configured, false);
  await lifecycle.beforeApplicationShutdown();
});
