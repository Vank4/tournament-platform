import assert from 'node:assert/strict';
import test from 'node:test';
import { canonicalEmail } from '../src/modules/identity/domain/canonical-email.js';
import { assertRequiredRules, type RuleVersion } from '../src/modules/identity/domain/rule-acceptance.js';

test('canonical email collapses Gmail/googlemail aliases only', () => {
  assert.equal(canonicalEmail(' A.B+tag@GoogleMail.com '), 'ab@gmail.com');
  assert.equal(canonicalEmail('A.B+tag@example.com'), 'a.b+tag@example.com');
  assert.equal(canonicalEmail('AB@gmail.com'), canonicalEmail('a.b+second@gmail.com'));
});
test('invalid email is rejected without reflecting sensitive input', () => {
  for (const email of ['a@@example.com', '+tag@gmail.com', 'a..b@example.com', 'a@x..com', 'private input']) {
    assert.throws(() => canonicalEmail(email), { message: 'Invalid email address' });
  }
});
const rule: RuleVersion = { type: 'COMMUNITY_RULES', version: '2', contentHash: 'a'.repeat(64), effectiveFrom: new Date('2026-10-13T00:00:00Z') };
const now = new Date('2026-10-13T01:00:00Z');
test('rule gate requires current version and exact immutable hash', () => {
  assert.doesNotThrow(() => assertRequiredRules([rule], [rule], ['COMMUNITY_RULES'], now));
  for (const acceptances of [[], [{ ...rule, version: '1' }], [{ ...rule, contentHash: 'b'.repeat(64) }]]) {
    assert.throws(() => assertRequiredRules([rule], acceptances, ['COMMUNITY_RULES'], now), { code: 'REQUIRED_RULE_NOT_ACCEPTED' });
  }
  assert.throws(() => assertRequiredRules([rule], [rule], ['OPERATOR_CODE_OF_CONDUCT'], now), { code: 'REQUIRED_RULE_NOT_ACCEPTED' });
});
test('future and ambiguous rule versions cannot authorize participation', () => {
  assert.throws(() => assertRequiredRules([rule], [rule], ['COMMUNITY_RULES'], new Date('2026-10-12T00:00:00Z')), { code: 'REQUIRED_RULE_NOT_ACCEPTED' });
  assert.throws(() => assertRequiredRules([rule, rule], [rule], ['COMMUNITY_RULES'], now), /Ambiguous/);
});
