export type CapabilityGateKey =
  | 'REAL_MONEY_ENTRY'
  | 'REAL_MONEY_PAYOUT'
  | 'LICENSED_PAYMENT_PROVIDER'
  | 'PUBLISHER_COMPLIANCE'
  | 'LEGAL_APPROVAL'
  | 'TAX_POLICY';

export interface CapabilityGateRecord {
  id: string;
  gate_key: CapabilityGateKey;
  display_name: string;
  is_enabled: boolean;
  is_required_for_launch: boolean;
  approved_by: string | null;
  evidence_reference: string | null;
  policy_version: string;
  updated_at: string;
}

export interface LaunchGateEvaluationResult {
  canLaunchRealMoney: boolean;
  unmetGates: string[];
  gates: CapabilityGateRecord[];
}

export interface UpdateCapabilityGateDto {
  gateKey: CapabilityGateKey;
  isEnabled: boolean;
  evidenceReference?: string;
  policyVersion?: string;
}

export interface PublisherComplianceProfileRecord {
  id: string;
  game_id: string;
  commercial_tournament_allowed: boolean;
  branding_usage_allowed: boolean;
  broadcast_allowed: boolean;
  publisher_approval_required: boolean;
  is_approved: boolean;
  policy_version: string;
  approval_reference: string | null;
  created_at: string;
  updated_at: string;
}

export interface UpdatePublisherProfileDto {
  gameId: string;
  commercialTournamentAllowed: boolean;
  brandingUsageAllowed: boolean;
  broadcastAllowed: boolean;
  publisherApprovalRequired: boolean;
  isApproved: boolean;
  policyVersion?: string;
  approvalReference?: string;
}

export type TaxClassification =
  | 'ESPORTS_PRIZE'
  | 'OPERATOR_COMMISSION'
  | 'GENERAL_INCOME';

export interface TaxPolicyRecord {
  id: string;
  policy_version: string;
  jurisdiction: string;
  tax_classification: TaxClassification;
  threshold_amount: string;
  withholding_rate_bp: number;
  is_active: boolean;
  created_at: string;
}

export interface TaxAssessmentRecord {
  id: string;
  entitlement_id: string;
  user_id: string;
  tax_rule_version: string;
  tax_classification: TaxClassification;
  gross_amount: string;
  taxable_amount: string;
  withholding_amount: string;
  net_payout_amount: string;
  status: 'ASSESSED' | 'SUBMITTED' | 'REMITTED' | 'EXEMPT';
  created_at: string;
}

export interface CalculateTaxAssessmentDto {
  entitlementId: string;
  userId: string;
  grossAmount: string;
  taxClassification: TaxClassification;
  policyVersion?: string;
}

export type PayoutStatus =
  | 'INITIATED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'REVERSED';

export interface PayoutAttemptRecord {
  id: string;
  entitlement_id: string;
  user_id: string;
  provider_name: string;
  provider_tx_id: string | null;
  amount: string;
  status: PayoutStatus;
  error_reason: string | null;
  idempotency_key: string;
  created_at: string;
  updated_at: string;
}

export interface ExecutePayoutDto {
  entitlementId: string;
  userId: string;
  amount: string;
  providerName: string;
  idempotencyKey: string;
  birthDate?: string; // For age check verification
}

export interface QueueTermsSnapshotRecord {
  id: string;
  queue_id: string;
  entry_fee_v: string;
  prize_total_v: string;
  platform_fee_v: string;
  operator_commission_v: string;
  refund_policy: string;
  age_requirement: number;
  tax_notice: string;
  rule_versions: Record<string, unknown>;
  created_at: string;
}

export interface CreateQueueTermsSnapshotDto {
  queueId: string;
  entryFeeV: string;
  prizeTotalV: string;
  platformFeeV: string;
  operatorCommissionV: string;
  refundPolicy: string;
  ageRequirement?: number;
  taxNotice?: string;
  ruleVersions?: Record<string, unknown>;
}
