import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvironment, repositoryEnvPath } from '../src/infrastructure/config/load-environment.js';

test('environment fallback points at repository root regardless of working directory', () => {
  assert.equal(repositoryEnvPath, fileURLToPath(new URL('../../../.env', import.meta.url)));
});

test('workspace-local environment takes priority without loading root secrets', () => {
  const loaded: string[] = [];
  const local = resolve('apps/api', '.env');
  loadEnvironment({ cwd: resolve('apps/api'), exists: () => true, load: (path) => { loaded.push(path); } });
  assert.deepEqual(loaded, [local]);
});

test('workspace startup falls back to repository environment', () => {
  const loaded: string[] = [];
  loadEnvironment({ cwd: resolve('apps/api'), exists: (path) => path === repositoryEnvPath, load: (path) => { loaded.push(path); } });
  assert.deepEqual(loaded, [repositoryEnvPath]);
});

test('missing environment files allow externally supplied process configuration', () => {
  loadEnvironment({ exists: () => false, load: () => assert.fail('must not load a missing file') });
});

test('root environment is loaded once and read errors are not swallowed', () => {
  const loaded: string[] = [];
  const cwd = resolve('.');
  loadEnvironment({ cwd, exists: () => true, load: (path) => { loaded.push(path); } });
  assert.deepEqual(loaded, [resolve(cwd, '.env')]);
  assert.throws(() => loadEnvironment({ exists: () => true, load: () => { throw new Error('Unable to read configuration'); } }), /Unable to read/);
});
