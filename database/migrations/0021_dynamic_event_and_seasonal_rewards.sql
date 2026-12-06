-- 0021: Dynamic Event Engine & Seasonal Prestige / Reward Entitlements

-- 1. Expand ledger transaction purpose to support seasonal reward payouts
ALTER TABLE wallet.ledger_transaction DROP CONSTRAINT IF EXISTS ledger_transaction_purpose_check;
ALTER TABLE wallet.ledger_transaction ADD CONSTRAINT ledger_transaction_purpose_check
  CHECK (purpose IN (
    'SANDBOX_TEST_FUNDING',
    'SANDBOX_INTERNAL_MOVEMENT',
    'TOURNAMENT_CAPTURE',
    'TOURNAMENT_SETTLEMENT',
    'SEASON_REWARD_PAYOUT'
  ));

-- 2. Season Reward Fund (20% Eligible Net Platform Revenue after settlement)
CREATE TABLE wallet.season_reward_fund (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL UNIQUE REFERENCES engagement.season(id) ON DELETE CASCADE,
  eligible_net_platform_revenue BIGINT NOT NULL DEFAULT 0 CHECK (eligible_net_platform_revenue >= 0),
  fund_rate_bp INTEGER NOT NULL DEFAULT 2000 CHECK (fund_rate_bp BETWEEN 0 AND 10000),
  total_fund_amount BIGINT NOT NULL DEFAULT 0 CHECK (total_fund_amount >= 0),
  status TEXT NOT NULL DEFAULT 'ESTIMATED' CHECK (status IN ('ESTIMATED', 'RECONCILED', 'ALLOCATED', 'PAID')),
  allocated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- 3. Seasonal Reward Entitlement (Top 1=50%, Top 2=30%, Top 3=20% per rewarded leaderboard)
CREATE TABLE wallet.seasonal_reward_entitlement (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES engagement.season(id) ON DELETE CASCADE,
  leaderboard_id UUID NOT NULL REFERENCES engagement.leaderboard_definition(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  rank INTEGER NOT NULL CHECK (rank BETWEEN 1 AND 3),
  percentage_share INTEGER NOT NULL CHECK (percentage_share IN (50, 30, 20)),
  amount BIGINT NOT NULL CHECK (amount >= 0),
  status TEXT NOT NULL DEFAULT 'ENTITLED' CHECK (status IN ('ENTITLED', 'TAX_ASSESSED', 'PAID', 'FORFEITED')),
  ledger_transaction_id UUID REFERENCES wallet.ledger_transaction(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (season_id, leaderboard_id, rank, user_id)
);

CREATE INDEX idx_seasonal_reward_user ON wallet.seasonal_reward_entitlement(user_id);

-- 4. Seasonal Prestige Frame Grant (Non-purchasable, active during subsequent season)
CREATE TABLE engagement.seasonal_frame_grant (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES engagement.season(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  rank INTEGER NOT NULL CHECK (rank BETWEEN 1 AND 3),
  frame_key TEXT NOT NULL,
  valid_until TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'REVOKED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (season_id, user_id, rank)
);

CREATE INDEX idx_seasonal_frame_user ON engagement.seasonal_frame_grant(user_id, status);

-- 5. Seasonal Title Grant (Leaderboard title + rank identity)
CREATE TABLE engagement.seasonal_title_grant (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES engagement.season(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  leaderboard_id UUID NOT NULL REFERENCES engagement.leaderboard_definition(id) ON DELETE CASCADE,
  rank INTEGER NOT NULL CHECK (rank BETWEEN 1 AND 3),
  title_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (season_id, leaderboard_id, user_id)
);

CREATE INDEX idx_seasonal_title_user ON engagement.seasonal_title_grant(user_id);

-- 6. Legacy Badge Grant (Permanent historical achievement)
CREATE TABLE engagement.legacy_badge_grant (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES engagement.season(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  badge_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_permanent BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (season_id, user_id, badge_key)
);

CREATE INDEX idx_legacy_badge_user ON engagement.legacy_badge_grant(user_id);

-- 7. Event Template (Reusable composition formulas)
CREATE TABLE engagement.event_template (
  id UUID PRIMARY KEY,
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9_-]{3,64}$'),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 128),
  description TEXT,
  category TEXT NOT NULL CHECK (category IN ('SEASONAL', 'WEEKEND', 'SPECIAL_TOURNAMENT', 'COMMUNITY', 'ONBOARDING')),
  default_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- 8. Event Campaign (Concrete scheduled run)
CREATE TABLE engagement.event_campaign (
  id UUID PRIMARY KEY,
  template_id UUID REFERENCES engagement.event_template(id),
  season_id UUID REFERENCES engagement.season(id),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9_-]{3,64}$'),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 128),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN (
    'DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'ENDED', 'CANCELLED', 'ARCHIVED'
  )),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (starts_at < ends_at)
);

CREATE INDEX idx_event_campaign_active ON engagement.event_campaign(status, starts_at, ends_at);

-- 9. Event Definition Version (Material competitive rules immutable once published)
CREATE TABLE engagement.event_definition_version (
  id UUID PRIMARY KEY,
  campaign_id UUID NOT NULL REFERENCES engagement.event_campaign(id) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK (version >= 1),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  rules_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  published_at TIMESTAMPTZ,
  UNIQUE (campaign_id, version)
);

-- 10. Event Objective (Whitelisted capabilities + typed parameters)
CREATE TABLE engagement.event_objective (
  id UUID PRIMARY KEY,
  campaign_id UUID NOT NULL REFERENCES engagement.event_campaign(id) ON DELETE CASCADE,
  capability TEXT NOT NULL CHECK (capability IN (
    'TOURNAMENT_COMPLETED', 'TOURNAMENT_WON', 'TOURNAMENT_PLACEMENT',
    'MATCH_WON', 'CHECK_IN', 'WIN_STREAK'
  )),
  target_count INTEGER NOT NULL CHECK (target_count >= 1),
  parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- 11. Event Progress (Subject / objective progress tracking with deduplication)
CREATE TABLE engagement.event_progress (
  id UUID PRIMARY KEY,
  campaign_id UUID NOT NULL REFERENCES engagement.event_campaign(id) ON DELETE CASCADE,
  objective_id UUID NOT NULL REFERENCES engagement.event_objective(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  current_count INTEGER NOT NULL DEFAULT 0 CHECK (current_count >= 0),
  target_count INTEGER NOT NULL CHECK (target_count >= 1),
  completed BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMPTZ,
  last_source_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (campaign_id, objective_id, user_id)
);

CREATE INDEX idx_event_progress_user ON engagement.event_progress(campaign_id, user_id);

-- 12. Event Reward (Typed reward definitions)
CREATE TABLE engagement.event_reward (
  id UUID PRIMARY KEY,
  campaign_id UUID NOT NULL REFERENCES engagement.event_campaign(id) ON DELETE CASCADE,
  reward_type TEXT NOT NULL CHECK (reward_type IN (
    'EVENT_POINTS', 'SEASON_POINTS', 'V_TOKEN', 'TITLE', 'BADGE', 'TICKET'
  )),
  reward_value INTEGER NOT NULL CHECK (reward_value > 0),
  cosmetic_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- 13. Event Reward Claim (Claim records preventing duplicate claims)
CREATE TABLE engagement.event_reward_claim (
  id UUID PRIMARY KEY,
  campaign_id UUID NOT NULL REFERENCES engagement.event_campaign(id) ON DELETE CASCADE,
  reward_id UUID NOT NULL REFERENCES engagement.event_reward(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  status TEXT NOT NULL DEFAULT 'CLAIMED' CHECK (status IN ('PENDING', 'CLAIMED', 'REVOKED')),
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (campaign_id, reward_id, user_id)
);

-- Grants for tournament_runtime role
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT USAGE ON SCHEMA engagement, wallet TO tournament_runtime;
    GRANT SELECT, INSERT, UPDATE ON
      wallet.season_reward_fund,
      wallet.seasonal_reward_entitlement,
      engagement.seasonal_frame_grant,
      engagement.seasonal_title_grant,
      engagement.legacy_badge_grant,
      engagement.event_template,
      engagement.event_campaign,
      engagement.event_definition_version,
      engagement.event_objective,
      engagement.event_progress,
      engagement.event_reward,
      engagement.event_reward_claim
    TO tournament_runtime;
  END IF;
END $$;
