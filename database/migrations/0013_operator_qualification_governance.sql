-- No catalog, policy, qualification, verification or staff seed.
ALTER TABLE identity.local_operator_reviewer
  ADD COLUMN can_manage_policy BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN can_assess_qualification BOOLEAN NOT NULL DEFAULT false;
-- Shared catalog foundation precedes tournament migration 0014. No rows/default game seeds.
CREATE TABLE game.game_mode (
  id UUID PRIMARY KEY,
  game_id UUID NOT NULL REFERENCES game.game(id),
  code TEXT NOT NULL CHECK (code ~ '^[A-Z0-9_]{1,64}$'),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 128),
  team_size INTEGER NOT NULL CHECK (team_size BETWEEN 1 AND 10),
  participant_type TEXT NOT NULL CHECK (participant_type IN ('SOLO','TEAM')),
  CHECK (participant_type<>'SOLO' OR team_size=1),
  UNIQUE(game_id,code)
);
ALTER TABLE game.game_mode ADD CONSTRAINT game_mode_identity_scope UNIQUE(id,game_id);
CREATE TABLE game.operator_mode_rule (
  mode_id UUID NOT NULL, game_id UUID NOT NULL,
  rule_version TEXT NOT NULL CHECK (length(rule_version) BETWEEN 1 AND 128),
  enabled BOOLEAN NOT NULL DEFAULT true,
  PRIMARY KEY(mode_id), UNIQUE(mode_id,game_id,rule_version),
  FOREIGN KEY(mode_id,game_id) REFERENCES game.game_mode(id,game_id)
);
CREATE FUNCTION game.reject_mode_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Local game mode metadata is immutable'; END $$;
CREATE TRIGGER immutable_operator_mode_rule BEFORE UPDATE OR DELETE ON game.operator_mode_rule
  FOR EACH ROW EXECUTE FUNCTION game.reject_mode_change();
CREATE FUNCTION game.lock_enabled_mode(game_uuid UUID,mode_uuid UUID,rule_text TEXT) RETURNS BOOLEAN
  LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT COALESCE((SELECT r.enabled FROM game.operator_mode_rule r JOIN game.game_mode m ON m.id=r.mode_id AND m.game_id=r.game_id
    WHERE r.mode_id=mode_uuid AND r.game_id=game_uuid AND r.rule_version=rule_text FOR SHARE OF m,r),false)
$$;
REVOKE ALL ON FUNCTION game.lock_enabled_mode(UUID,UUID,TEXT) FROM PUBLIC;
CREATE FUNCTION game.lock_operator_mode_parent() RETURNS trigger LANGUAGE plpgsql
  SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  PERFORM id FROM game.game WHERE id=NEW.game_id FOR UPDATE;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION game.lock_operator_mode_parent() FROM PUBLIC;
CREATE TRIGGER lock_operator_mode_rule_catalog BEFORE INSERT ON game.operator_mode_rule
  FOR EACH ROW EXECUTE FUNCTION game.lock_operator_mode_parent();
CREATE TABLE operation.operator_qualification_policy (
  version TEXT PRIMARY KEY CHECK (length(version) BETWEEN 1 AND 128),
  game_id UUID NOT NULL, mode_id UUID NOT NULL, rule_version TEXT NOT NULL,
  passing_score INTEGER NOT NULL CHECK (passing_score BETWEEN 0 AND 10000),
  expiry_days INTEGER CHECK (expiry_days BETWEEN 1 AND 3650),
  effective_from TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (mode_id,game_id,rule_version) REFERENCES game.operator_mode_rule(mode_id,game_id,rule_version),
  UNIQUE(game_id,mode_id,effective_from), UNIQUE(version,game_id,mode_id,rule_version)
);
CREATE TRIGGER immutable_qualification_policy BEFORE UPDATE OR DELETE ON operation.operator_qualification_policy
  FOR EACH ROW EXECUTE FUNCTION operation.reject_onboarding_policy_change();
CREATE TABLE operation.operator_qualification_attempt (
  id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES identity.user_account(id),
  application_id UUID NOT NULL REFERENCES operation.operator_application(id),
  assessor_id UUID NOT NULL REFERENCES identity.user_account(id),
  game_id UUID NOT NULL, mode_id UUID NOT NULL, rule_version TEXT NOT NULL, policy_version TEXT NOT NULL,
  score_bp INTEGER NOT NULL CHECK (score_bp BETWEEN 0 AND 10000), passed BOOLEAN NOT NULL,
  source TEXT NOT NULL CHECK (source='STAFF_ASSESSMENT'),
  reason TEXT NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
  assessed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), expires_at TIMESTAMPTZ,
  CHECK (user_id<>assessor_id), CHECK (expires_at IS NULL OR (passed AND expires_at>assessed_at)),
  FOREIGN KEY (policy_version,game_id,mode_id,rule_version)
    REFERENCES operation.operator_qualification_policy(version,game_id,mode_id,rule_version),
  UNIQUE(id,user_id,game_id,mode_id)
);
CREATE FUNCTION operation.check_qualification_assessment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p operation.operator_qualification_policy%ROWTYPE;
BEGIN
  SELECT * INTO STRICT p FROM operation.operator_qualification_policy WHERE version=NEW.policy_version;
  IF NEW.passed IS DISTINCT FROM (NEW.score_bp>=p.passing_score)
    OR NEW.expires_at IS DISTINCT FROM (CASE WHEN NEW.passed AND p.expiry_days IS NOT NULL THEN NEW.assessed_at + p.expiry_days * interval '24 hours' ELSE NULL END)
    OR NOT EXISTS (SELECT 1 FROM operation.operator_application WHERE id=NEW.application_id AND user_id=NEW.user_id AND state='APPROVED')
    THEN RAISE EXCEPTION 'Assessment policy, applicant or expiry mismatch'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_qualification_assessment BEFORE INSERT ON operation.operator_qualification_attempt
  FOR EACH ROW EXECUTE FUNCTION operation.check_qualification_assessment();
CREATE TRIGGER immutable_qualification_attempt BEFORE UPDATE OR DELETE ON operation.operator_qualification_attempt
  FOR EACH ROW EXECUTE FUNCTION operation.reject_onboarding_policy_change();
CREATE TABLE operation.operator_game_qualification (
  user_id UUID NOT NULL, game_id UUID NOT NULL, mode_id UUID NOT NULL, attempt_id UUID NOT NULL,
  PRIMARY KEY(user_id,game_id,mode_id),
  FOREIGN KEY (attempt_id,user_id,game_id,mode_id)
    REFERENCES operation.operator_qualification_attempt(id,user_id,game_id,mode_id)
);
CREATE FUNCTION operation.guard_qualification_projection() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM operation.operator_qualification_attempt WHERE id=NEW.attempt_id AND passed)
    THEN RAISE EXCEPTION 'Passing assessment required'; END IF;
  IF TG_OP='UPDATE' AND (NEW.user_id,NEW.game_id,NEW.mode_id) IS DISTINCT FROM (OLD.user_id,OLD.game_id,OLD.mode_id)
    THEN RAISE EXCEPTION 'Qualification identity is immutable'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_qualification_projection BEFORE INSERT OR UPDATE ON operation.operator_game_qualification
  FOR EACH ROW EXECUTE FUNCTION operation.guard_qualification_projection();
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
    GRANT SELECT,INSERT ON game.game_mode TO tournament_runtime;
    GRANT SELECT,INSERT ON game.operator_mode_rule TO tournament_runtime;
    GRANT EXECUTE ON FUNCTION game.lock_enabled_mode(UUID,UUID,TEXT) TO tournament_runtime;
    GRANT SELECT,INSERT ON operation.operator_onboarding_policy,operation.operator_qualification_policy,operation.operator_qualification_attempt,operation.operator_game_qualification TO tournament_runtime;
    GRANT UPDATE(attempt_id) ON operation.operator_game_qualification TO tournament_runtime;
  END IF;
END $$;
