import { BadRequestException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { LocalAuthService, fields } from './local-auth-service.js';
import type { FoundationStore, Transaction } from '../../../infrastructure/persistence/foundation-store.js';
import { PostgresRuleAcceptanceUnit } from './rule-acceptance-unit.js';
import { AcceptRuleVersion, type Acceptance } from '../application/accept-rule.js';
import { assertRequiredRules, type RuleType } from '../domain/rule-acceptance.js';
import { ApplicationError } from '../../../shared/errors/application-error.js';

export const ruleTypes: readonly RuleType[] = ['COMMUNITY_RULES','PLAYER_CODE_OF_CONDUCT','OPERATOR_CODE_OF_CONDUCT'];
export function acceptanceFields(body: unknown) {
  const v = fields(body, { rule_type:[1,64], rule_version:[1,128], content_hash:[64,64] });
  if (!ruleTypes.includes(v.rule_type as RuleType) || !/^[a-f0-9]{64}$/.test(v.content_hash!)) throw new BadRequestException();
  return { ruleType:v.rule_type as RuleType, ruleVersion:v.rule_version!, contentHash:v.content_hash! };
}
type Document = { rule_type: RuleType; rule_version: string; content_hash: string;
  effective_from: Date; required: boolean; content_ref: string; content: string | null };

@Injectable()
export class LocalRulesService {
  constructor(@Inject(LocalAuthService) private readonly auth: LocalAuthService) {}

  private async documents(tx: Transaction, now: Date, types: readonly RuleType[] = ruleTypes, requireContent = true): Promise<Document[]> {
    // Select the latest metadata first: never fall back to older readable content.
    const result = await tx.query<Document>(`SELECT d.rule_type,d.version AS rule_version,d.content_hash,
      d.effective_from,d.required,d.content_ref,c.content FROM
      (SELECT DISTINCT ON (rule_type) * FROM identity.rule_document WHERE effective_from <= $1 AND rule_type=ANY($2::text[])
       ORDER BY rule_type,effective_from DESC) d LEFT JOIN identity.rule_document_content c
      ON c.rule_type=d.rule_type AND c.rule_version=d.version AND c.content_hash=d.content_hash
      ORDER BY d.rule_type`, [now,types]);
    if (requireContent && result.rows.some((row) => row.content === null)) throw new ServiceUnavailableException('Rule content unavailable');
    return result.rows;
  }

  async list(authorization: string | undefined) {
    return this.auth.withSessionActor(authorization, async (tx) => this.documents(tx, new Date()));
  }

  async history(authorization: string | undefined) {
    return this.auth.withSessionActor(authorization, async (tx, actorId) => {
      const result = await tx.query(`SELECT rule_type,rule_version,content_hash,accepted_at
        FROM identity.rule_acceptance WHERE user_id=$1 ORDER BY accepted_at,rule_type,rule_version`, [actorId]);
      return result.rows;
    });
  }

  async accept(authorization: string | undefined, input: ReturnType<typeof acceptanceFields>, correlationId: string) {
    return this.auth.withSessionActor(authorization, async (tx, actorId, store) => {
      // Effects use this same transaction; credentials never enter Audit/Outbox.
      const adapter = new PostgresRuleAcceptanceUnit(store, { newId:randomUUID });
      const handler = new AcceptRuleVersion({ run: (work) => adapter.within(tx, async (ports) => {
        const currentRule = ports.currentRule;
        ports.currentRule = async (type, now) => {
          const rule = await currentRule(type, now);
          if (rule) {
            const content = await tx.query('SELECT 1 FROM identity.rule_document_content WHERE rule_type=$1 AND rule_version=$2 AND content_hash=$3', [type,rule.version,rule.contentHash]);
            if (!content.rowCount) throw new ServiceUnavailableException('Rule content unavailable');
          }
          return rule;
        };
        return work(ports);
      }) }, { now:() => new Date() }, { newId:randomUUID });
      const a: Acceptance = await handler.execute({ ...input, actorId, correlationId });
      return { rule_type:a.ruleType, rule_version:a.ruleVersion, content_hash:a.contentHash, accepted_at:a.acceptedAt };
    });
  }

  // Public transaction boundary for protected commands, including local GameAccount.
  // Recovery/profile/acceptance do NOT call this gate (avoids an acceptance deadlock).
  async withEligibility<T>(authorization: string | undefined, required: readonly RuleType[],
    work: (tx: Transaction, actorId: string, store: FoundationStore) => Promise<T>): Promise<T> {
    const types = [...new Set<RuleType>(['COMMUNITY_RULES', ...required])].sort();
    if (types.some((type) => !ruleTypes.includes(type))) throw new TypeError('Unknown required rule type');
    return this.auth.withSessionActor(authorization, async (tx, actorId, store) => {
      await this.auth.requireActiveActor(tx, actorId);
      await this.assertActorRulesWithin(tx,actorId,types);
      return work(tx,actorId,store);
    });
  }

  // Public Identity port for staff commands validating a locked target actor.
  async assertActorRulesWithin(tx:Transaction,actorId:string,required:readonly RuleType[]):Promise<void> {
      const types=[...new Set<RuleType>(['COMMUNITY_RULES',...required])].sort();
      if(types.some(type=>!ruleTypes.includes(type)))throw new TypeError('Unknown required rule type');
      // Publication must use this same lock; sorted ordering prevents type deadlocks.
      for (const type of types) await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('identity-rule:' || $1::text,0))", [type]);
      const now = new Date();
      const current = await this.documents(tx, now, types, false);
      const accepted = (await tx.query<{ rule_type:RuleType; rule_version:string; content_hash:string }>(
        'SELECT rule_type,rule_version,content_hash FROM identity.rule_acceptance WHERE user_id=$1', [actorId])).rows;
      for (const type of types) if (!current.some((r) => r.rule_type === type && r.required)) throw new ApplicationError('REQUIRED_RULE_NOT_ACCEPTED');
      if (current.some((r) => r.content === null)) throw new ServiceUnavailableException('Rule content unavailable');
      assertRequiredRules(current.map((r) => ({ type:r.rule_type, version:r.rule_version, contentHash:r.content_hash, effectiveFrom:r.effective_from })),
        accepted.map((r) => ({ type:r.rule_type, version:r.rule_version, contentHash:r.content_hash })), types, now);
  }
}
