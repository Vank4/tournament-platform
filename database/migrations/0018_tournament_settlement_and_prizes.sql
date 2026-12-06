-- 0018: Tournament Settlement, Fund Allocations, Prize Entitlements & Operator Commission

-- 1. Expand ledger transaction purpose to support tournament settlement & capture
ALTER TABLE wallet.ledger_transaction DROP CONSTRAINT IF EXISTS ledger_transaction_purpose_check;
ALTER TABLE wallet.ledger_transaction ADD CONSTRAINT ledger_transaction_purpose_check
  CHECK (purpose IN (
    'SANDBOX_TEST_FUNDING',
    'SANDBOX_INTERNAL_MOVEMENT',
    'TOURNAMENT_CAPTURE',
    'TOURNAMENT_SETTLEMENT'
  ));

-- 2. System Clearing Account for Tournament Escrow / Clearing (if not present)
INSERT INTO wallet.wallet_account (id, account_type, currency)
VALUES ('00000000-0000-0000-0000-000000000001', 'SANDBOX_CLEARING', 'FAKE_V')
ON CONFLICT (id) DO NOTHING;

-- 3. Tournament Fund table (tracks captured revenue allocations and settlement state)
CREATE TABLE wallet.tournament_fund (
  id UUID PRIMARY KEY,
  tournament_instance_id UUID NOT NULL UNIQUE REFERENCES tournament.tournament_instance(id) ON DELETE CASCADE,
  pricing_plan_id UUID NOT NULL REFERENCES tournament.pricing_plan(id),
  gross_captured_v BIGINT NOT NULL CHECK (gross_captured_v >= 0),
  platform_fee_v BIGINT NOT NULL CHECK (platform_fee_v >= 0),
  operator_commission_v BIGINT NOT NULL CHECK (operator_commission_v >= 0),
  prize_total_v BIGINT NOT NULL CHECK (prize_total_v >= 0),
  settlement_status TEXT NOT NULL DEFAULT 'CAPTURED' CHECK (settlement_status IN ('CAPTURED', 'ALLOCATED', 'SETTLED', 'DISPUTED')),
  ledger_transaction_id UUID NOT NULL REFERENCES wallet.ledger_transaction(id),
  settlement_transaction_id UUID REFERENCES wallet.ledger_transaction(id),
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (gross_captured_v = platform_fee_v + operator_commission_v + prize_total_v)
);

-- 4. Prize Entitlement table (per eligible player / recipient, not captain-only)
CREATE TABLE wallet.prize_entitlement (
  id UUID PRIMARY KEY,
  tournament_instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id) ON DELETE CASCADE,
  competition_entry_id UUID NOT NULL REFERENCES tournament.competition_entry(id),
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  team_id UUID REFERENCES team.tournament_team(id),
  placement INTEGER NOT NULL CHECK (placement >= 1),
  amount_v BIGINT NOT NULL CHECK (amount_v > 0),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'CANCELLED', 'FORFEITED')),
  ledger_transaction_id UUID REFERENCES wallet.ledger_transaction(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  paid_at TIMESTAMPTZ,
  UNIQUE (tournament_instance_id, user_id)
);

-- 5. Operator Commission Entitlement table
CREATE TABLE wallet.operator_commission_entitlement (
  id UUID PRIMARY KEY,
  tournament_instance_id UUID NOT NULL UNIQUE REFERENCES tournament.tournament_instance(id) ON DELETE CASCADE,
  operator_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  amount_v BIGINT NOT NULL CHECK (amount_v >= 0),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'EARNED', 'PAID', 'FORFEITED')),
  ledger_transaction_id UUID REFERENCES wallet.ledger_transaction(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  paid_at TIMESTAMPTZ
);

-- 6. Indexes for settlement and reconciliation queries
CREATE INDEX idx_tournament_fund_instance ON wallet.tournament_fund(tournament_instance_id);
CREATE INDEX idx_prize_entitlement_instance ON wallet.prize_entitlement(tournament_instance_id, placement);
CREATE INDEX idx_prize_entitlement_user ON wallet.prize_entitlement(user_id);
CREATE INDEX idx_operator_commission_user ON wallet.operator_commission_entitlement(operator_user_id);

-- 7. Grant tournament_runtime permissions
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON wallet.tournament_fund TO tournament_runtime;
    GRANT SELECT, INSERT, UPDATE ON wallet.prize_entitlement TO tournament_runtime;
    GRANT SELECT, INSERT, UPDATE ON wallet.operator_commission_entitlement TO tournament_runtime;
  END IF;
END $$;
