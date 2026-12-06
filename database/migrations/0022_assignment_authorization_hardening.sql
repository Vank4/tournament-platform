CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE identity.local_staff (
  user_id UUID PRIMARY KEY REFERENCES identity.user_account(id),
  secret_cipher TEXT NOT NULL, last_step BIGINT NOT NULL DEFAULT -1,
  capabilities TEXT[] NOT NULL CHECK (capabilities <@ ARRAY['OPERATOR_ASSIGNMENT','TOURNAMENT_OPERATIONS','MODERATION','FINANCE','SEASON_MANAGEMENT']::text[]),
  revoked_at TIMESTAMPTZ
);
CREATE TABLE identity.local_staff_session (
  session_id UUID PRIMARY KEY REFERENCES identity.session(id), verified_until TIMESTAMPTZ NOT NULL
);
CREATE TABLE operation.assignment_policy (
  version TEXT PRIMARY KEY CHECK (length(version) BETWEEN 1 AND 128),
  minimum_tier TEXT NOT NULL CHECK (minimum_tier IN ('PROBATION','QUALIFIED','TRUSTED')),
  minimum_reliability_bp INTEGER NOT NULL CHECK (minimum_reliability_bp BETWEEN 0 AND 10000),
  reliability_policy_version TEXT NOT NULL CHECK(length(reliability_policy_version) BETWEEN 1 AND 128),
  require_identity BOOLEAN NOT NULL, require_age BOOLEAN NOT NULL, require_payout BOOLEAN NOT NULL,
  allow_probation_manual_low_risk BOOLEAN NOT NULL
);
CREATE TABLE operation.assignment_scope (
  instance_id UUID PRIMARY KEY REFERENCES tournament.tournament_instance(id),
  policy_version TEXT NOT NULL REFERENCES operation.assignment_policy(version),
  rule_version TEXT NOT NULL CHECK (length(rule_version) BETWEEN 1 AND 128),
  busy_start TIMESTAMPTZ NOT NULL, busy_end TIMESTAMPTZ NOT NULL, high_risk BOOLEAN NOT NULL,
  CHECK(busy_start<busy_end)
);
CREATE TRIGGER immutable_assignment_policy BEFORE UPDATE OR DELETE ON operation.assignment_policy
 FOR EACH ROW EXECUTE FUNCTION operation.reject_onboarding_policy_change();
CREATE TRIGGER immutable_assignment_scope BEFORE UPDATE OR DELETE ON operation.assignment_scope
 FOR EACH ROW EXECUTE FUNCTION operation.reject_onboarding_policy_change();
CREATE TABLE operation.operator_availability (
  id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES identity.user_account(id),
  starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL, CHECK(starts_at<ends_at)
);
ALTER TABLE operation.operator_assignment ADD COLUMN revision INTEGER NOT NULL DEFAULT 1,
 ADD COLUMN policy_version TEXT REFERENCES operation.assignment_policy(version),
 ADD COLUMN busy_start TIMESTAMPTZ, ADD COLUMN busy_end TIMESTAMPTZ,
 ADD CHECK(revision>0), ADD CHECK((busy_start IS NULL AND busy_end IS NULL) OR busy_start<busy_end);
CREATE UNIQUE INDEX one_reserved_primary_operator ON operation.operator_assignment(tournament_instance_id)
 WHERE state IN ('OFFERED','CONFIRMED','LOCKED','CHECKED_IN','ACTIVE');
CREATE UNIQUE INDEX unique_assignment_completion_event ON operation.operator_reliability_event(source_id)
 WHERE event_type='ASSIGNMENT_COMPLETED';
CREATE TABLE operation.schedule_commitment (
  id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES identity.user_account(id),
  instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id),
  kind TEXT NOT NULL CHECK(kind IN ('PLAYER_TOURNAMENT','OPERATOR_TOURNAMENT')),
  assignment_id UUID UNIQUE REFERENCES operation.operator_assignment(id),
  starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL,
  state TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(state IN ('ACTIVE','RELEASED')),
  CHECK(starts_at<ends_at),
  EXCLUDE USING gist(user_id WITH =,tstzrange(starts_at,ends_at,'[)') WITH &&) WHERE(state='ACTIVE')
);
CREATE FUNCTION tournament.guard_roster_snapshot_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR (NEW.id,NEW.competition_entry_id,NEW.user_id,NEW.role,NEW.game_account_uid,NEW.created_at)
   IS DISTINCT FROM (OLD.id,OLD.competition_entry_id,OLD.user_id,OLD.role,OLD.game_account_uid,OLD.created_at)
 THEN RAISE EXCEPTION 'Roster snapshot identity is immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_roster_snapshot BEFORE UPDATE OR DELETE ON tournament.tournament_roster_member
 FOR EACH ROW EXECUTE FUNCTION tournament.guard_roster_snapshot_identity();
CREATE FUNCTION engagement.reject_stat_history_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Competitive stat history is append-only'; END $$;
CREATE TRIGGER immutable_competitive_stat_history BEFORE UPDATE OR DELETE ON engagement.competitive_stat_transaction
 FOR EACH ROW EXECUTE FUNCTION engagement.reject_stat_history_change();
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
 GRANT SELECT ON identity.local_staff TO tournament_runtime;
 GRANT UPDATE(last_step) ON identity.local_staff TO tournament_runtime;
 GRANT SELECT,INSERT,UPDATE ON identity.local_staff_session TO tournament_runtime;
 GRANT SELECT ON operation.assignment_policy,operation.assignment_scope,operation.operator_availability TO tournament_runtime;
 GRANT SELECT,INSERT ON operation.schedule_commitment TO tournament_runtime;
 GRANT UPDATE(state) ON operation.schedule_commitment TO tournament_runtime;
 GRANT USAGE ON SCHEMA moderation TO tournament_runtime;
 REVOKE UPDATE ON tournament.tournament_roster_member FROM tournament_runtime;
 GRANT UPDATE(checked_in_at) ON tournament.tournament_roster_member TO tournament_runtime;
 REVOKE UPDATE ON engagement.competitive_stat_transaction FROM tournament_runtime;
END IF; END $$;
