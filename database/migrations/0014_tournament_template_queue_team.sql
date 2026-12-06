-- 0013: Tournament Templates, Pricing Plans, Schedule Slots, Queues, Teams, and Participation Holds

ALTER TABLE game.game_mode
  ADD COLUMN IF NOT EXISTS team_size INTEGER NOT NULL DEFAULT 5 CHECK (team_size BETWEEN 1 AND 10),
  ADD COLUMN IF NOT EXISTS participant_type TEXT NOT NULL DEFAULT 'TEAM' CHECK (participant_type IN ('SOLO', 'TEAM'));

-- Tournament Template
CREATE TABLE tournament.tournament_template (
  id UUID PRIMARY KEY,
  game_mode_id UUID NOT NULL REFERENCES game.game_mode(id),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9_-]{1,64}$'),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 128),
  format TEXT NOT NULL CHECK (format IN ('SINGLE_ELIMINATION', 'BATTLE_ROYALE', 'ROUND_ROBIN', 'SWISS')),
  participant_type TEXT NOT NULL CHECK (participant_type IN ('SOLO', 'TEAM')),
  required_entries INTEGER NOT NULL CHECK (required_entries >= 2),
  players_per_entry INTEGER NOT NULL CHECK (players_per_entry >= 1),
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Pricing Plan: Invariant expected_gross_v = platform_fee_v + operator_commission_v + prize_total_v
CREATE TABLE tournament.pricing_plan (
  id UUID PRIMARY KEY,
  template_id UUID NOT NULL REFERENCES tournament.tournament_template(id),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9_-]{1,64}$'),
  fee_per_player_v BIGINT NOT NULL CHECK (fee_per_player_v >= 0),
  expected_gross_v BIGINT NOT NULL CHECK (expected_gross_v >= 0),
  platform_fee_v BIGINT NOT NULL CHECK (platform_fee_v >= 0),
  operator_commission_v BIGINT NOT NULL CHECK (operator_commission_v >= 0),
  prize_total_v BIGINT NOT NULL CHECK (prize_total_v >= 0),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (expected_gross_v = platform_fee_v + operator_commission_v + prize_total_v)
);

-- Prize Rule Position
CREATE TABLE tournament.prize_rule_position (
  id UUID PRIMARY KEY,
  pricing_plan_id UUID NOT NULL REFERENCES tournament.pricing_plan(id),
  position_from INTEGER NOT NULL CHECK (position_from >= 1),
  position_to INTEGER NOT NULL CHECK (position_to >= position_from),
  amount_v BIGINT NOT NULL CHECK (amount_v > 0),
  UNIQUE (pricing_plan_id, position_from)
);

-- Schedule Slot
CREATE TABLE tournament.schedule_slot (
  id UUID PRIMARY KEY,
  template_id UUID NOT NULL REFERENCES tournament.tournament_template(id),
  pricing_plan_id UUID NOT NULL REFERENCES tournament.pricing_plan(id),
  slot_code TEXT NOT NULL CHECK (slot_code ~ '^[A-Za-z0-9_-]{1,64}$') UNIQUE,
  opens_at TIMESTAMPTZ NOT NULL,
  final_lock_at TIMESTAMPTZ NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'ACTIVE', 'COMPLETED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (opens_at < final_lock_at AND final_lock_at < starts_at)
);

-- Tournament Instance (FILL_FIRST mechanism)
CREATE TABLE tournament.tournament_instance (
  id UUID PRIMARY KEY,
  schedule_slot_id UUID NOT NULL REFERENCES tournament.schedule_slot(id),
  instance_no INTEGER NOT NULL DEFAULT 1 CHECK (instance_no >= 1),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CAPACITY_FILLED', 'PENDING_ADMIN_APPROVAL', 'APPROVED', 'ROSTER_LOCKED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (schedule_slot_id, instance_no)
);

-- Queue
CREATE TABLE tournament.queue (
  id UUID PRIMARY KEY,
  instance_id UUID NOT NULL UNIQUE REFERENCES tournament.tournament_instance(id),
  phase TEXT NOT NULL DEFAULT 'FORMATION_OPEN' CHECK (phase IN ('FORMATION_OPEN', 'CONSOLIDATION', 'LOCKING', 'CLOSED')),
  max_entries INTEGER NOT NULL CHECK (max_entries >= 2),
  claimed_entries INTEGER NOT NULL DEFAULT 0 CHECK (claimed_entries >= 0),
  ready_entries INTEGER NOT NULL DEFAULT 0 CHECK (ready_entries >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Queue Team Slot (1..N capacity reservation)
CREATE TABLE tournament.queue_team_slot (
  id UUID PRIMARY KEY,
  queue_id UUID NOT NULL REFERENCES tournament.queue(id),
  slot_number INTEGER NOT NULL CHECK (slot_number >= 1),
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'CLAIMED', 'LOCKED')),
  claimed_team_id UUID,
  UNIQUE (queue_id, slot_number)
);

-- Tournament Team (Temporary team object per Queue/Instance)
CREATE TABLE team.tournament_team (
  id UUID PRIMARY KEY,
  queue_id UUID NOT NULL REFERENCES tournament.queue(id),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 32),
  access_type TEXT NOT NULL DEFAULT 'OPEN' CHECK (access_type IN ('OPEN', 'PASSWORD_PROTECTED')),
  password_hash TEXT CHECK ((access_type = 'PASSWORD_PROTECTED' AND password_hash IS NOT NULL) OR (access_type = 'OPEN' AND password_hash IS NULL)),
  captain_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  status TEXT NOT NULL DEFAULT 'FORMING' CHECK (status IN ('FORMING', 'READY', 'ACTION_REQUIRED', 'LOCKED', 'EXPIRED', 'CANCELLED')),
  member_count INTEGER NOT NULL DEFAULT 1 CHECK (member_count >= 1),
  max_members INTEGER NOT NULL CHECK (max_members >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (queue_id, name)
);

-- Foreign key from queue_team_slot to tournament_team
ALTER TABLE tournament.queue_team_slot
  ADD CONSTRAINT queue_team_slot_claimed_team_fk
  FOREIGN KEY (claimed_team_id) REFERENCES team.tournament_team(id);

-- Tournament Team Member
CREATE TABLE team.tournament_team_member (
  id UUID PRIMARY KEY,
  team_id UUID NOT NULL REFERENCES team.tournament_team(id),
  queue_id UUID NOT NULL REFERENCES tournament.queue(id),
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  role TEXT NOT NULL DEFAULT 'MEMBER' CHECK (role IN ('CAPTAIN', 'MEMBER')),
  state TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (state IN ('ACTIVE', 'LEFT', 'REMOVED')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Invariant: 1 active team member per user per queue
CREATE UNIQUE INDEX one_active_team_member ON team.tournament_team_member(queue_id, user_id)
  WHERE state = 'ACTIVE';

CREATE INDEX idx_team_members_lookup ON team.tournament_team_member(team_id, state);

-- Participation Hold: Belongs to User + Queue (retained across transfers in same queue)
CREATE TABLE wallet.participation_hold (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  queue_id UUID NOT NULL REFERENCES tournament.queue(id),
  team_id UUID NOT NULL REFERENCES team.tournament_team(id),
  amount_v BIGINT NOT NULL CHECK (amount_v > 0),
  status TEXT NOT NULL DEFAULT 'HELD' CHECK (status IN ('HELD', 'RELEASED', 'CAPTURED')),
  ledger_transaction_id UUID NOT NULL REFERENCES wallet.ledger_transaction(id),
  release_transaction_id UUID REFERENCES wallet.ledger_transaction(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Invariant: 1 active hold per user per queue
CREATE UNIQUE INDEX one_active_hold_per_user_queue ON wallet.participation_hold(queue_id, user_id)
  WHERE status = 'HELD';

CREATE INDEX idx_participation_hold_team ON wallet.participation_hold(team_id, status);

-- Least Privilege Grants for tournament_runtime
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT USAGE ON SCHEMA game, tournament, team, wallet TO tournament_runtime;
    GRANT SELECT ON game.game_mode TO tournament_runtime;
    GRANT SELECT ON tournament.tournament_template, tournament.pricing_plan, tournament.prize_rule_position, tournament.schedule_slot TO tournament_runtime;
    GRANT SELECT, INSERT, UPDATE ON tournament.tournament_instance, tournament.queue, tournament.queue_team_slot TO tournament_runtime;
    GRANT SELECT, INSERT, UPDATE ON team.tournament_team, team.tournament_team_member TO tournament_runtime;
    GRANT SELECT, INSERT, UPDATE ON wallet.participation_hold TO tournament_runtime;
  END IF;
END $$;
