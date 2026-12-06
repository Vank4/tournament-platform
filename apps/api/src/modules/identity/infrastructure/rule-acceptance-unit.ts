import type { FoundationStore, Transaction } from '../../../infrastructure/persistence/foundation-store.js';
import type { Acceptance, RuleAcceptancePorts, RuleAcceptanceUnitOfWork } from '../application/accept-rule.js';

export class PostgresRuleAcceptanceUnit implements RuleAcceptanceUnitOfWork {
  constructor(private readonly store: FoundationStore, private readonly ids: { newId(): string }) {}
  run<T>(work: (ports: RuleAcceptancePorts) => Promise<T>): Promise<T> {
    return this.store.transaction((tx) => work(this.ports(tx)));
  }
  within<T>(tx: Transaction, work: (ports: RuleAcceptancePorts) => Promise<T>): Promise<T> {
    return work(this.ports(tx));
  }
  private ports(tx: Transaction): RuleAcceptancePorts {
    return {
      lockActor: async (id) => (await tx.query<{ status: string; version: string }>('SELECT status,version FROM identity.user_account WHERE id=$1 FOR UPDATE', [id])).rows[0],
      lockRule: async (type) => { await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('identity-rule:' || $1::text,0))", [type]); },
      currentRule: async (type, now) => {
        const row = (await tx.query<{ version: string; content_hash: string; required: boolean }>(
          'SELECT version,content_hash,required FROM identity.rule_document WHERE rule_type=$1 AND effective_from <= $2 ORDER BY effective_from DESC LIMIT 1', [type, now])).rows[0];
        return row && { version: row.version, contentHash: row.content_hash, required: row.required };
      },
      findAcceptance: async (input) => {
        const row = (await tx.query<{ id: string; accepted_at: Date }>('SELECT id,accepted_at FROM identity.rule_acceptance WHERE user_id=$1 AND rule_type=$2 AND rule_version=$3', [input.actorId, input.ruleType, input.ruleVersion])).rows[0];
        return row && { id: row.id, ruleType: input.ruleType, ruleVersion: input.ruleVersion, contentHash: input.contentHash, acceptedAt: row.accepted_at };
      },
      insertAcceptance: async (actorId, a) => { await tx.query('INSERT INTO identity.rule_acceptance(id,user_id,rule_type,rule_version,content_hash,accepted_at) VALUES($1,$2,$3,$4,$5,$6)', [a.id, actorId, a.ruleType, a.ruleVersion, a.contentHash, a.acceptedAt]); },
      incrementVersion: async (id) => {
        const row = (await tx.query<{ version: string }>('UPDATE identity.user_account SET version=version+1 WHERE id=$1 RETURNING version', [id])).rows[0];
        if (!row) throw new Error('Actor version update failed');
        return row.version;
      },
      appendEffects: async (input, a: Acceptance, version) => {
        const metadata = { rule_type: a.ruleType, rule_version: a.ruleVersion, content_hash: a.contentHash, accepted_at: a.acceptedAt.toISOString() };
        await this.store.appendAudit(tx, { id: this.ids.newId(), actorId: input.actorId, action: 'AcceptRuleVersion', resourceType: 'USER', resourceId: input.actorId, correlationId: input.correlationId, metadata });
        await this.store.appendOutbox(tx, { eventId: this.ids.newId(), eventType: 'RULE_ACCEPTED', eventVersion: 1, aggregateType: 'USER', aggregateId: input.actorId, aggregateVersion: version, correlationId: input.correlationId, occurredAt: a.acceptedAt.toISOString(), payload: metadata });
      },
    };
  }
}
