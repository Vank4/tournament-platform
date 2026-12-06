import assert from 'node:assert/strict';
import test from 'node:test';
import { LocalRulesService, acceptanceFields } from '../src/modules/identity/infrastructure/local-rules-service.js';
import type { LocalAuthService } from '../src/modules/identity/infrastructure/local-auth-service.js';

test('RuleAcceptance DTO rejects supplied actor/time, unknown type and malformed hashes', () => {
  const valid = { rule_type:'COMMUNITY_RULES', rule_version:'1', content_hash:'a'.repeat(64) };
  assert.deepEqual(acceptanceFields(valid), { ruleType:'COMMUNITY_RULES', ruleVersion:'1', contentHash:'a'.repeat(64) });
  for (const body of [{ ...valid,user_id:'another' }, { ...valid,accepted_at:'2020-01-01' },
    { ...valid,rule_type:'QUEUE_TERMS' }, { ...valid,content_hash:'bad' }, { ...valid,rule_version:'' }]) {
    assert.throws(() => acceptanceFields(body));
  }
});

test('rule eligibility rejects invalid scopes before invoking any work', async () => {
  const service = new LocalRulesService({ withSessionActor:() => assert.fail('invalid scope must not open transaction') } as unknown as LocalAuthService);
  await assert.rejects(service.withEligibility('Bearer local', ['INVALID' as never], async () => assert.fail()), /Unknown required rule type/);
});
