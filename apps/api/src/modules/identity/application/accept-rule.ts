import { ApplicationError } from '../../../shared/errors/application-error.js';
import type { RuleType } from '../domain/rule-acceptance.js';

export interface Acceptance { id: string; ruleType: RuleType; ruleVersion: string; contentHash: string; acceptedAt: Date; }
export interface AcceptanceInput { actorId: string; correlationId: string; ruleType: RuleType; ruleVersion: string; contentHash: string; }
export interface RuleAcceptancePorts {
  lockActor(actorId: string): Promise<{ status: string; version: string } | undefined>;
  lockRule(type: RuleType): Promise<void>;
  currentRule(type: RuleType, now: Date): Promise<{ version: string; contentHash: string; required: boolean } | undefined>;
  findAcceptance(input: AcceptanceInput): Promise<Acceptance | undefined>;
  insertAcceptance(actorId: string, acceptance: Acceptance): Promise<void>;
  incrementVersion(actorId: string): Promise<string>;
  appendEffects(input: AcceptanceInput, acceptance: Acceptance, version: string): Promise<void>;
}
export interface RuleAcceptanceUnitOfWork {
  run<T>(work: (ports: RuleAcceptancePorts) => Promise<T>): Promise<T>;
}

export class AcceptRuleVersion {
  constructor(private readonly unit: RuleAcceptanceUnitOfWork,
    private readonly clock: { now(): Date }, private readonly ids: { newId(): string }) {}

  execute(input: AcceptanceInput): Promise<Acceptance> {
    return this.unit.run(async (ports) => {
      const actor = await ports.lockActor(input.actorId);
      if (!actor) throw new Error('Authenticated actor does not exist');
      if (actor.status === 'PERMANENTLY_BANNED') throw new ApplicationError('ACCOUNT_BANNED');
      if (actor.status === 'TEMPORARILY_SUSPENDED') throw new ApplicationError('ACCOUNT_SUSPENDED');
      await ports.lockRule(input.ruleType);
      const now = this.clock.now();
      if (!Number.isFinite(now.getTime())) throw new TypeError('Invalid application clock');
      const rule = await ports.currentRule(input.ruleType, now);
      if (!rule?.required || rule.version !== input.ruleVersion || rule.contentHash !== input.contentHash) {
        throw new ApplicationError('REQUIRED_RULE_NOT_ACCEPTED');
      }
      const existing = await ports.findAcceptance(input);
      if (existing) return existing;
      const acceptance: Acceptance = { id: this.ids.newId(), ruleType: input.ruleType, ruleVersion: input.ruleVersion, contentHash: input.contentHash, acceptedAt: now };
      await ports.insertAcceptance(input.actorId, acceptance);
      const version = await ports.incrementVersion(input.actorId);
      await ports.appendEffects(input, acceptance, version);
      return acceptance;
    });
  }
}
