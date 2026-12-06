import { ApplicationError } from '../../../shared/errors/application-error.js';

export type RuleType = 'COMMUNITY_RULES' | 'PLAYER_CODE_OF_CONDUCT' | 'OPERATOR_CODE_OF_CONDUCT';
export interface RuleVersion { type: RuleType; version: string; contentHash: string; effectiveFrom: Date; }
export interface AcceptedRule { type: RuleType; version: string; contentHash: string; }

// Application selects current immutable documents and injects Clock.now().
// Matching a previous acceptance must not authorize a newer effective version.
export function assertRequiredRules(current: readonly RuleVersion[], accepted: readonly AcceptedRule[], required: readonly RuleType[], now: Date): void {
  if (!Number.isFinite(now.getTime())) throw new TypeError('Invalid policy time');
  for (const type of required) {
    const rule = current.find((candidate) => candidate.type === type);
    if (!rule || !Number.isFinite(rule.effectiveFrom.getTime()) || rule.effectiveFrom > now ||
      !accepted.some((candidate) => candidate.type === type && candidate.version === rule.version && candidate.contentHash === rule.contentHash)) {
      throw new ApplicationError('REQUIRED_RULE_NOT_ACCEPTED');
    }
    if (current.filter((candidate) => candidate.type === type).length !== 1) throw new TypeError('Ambiguous current rule version');
  }
}
