-- 0017: Match Room, Submissions, Canonical Result, Disputes and Bracket Advancement

-- 1. Extend match table with Room Credentials, Host, Dispute Deadline, and Winner
ALTER TABLE tournament.match
  ADD COLUMN IF NOT EXISTS custom_room_id TEXT,
  ADD COLUMN IF NOT EXISTS custom_room_password TEXT,
  ADD COLUMN IF NOT EXISTS host_user_id UUID REFERENCES identity.user_account(id),
  ADD COLUMN IF NOT EXISTS host_type TEXT NOT NULL DEFAULT 'CAPTAIN_A' CHECK (host_type IN ('CAPTAIN_A', 'CAPTAIN_B', 'OPERATOR', 'PLATFORM')),
  ADD COLUMN IF NOT EXISTS dispute_closes_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS winner_entry_id UUID REFERENCES tournament.competition_entry(id);

-- 2. Match Submission (dual submission by captains or operators)
CREATE TABLE tournament.match_submission (
  id UUID PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES tournament.match(id) ON DELETE CASCADE,
  submitter_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  submitter_role TEXT NOT NULL CHECK (submitter_role IN ('CAPTAIN', 'ACTING_CAPTAIN', 'OPERATOR', 'ADMIN')),
  entry_id UUID REFERENCES tournament.competition_entry(id),
  claimed_winner_entry_id UUID NOT NULL REFERENCES tournament.competition_entry(id),
  score_a INTEGER NOT NULL CHECK (score_a >= 0),
  score_b INTEGER NOT NULL CHECK (score_b >= 0),
  evidence_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (match_id, submitter_user_id)
);

-- 3. Canonical Match Result (Spec 31.3: exactly one result per Match)
CREATE TABLE tournament.match_result (
  id UUID PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES tournament.match(id) ON DELETE CASCADE UNIQUE,
  status TEXT NOT NULL DEFAULT 'PROVISIONAL' CHECK (status IN ('PROVISIONAL', 'FINAL', 'REVERSED')),
  winner_entry_id UUID NOT NULL REFERENCES tournament.competition_entry(id),
  loser_entry_id UUID REFERENCES tournament.competition_entry(id),
  score_a INTEGER NOT NULL CHECK (score_a >= 0),
  score_b INTEGER NOT NULL CHECK (score_b >= 0),
  decided_by TEXT NOT NULL CHECK (decided_by IN ('MUTUAL_SUBMISSION', 'OPERATOR_DECISION', 'FORFEIT', 'ADMIN_INTERVENTION')),
  decided_by_user_id UUID REFERENCES identity.user_account(id),
  dispute_id UUID,
  provisional_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  finalized_at TIMESTAMPTZ
);

-- 4. Match Dispute (opened during dispute window or upon mismatch)
CREATE TABLE tournament.match_dispute (
  id UUID PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES tournament.match(id) ON DELETE CASCADE,
  disputant_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  disputant_entry_id UUID NOT NULL REFERENCES tournament.competition_entry(id),
  reason TEXT NOT NULL CHECK (length(reason) BETWEEN 5 AND 1000),
  evidence_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED')),
  resolution_notes TEXT,
  resolved_by_user_id UUID REFERENCES identity.user_account(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- 5. Foreign key between match_result and match_dispute
ALTER TABLE tournament.match_result
  ADD CONSTRAINT fk_match_result_dispute
  FOREIGN KEY (dispute_id) REFERENCES tournament.match_dispute(id) ON DELETE SET NULL;

-- 6. Indexes
CREATE INDEX idx_match_submission_match ON tournament.match_submission(match_id);
CREATE INDEX idx_match_result_status ON tournament.match_result(status);
CREATE INDEX idx_match_dispute_match ON tournament.match_dispute(match_id, status);

-- 7. Grant permissions to tournament_runtime role
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON tournament.match_submission, tournament.match_result, tournament.match_dispute TO tournament_runtime;
  END IF;
END $$;
