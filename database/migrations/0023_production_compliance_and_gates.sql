-- 0023: Production Compliance, Real-Money Capability Gates & Security Hardening

-- 1. Create compliance schema
CREATE SCHEMA IF NOT EXISTS compliance;

-- 2. Capability Gates (Server-enforced feature flags & launch evidence gates)
CREATE TABLE compliance.capability_gate (
  id UUID PRIMARY KEY,
  gate_key TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 2 AND 128),
  is_enabled BOOLEAN NOT NULL DEFAULT false,
  is_required_for_launch BOOLEAN NOT NULL DEFAULT true,
  approved_by UUID REFERENCES identity.user_account(id),
  evidence_reference TEXT,
  policy_version TEXT NOT NULL DEFAULT 'v1',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Seed baseline mandatory capability gates (all real-money capabilities OFF by default)
INSERT INTO compliance.capability_gate (id, gate_key, display_name, is_enabled, is_required_for_launch, policy_version)
VALUES
  ('c0000000-0000-0000-0000-000000000001', 'REAL_MONEY_ENTRY', 'Real-Money Tournament Entry', false, true, 'v1'),
  ('c0000000-0000-0000-0000-000000000002', 'REAL_MONEY_PAYOUT', 'Real-Money Cashout / Payouts', false, true, 'v1'),
  ('c0000000-0000-0000-0000-000000000003', 'LICENSED_PAYMENT_PROVIDER', 'Licensed Payment Provider Integration', false, true, 'v1'),
  ('c0000000-0000-0000-0000-000000000004', 'PUBLISHER_COMPLIANCE', 'Game Publisher Commercial Approval', false, true, 'v1'),
  ('c0000000-0000-0000-0000-000000000005', 'LEGAL_APPROVAL', 'Legal Review & Skill Competition Audit', false, true, 'v1'),
  ('c0000000-0000-0000-0000-000000000006', 'TAX_POLICY', 'Personal Income Tax (PIT) Policy Version', false, true, 'v1')
ON CONFLICT (gate_key) DO NOTHING;

-- 3. Tax Policy Configuration (PIT rules versioned by jurisdiction)
CREATE TABLE compliance.tax_policy (
  id UUID PRIMARY KEY,
  policy_version TEXT NOT NULL UNIQUE,
  jurisdiction TEXT NOT NULL DEFAULT 'VN',
  tax_classification TEXT NOT NULL CHECK (tax_classification IN ('ESPORTS_PRIZE', 'OPERATOR_COMMISSION', 'GENERAL_INCOME')),
  threshold_amount BIGINT NOT NULL DEFAULT 10000000 CHECK (threshold_amount >= 0),
  withholding_rate_bp INTEGER NOT NULL DEFAULT 1000 CHECK (withholding_rate_bp BETWEEN 0 AND 10000),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Seed initial Vietnam PIT 2026 baseline for Esports Prize (winnings > 10,000,000 subject to 10% withholding)
INSERT INTO compliance.tax_policy (id, policy_version, jurisdiction, tax_classification, threshold_amount, withholding_rate_bp, is_active)
VALUES
  ('c0000000-0000-0000-0000-000000000010', 'VN_PIT_2026_ESPORTS_V1', 'VN', 'ESPORTS_PRIZE', 10000000, 1000, true),
  ('c0000000-0000-0000-0000-000000000011', 'VN_PIT_2026_OPERATOR_V1', 'VN', 'OPERATOR_COMMISSION', 2000000, 1000, true)
ON CONFLICT (policy_version) DO NOTHING;

-- 4. Tax Assessment Table (Auditable pre-payout tax assessment records)
CREATE TABLE compliance.tax_assessment (
  id UUID PRIMARY KEY,
  entitlement_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  tax_rule_version TEXT NOT NULL,
  tax_classification TEXT NOT NULL,
  gross_amount BIGINT NOT NULL CHECK (gross_amount >= 0),
  taxable_amount BIGINT NOT NULL CHECK (taxable_amount >= 0),
  withholding_amount BIGINT NOT NULL CHECK (withholding_amount >= 0),
  net_payout_amount BIGINT NOT NULL CHECK (net_payout_amount >= 0),
  status TEXT NOT NULL DEFAULT 'ASSESSED' CHECK (status IN ('ASSESSED', 'SUBMITTED', 'REMITTED', 'EXEMPT')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (gross_amount = withholding_amount + net_payout_amount)
);

CREATE INDEX idx_tax_assessment_user ON compliance.tax_assessment(user_id);

-- 5. Publisher Compliance Profile (Game-level commercial/licensing approval)
CREATE TABLE compliance.publisher_compliance_profile (
  id UUID PRIMARY KEY,
  game_id UUID NOT NULL UNIQUE REFERENCES game.game(id) ON DELETE CASCADE,
  commercial_tournament_allowed BOOLEAN NOT NULL DEFAULT false,
  branding_usage_allowed BOOLEAN NOT NULL DEFAULT false,
  broadcast_allowed BOOLEAN NOT NULL DEFAULT false,
  publisher_approval_required BOOLEAN NOT NULL DEFAULT true,
  is_approved BOOLEAN NOT NULL DEFAULT false,
  policy_version TEXT NOT NULL DEFAULT 'v1',
  approval_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- 6. Payout Attempt Log (Idempotent provider execution tracking)
CREATE TABLE compliance.payout_attempt (
  id UUID PRIMARY KEY,
  entitlement_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  provider_name TEXT NOT NULL,
  provider_tx_id TEXT,
  amount BIGINT NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'INITIATED' CHECK (status IN ('INITIATED', 'PROCESSING', 'COMPLETED', 'FAILED', 'REVERSED')),
  error_reason TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_payout_attempt_user ON compliance.payout_attempt(user_id);

-- 7. Consumer Protection: Queue Terms Snapshot (Immutable pre-commitment disclosure)
CREATE TABLE tournament.queue_terms_snapshot (
  id UUID PRIMARY KEY,
  queue_id UUID NOT NULL UNIQUE REFERENCES tournament.queue(id) ON DELETE CASCADE,
  entry_fee_v BIGINT NOT NULL CHECK (entry_fee_v >= 0),
  prize_total_v BIGINT NOT NULL CHECK (prize_total_v >= 0),
  platform_fee_v BIGINT NOT NULL CHECK (platform_fee_v >= 0),
  operator_commission_v BIGINT NOT NULL CHECK (operator_commission_v >= 0),
  refund_policy TEXT NOT NULL,
  age_requirement INTEGER NOT NULL DEFAULT 18,
  tax_notice TEXT NOT NULL,
  rule_versions JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Grants for tournament_runtime role
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT USAGE ON SCHEMA compliance TO tournament_runtime;
    GRANT SELECT, INSERT, UPDATE ON
      compliance.capability_gate,
      compliance.tax_policy,
      compliance.tax_assessment,
      compliance.publisher_compliance_profile,
      compliance.payout_attempt
    TO tournament_runtime;
    GRANT SELECT, INSERT ON
      tournament.queue_terms_snapshot
    TO tournament_runtime;
  END IF;
END $$;
