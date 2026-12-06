import assert from 'node:assert/strict';
import test from 'node:test';
import { AcceptRuleVersion, type RuleAcceptancePorts, type RuleAcceptanceUnitOfWork } from '../src/modules/identity/application/accept-rule.js';

const input = { actorId: 'actor', correlationId: 'correlation', ruleType: 'COMMUNITY_RULES' as const, ruleVersion: '1', contentHash: 'a'.repeat(64) };
function fixture(status = 'ACTIVE', version = '1') {
  const calls: string[] = [];
  const ports: RuleAcceptancePorts = {
    lockActor: async () => ({ status, version: '1' }),
    lockRule: async () => { calls.push('lock'); },
    currentRule: async () => ({ version, contentHash: input.contentHash, required: true }),
    findAcceptance: async () => undefined,
    insertAcceptance: async () => { calls.push('acceptance'); },
    incrementVersion: async () => { calls.push('version'); return '2'; },
    appendEffects: async () => { calls.push('effects'); },
  };
  const unit: RuleAcceptanceUnitOfWork = { run: (work) => work(ports) };
  const now = new Date('2026-10-13T00:00:00Z');
  return { calls, ports, now, handler: new AcceptRuleVersion(unit, { now: () => now }, { newId: () => 'generated-id' }) };
}
test('rule acceptance uses server clock and commits effects after version increment', async () => {
  const f = fixture();
  const result = await f.handler.execute(input);
  assert.equal(result.acceptedAt, f.now);
  assert.equal(result.id, 'generated-id');
  assert.deepEqual(f.calls, ['lock', 'acceptance', 'version', 'effects']);
});
test('banned and suspended actors cannot accept rules', async () => {
  for (const [status, code] of [['PERMANENTLY_BANNED', 'ACCOUNT_BANNED'], ['TEMPORARILY_SUSPENDED', 'ACCOUNT_SUSPENDED']]) {
    const f = fixture(status);
    await assert.rejects(f.handler.execute(input), { code });
    assert.deepEqual(f.calls, []);
  }
});
test('stale current version rejects without writes', async () => {
  const f = fixture('ACTIVE', '2');
  await assert.rejects(f.handler.execute(input), { code: 'REQUIRED_RULE_NOT_ACCEPTED' });
  assert.deepEqual(f.calls, ['lock']);
});
test('retry returns original immutable acceptance without another effect', async () => {
  const f = fixture();
  const original = { id: 'old', ruleType: input.ruleType, ruleVersion: '1', contentHash: input.contentHash, acceptedAt: new Date('2026-10-12T00:00:00Z') };
  f.ports.findAcceptance = async () => original;
  assert.equal(await f.handler.execute(input), original);
  assert.deepEqual(f.calls, ['lock']);
});
