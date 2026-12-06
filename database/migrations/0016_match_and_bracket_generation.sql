-- 0016: Match, Participant and Bracket Generation for Tournament Execution

-- 1. Extend competition_entry with check-in metadata and seeding
ALTER TABLE tournament.competition_entry
  ADD COLUMN IF NOT EXISTS seed_number INTEGER,
  ADD COLUMN IF NOT EXISTS check_in_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (check_in_status IN ('PENDING', 'CHECKED_IN', 'NO_SHOW', 'EXEMPT')),
  ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;

-- 2. Extend roster member with individual check-in timestamp
ALTER TABLE tournament.tournament_roster_member
  ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;

-- 3. Match table (supports Single Elimination, Swiss rounds and Battle Royale / FFA)
CREATE TABLE tournament.match (
  id UUID PRIMARY KEY,
  tournament_instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id) ON DELETE CASCADE,
  match_no INTEGER NOT NULL CHECK (match_no >= 1),
  round INTEGER NOT NULL CHECK (round >= 1),
  round_name TEXT NOT NULL,
  format TEXT NOT NULL DEFAULT 'BO1' CHECK (format IN ('BO1', 'BO3', 'BO5', 'BO7')),
  state TEXT NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING', 'SCHEDULED', 'READY', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED', 'CANCELLED')),
  next_match_id UUID REFERENCES tournament.match(id),
  next_match_slot TEXT CHECK (next_match_slot IS NULL OR next_match_slot IN ('A', 'B')),
  scheduled_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (tournament_instance_id, match_no)
);

-- 4. Match Participant (handles 1v1 slots 'A'/'B' or FFA slots '1'..'12')
CREATE TABLE tournament.match_participant (
  id UUID PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES tournament.match(id) ON DELETE CASCADE,
  slot TEXT NOT NULL,
  entry_id UUID REFERENCES tournament.competition_entry(id),
  source_type TEXT NOT NULL DEFAULT 'DIRECT_ENTRY' CHECK (source_type IN ('DIRECT_ENTRY', 'MATCH_RESULT_WINNER', 'MATCH_RESULT_LOSER')),
  source_match_id UUID REFERENCES tournament.match(id),
  score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0),
  result TEXT CHECK (result IS NULL OR result IN ('WIN', 'LOSS', 'DRAW', 'FORFEIT', 'NO_SHOW')),
  placement INTEGER CHECK (placement IS NULL OR placement >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (match_id, slot)
);

-- 5. Match-level ready check-in (Spec 9.3: separate from tournament check-in)
CREATE TABLE tournament.match_check_in (
  id UUID PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES tournament.match(id) ON DELETE CASCADE,
  entry_id UUID NOT NULL REFERENCES tournament.competition_entry(id),
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  confirmed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (match_id, user_id)
);

-- 6. Indexes for queries
CREATE INDEX idx_match_instance ON tournament.match(tournament_instance_id, round, state);
CREATE INDEX idx_match_next ON tournament.match(next_match_id);
CREATE INDEX idx_match_participant_entry ON tournament.match_participant(entry_id);
CREATE INDEX idx_match_check_in_user ON tournament.match_check_in(user_id);

-- 7. Grant permissions to tournament_runtime role
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON tournament.match, tournament.match_participant, tournament.match_check_in TO tournament_runtime;
  END IF;
END $$;
