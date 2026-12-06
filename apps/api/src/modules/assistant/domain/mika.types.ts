export type MikaLlmProvider =
  | 'LOCAL_BUILTIN'
  | 'GEMINI'
  | 'OPENAI'
  | 'ANTHROPIC'
  | 'OPENAI_COMPATIBLE';

export type MikaHonorific = 'AUTO' | 'Sếp' | 'Anh' | 'Chị';

export type MikaPermissionTier =
  | 'READ_ONLY'
  | 'DRAFT_ASSIST'
  | 'APPROVAL_GATED_EXECUTE';

export type MikaAnimationKey =
  | 'idle_blink'
  | 'run_right'
  | 'run_left'
  | 'wave_greet'
  | 'jump'
  | 'bow_shy'
  | 'sit_idle'
  | 'sit_think'
  | 'sit_happy'
  | 'look_up'
  | 'look_around';

export type MikaActionType =
  | 'NAVIGATE_TAB'
  | 'CREATE_BROADCAST'
  | 'APPROVE_DEPOSIT'
  | 'REJECT_DEPOSIT'
  | 'RECONCILE_LEDGER';

export interface MikaActionStep {
  id: string;
  label: string;
  checked: boolean;
}

export interface MikaActionProposal {
  proposalId: string;
  actionType: MikaActionType;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  steps?: MikaActionStep[];
  requiresConfirmation: boolean;
}

export interface MikaPendingTaskItem {
  id: string;
  priority: 'URGENT' | 'TODAY' | 'NORMAL';
  category: 'FINANCE_MANUAL' | 'OPERATOR' | 'MODERATION' | 'TOURNAMENT' | 'COMPLIANCE';
  title: string;
  detail: string;
  deadlineLabel: string;
  tab: string;
  selector?: string;
  isFinancialManualOnly?: boolean;
}

export interface MikaEligibleApprovalItem {
  id: string;
  type: 'OPERATOR_APPLICATION' | 'TOURNAMENT_INSTANCE' | 'COMPLIANCE_POLICY';
  title: string;
  verificationSummary: string;
  tab: string;
  selector?: string;
}

export interface MikaScheduleSlot {
  id: string;
  time: string;
  title: string;
  note: string;
  kind: 'OPS' | 'SLA' | 'CARE';
  tab?: string;
}

export interface MikaExecutiveBriefing {
  generatedAt: string;
  dateLabel: string;
  financialBoundaryNote: string;
  dailyMetrics: {
    ledgerDeltaV: string;
    auditEvents24h: number;
    processedDepositsToday: number;
    pendingDepositsCount: number;
    blockedDuplicateFtCount: number;
    eligibleNonFinancialCount: number;
    activeTournamentsCount: number;
    slaCompliancePct: number;
  };
  eligibleNonFinancial: MikaEligibleApprovalItem[];
  pendingTasks: MikaPendingTaskItem[];
  todaySchedule: MikaScheduleSlot[];
  shiftReportMarkdown: string;
}

export interface MikaPublicConfig {
  assistantName: 'Mika';
  provider: MikaLlmProvider;
  model: string;
  baseUrl: string;
  honorific: MikaHonorific;
  permissionTier: MikaPermissionTier;
  careRemindersEnabled: boolean;
  lateNightReminderEnabled: boolean;
  patrolEnabled: boolean;
  hasApiKey: boolean;
  maskedApiKey: string;
  updatedAt: string;
}

export interface MikaChatHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

export interface MikaOperationalSnapshot {
  pendingDepositsCount: number;
  recentAuditCount: number;
  activeTab: string;
  localHour: number;
}

export interface MikaChatResponse {
  reply: string;
  moodAnimation: MikaAnimationKey;
  providerUsed: MikaLlmProvider;
  modelUsed: string;
  fallbackNotice?: string;
  navigationTarget?: string;
  actionProposal?: MikaActionProposal;
  snapshot: MikaOperationalSnapshot;
}

