export type ModerationTargetType = 'USER' | 'MATCH' | 'TOURNAMENT' | 'CHAT' | 'OPERATOR_REVIEW';

export type ModerationReasonCode =
  | 'CHEATING'
  | 'MATCH_FIXING'
  | 'HARASSMENT'
  | 'SPAM'
  | 'NO_SHOW_ABUSE'
  | 'MULTI_ACCOUNT_ABUSE'
  | 'BAN_EVASION'
  | 'OPERATOR_NO_SHOW'
  | 'OPERATOR_LATE_CANCEL'
  | 'OPERATOR_BIAS'
  | 'OPERATOR_RESULT_MANIPULATION'
  | 'OPERATOR_CREDENTIAL_LEAK'
  | 'OPERATOR_ABANDONMENT'
  | 'RULE_INFRACTION'
  | 'OTHER';

export type ModerationCaseState = 'OPEN' | 'UNDER_REVIEW' | 'ACTIONED' | 'DISMISSED' | 'RESOLVED';
export type ModerationPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type ViolationSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type SanctionType =
  | 'WARNING'
  | 'FEATURE_RESTRICTION'
  | 'TOURNAMENT_SUSPENSION'
  | 'OPERATOR_SUSPENSION'
  | 'ACCOUNT_TEMP_SUSPENSION'
  | 'ACCOUNT_PERMANENT_BAN';

export type SanctionState = 'DRAFT' | 'ACTIVE' | 'APPEALED' | 'UPHELD' | 'REDUCED' | 'REVOKED' | 'EXPIRED';

export type AppealStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'UPHELD' | 'REDUCED' | 'REVOKED' | 'REJECTED';

export interface CreateReportDto {
  targetType: ModerationTargetType;
  targetId: string;
  subjectUserId?: string;
  reasonCode: ModerationReasonCode;
  details?: string;
  evidenceUrls?: string[];
}

export interface OpenModerationCaseDto {
  subjectUserId: string;
  summary: string;
  priority?: ModerationPriority;
  assignedModeratorId?: string;
  linkedReportIds?: string[];
}

export interface RecordViolationDto {
  caseId: string;
  subjectUserId: string;
  violationType: ModerationReasonCode;
  severity: ViolationSeverity;
  evidenceRefs?: any[];
  notes?: string;
}

export interface ApplySanctionDto {
  participationScope?: import('./participation-scope.js').ParticipationScope;
  caseId: string;
  violationId: string;
  subjectUserId: string;
  sanctionType: SanctionType;
  reason: string;
  durationHours?: number;
  appealWindowDays?: number;
}

export interface SubmitAppealDto {
  sanctionId: string;
  reason: string;
  evidenceUrls?: string[];
}

export interface ResolveAppealDto {
  decision: 'UPHELD' | 'REDUCED' | 'REVOKED' | 'REJECTED';
  decisionReason: string;
}
