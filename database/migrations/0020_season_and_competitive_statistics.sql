-- 0020: Season System, Competitive Statistics & Leaderboard Engine

-- 1. Engagement Schema
CREATE SCHEMA IF NOT EXISTS engagement;

-- 2. Season (3-month competitive scope with controlled lifecycle)
CREATE TABLE engagement.season (
  id UUID PRIMARY KEY,
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Za-z0-9_-]{3,64}$'),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 128),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN (
    'DRAFT', 'SCHEDULED', 'ACTIVE', 'CLOSING',
    'LEADERBOARD_FROZEN', 'FINALIZED', 'REWARDED', 'ARCHIVED'
  )),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  reward_policy_version TEXT NOT NULL DEFAULT 'v1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (starts_at < ends_at)
);

CREATE UNIQUE INDEX one_active_season ON engagement.season(status) WHERE status = 'ACTIVE';

-- 3. Competitive Stat Transaction (Append-only immutable event log)
CREATE TABLE engagement.competitive_stat_transaction (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES engagement.season(id),
  subject_type TEXT NOT NULL CHECK (subject_type IN ('PLAYER', 'COMMUNITY_TEAM')),
  subject_id UUID NOT NULL,
  game_id UUID NOT NULL REFERENCES game.game(id),
  game_mode_id UUID REFERENCES game.game_mode(id),
  metric TEXT NOT NULL CHECK (metric IN (
    'MATCH_WIN', 'MATCH_LOSS', 'MATCH_DRAW',
    'TOURNAMENT_CHAMPIONSHIP', 'TOURNAMENT_PARTICIPATION',
    'FIRST_PLACE', 'PLACEMENT', 'SEASON_POINTS'
  )),
  delta INTEGER NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN (
    'MATCH_RESULT', 'TOURNAMENT_RESULT', 'MANUAL_COMPENSATION', 'REVERSAL'
  )),
  source_id UUID NOT NULL,
  reversal_ref_id UUID REFERENCES engagement.competitive_stat_transaction(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_stat_tx_season_subject ON engagement.competitive_stat_transaction(season_id, subject_id, created_at);
CREATE INDEX idx_stat_tx_source ON engagement.competitive_stat_transaction(source_type, source_id);

-- 4. Competitive Statistic (Materialized current projection, fully rebuildable)
CREATE TABLE engagement.competitive_statistic (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES engagement.season(id),
  subject_type TEXT NOT NULL CHECK (subject_type IN ('PLAYER', 'COMMUNITY_TEAM')),
  subject_id UUID NOT NULL,
  game_id UUID NOT NULL REFERENCES game.game(id),
  game_mode_id UUID REFERENCES game.game_mode(id),
  matches_played INTEGER NOT NULL DEFAULT 0 CHECK (matches_played >= 0),
  matches_won INTEGER NOT NULL DEFAULT 0 CHECK (matches_won >= 0),
  matches_lost INTEGER NOT NULL DEFAULT 0 CHECK (matches_lost >= 0),
  matches_drawn INTEGER NOT NULL DEFAULT 0 CHECK (matches_drawn >= 0),
  win_rate_bp INTEGER NOT NULL DEFAULT 0 CHECK (win_rate_bp BETWEEN 0 AND 10000),
  current_win_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_win_streak >= 0),
  max_win_streak INTEGER NOT NULL DEFAULT 0 CHECK (max_win_streak >= 0),
  tournaments_played INTEGER NOT NULL DEFAULT 0 CHECK (tournaments_played >= 0),
  championships INTEGER NOT NULL DEFAULT 0 CHECK (championships >= 0),
  season_points INTEGER NOT NULL DEFAULT 0 CHECK (season_points >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (season_id, subject_id, game_id, game_mode_id)
);

CREATE INDEX idx_stat_projection_ranking ON engagement.competitive_statistic(season_id, game_id, matches_won DESC, max_win_streak DESC);

-- 5. Leaderboard Definition (Data-driven metric engine configuration)
CREATE TABLE engagement.leaderboard_definition (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES engagement.season(id),
  board_key TEXT NOT NULL CHECK (board_key ~ '^[a-z0-9_-]{3,64}$'),
  display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 2 AND 128),
  game_id UUID NOT NULL REFERENCES game.game(id),
  game_mode_id UUID REFERENCES game.game_mode(id),
  participant_type TEXT NOT NULL CHECK (participant_type IN ('PLAYER', 'COMMUNITY_TEAM')),
  primary_metric TEXT NOT NULL CHECK (primary_metric IN (
    'MATCH_WINS', 'MAX_WIN_STREAK', 'CHAMPIONSHIPS', 'WIN_RATE', 'SEASON_POINTS'
  )),
  minimum_matches INTEGER NOT NULL DEFAULT 0 CHECK (minimum_matches >= 0),
  rewarded BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (season_id, board_key)
);

-- 6. Leaderboard Entry (Realtime projection ranks)
CREATE TABLE engagement.leaderboard_entry (
  id UUID PRIMARY KEY,
  leaderboard_id UUID NOT NULL REFERENCES engagement.leaderboard_definition(id),
  subject_id UUID NOT NULL,
  subject_name TEXT NOT NULL,
  rank INTEGER NOT NULL CHECK (rank >= 1),
  metric_value INTEGER NOT NULL DEFAULT 0,
  secondary_metric_value INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (leaderboard_id, subject_id),
  UNIQUE (leaderboard_id, rank)
);

CREATE INDEX idx_leaderboard_entry_rank ON engagement.leaderboard_entry(leaderboard_id, rank ASC);

-- 7. Leaderboard Snapshot (Immutable freeze/final historical snapshots)
CREATE TABLE engagement.leaderboard_snapshot (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES engagement.season(id),
  leaderboard_id UUID NOT NULL REFERENCES engagement.leaderboard_definition(id),
  snapshot_type TEXT NOT NULL CHECK (snapshot_type IN ('FROZEN_CANDIDATE', 'FINAL_SETTLED')),
  entries JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (leaderboard_id, snapshot_type)
);

-- Grants for tournament_runtime role
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT USAGE ON SCHEMA engagement TO tournament_runtime;
    GRANT SELECT, INSERT, UPDATE ON
      engagement.season,
      engagement.competitive_stat_transaction,
      engagement.competitive_statistic,
      engagement.leaderboard_definition,
      engagement.leaderboard_entry,
      engagement.leaderboard_snapshot
    TO tournament_runtime;
  END IF;
END $$;
