import assert from 'node:assert/strict';
import test from 'node:test';
import { loadRuntimeConfig } from '../src/infrastructure/config/runtime-config.js';
import { checkDependencies } from '../src/infrastructure/health/dependency-readiness.js';

const environment = {
  DATABASE_URL: 'postgresql://local:secret@localhost:5432/tournament',
  REDIS_URL: 'redis://localhost:6379',
};
test('runtime configuration validates URLs and port', () => {
  assert.equal(loadRuntimeConfig(environment).port, 3000);
  for (const port of ['0', '65536', 'abc', '3.5', '']) {
    assert.throws(() => loadRuntimeConfig({ ...environment, API_PORT: port }), /API_PORT/);
  }
  assert.throws(() => loadRuntimeConfig({ REDIS_URL: environment.REDIS_URL }), /DATABASE_URL is required/);
  assert.throws(() => loadRuntimeConfig({ ...environment, REDIS_URL: 'https://localhost' }), /REDIS_URL/);
  assert.throws(() => loadRuntimeConfig({ ...environment, DATABASE_URL: 'secret-invalid' }), (error: unknown) => {
    assert.equal(String(error).includes('secret-invalid'), false);
    return true;
  });
});
test('readiness requires both dependencies, does not propagate private errors', async () => {
  const ok = async () => {};
  const failed = async () => { throw new Error('private connection details'); };
  assert.equal(await checkDependencies({ postgres: ok, redis: ok }), true);
  assert.equal(await checkDependencies({ postgres: failed, redis: ok }), false);
  assert.equal(await checkDependencies({ postgres: ok, redis: failed }), false);
  assert.equal(await checkDependencies({ postgres: failed, redis: failed }), false);
});
