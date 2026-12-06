import assert from 'node:assert/strict';
import test from 'node:test';
import type { ArgumentsHost } from '@nestjs/common';
import { ApplicationError } from '../src/shared/errors/application-error.js';
import { HttpExceptionFilter } from '../src/shared/errors/http-exception.filter.js';
import { assertRealMoneyAllowed } from '../src/shared/security/real-money-gate.js';
import { loadRuntimeConfig } from '../src/infrastructure/config/runtime-config.js';

test('typed application error maps to stable HTTP code without raw details', () => {
  let status = 0;
  let body: any;
  const response = { locals: { requestId: 'test-id' }, status(value: number) { status = value; return this; }, json(value: unknown) { body = value; } };
  const host = { switchToHttp: () => ({ getResponse: () => response }) } as unknown as ArgumentsHost;
  new HttpExceptionFilter().catch(new ApplicationError('IDEMPOTENCY_KEY_REUSED'), host);
  assert.equal(status, 409);
  assert.equal(body.error.code, 'IDEMPOTENCY_KEY_REUSED');
  new HttpExceptionFilter().catch(new Error('password=private'), host);
  assert.equal(status, 500);
  assert.equal(JSON.stringify(body).includes('private'), false);
});
test('Alpha real-money gate cannot be enabled by environment flags', () => {
  assert.throws(assertRealMoneyAllowed, { code: 'REAL_MONEY_CAPABILITY_DISABLED' });
  assert.throws(() => loadRuntimeConfig({ REAL_MONEY_ENTRY_ENABLED: 'true' }), /compliance/);
  assert.throws(() => loadRuntimeConfig({ REAL_MONEY_PAYOUT_ENABLED: '1' }), /compliance/);
});
