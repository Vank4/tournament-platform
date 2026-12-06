-- 0015: Competition Entry and Roster Snapshot for Roster Lock

CREATE TABLE tournament.competition_entry (
  id UUID PRIMARY KEY,
  tournament_instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id),
  entry_number INTEGER NOT NULL CHECK (entry_number >= 1),
  participant_type TEXT NOT NULL CHECK (participant_type IN ('SOLO', 'TEAM')),
  source_team_id UUID REFERENCES team.tournament_team(id),
  team_name TEXT NOT NULL CHECK (length(team_name) BETWEEN 1 AND 64),
  captain_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  status TEXT NOT NULL DEFAULT 'QUALIFIED' CHECK (status IN ('QUALIFIED', 'CHECKED_IN', 'DISQUALIFIED', 'ELIMINATED', 'WINNER')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (tournament_instance_id, entry_number),
  UNIQUE (tournament_instance_id, source_team_id)
);

CREATE TABLE tournament.tournament_roster_member (
  id UUID PRIMARY KEY,
  competition_entry_id UUID NOT NULL REFERENCES tournament.competition_entry(id),
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  role TEXT NOT NULL CHECK (role IN ('CAPTAIN', 'MEMBER')),
  game_account_uid TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (competition_entry_id, user_id)
);

CREATE INDEX idx_competition_entry_instance ON tournament.competition_entry(tournament_instance_id, status);
CREATE INDEX idx_roster_member_user ON tournament.tournament_roster_member(user_id);

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON tournament.competition_entry, tournament.tournament_roster_member TO tournament_runtime;
  END IF;
END $$;
