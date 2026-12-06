-- No Operator, reviewer grant, qualification or policy seed.
CREATE TABLE identity.local_operator_reviewer (
  user_id UUID PRIMARY KEY REFERENCES identity.user_account(id),
  secret_cipher TEXT NOT NULL,
  last_step BIGINT NOT NULL DEFAULT -1,
  revoked_at TIMESTAMPTZ
);
CREATE TABLE identity.local_operator_reviewer_session (
  session_id UUID PRIMARY KEY REFERENCES identity.session(id),
  verified_until TIMESTAMPTZ NOT NULL
);
CREATE TABLE operation.operator_onboarding_policy (
  version TEXT PRIMARY KEY CHECK (length(version) BETWEEN 1 AND 128),
  mode TEXT NOT NULL CHECK (mode='SANDBOX'),
  effective_from TIMESTAMPTZ NOT NULL UNIQUE,
  require_identity BOOLEAN NOT NULL,
  require_age BOOLEAN NOT NULL,
  require_payout BOOLEAN NOT NULL,
  allow_reapply_rejected BOOLEAN NOT NULL,
  allow_reapply_withdrawn BOOLEAN NOT NULL
);
CREATE FUNCTION operation.reject_onboarding_policy_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Onboarding policies and decisions are immutable'; END $$;
CREATE TRIGGER immutable_onboarding_policy BEFORE UPDATE OR DELETE ON operation.operator_onboarding_policy
  FOR EACH ROW EXECUTE FUNCTION operation.reject_onboarding_policy_change();
CREATE TABLE operation.operator_profile (
  user_id UUID PRIMARY KEY REFERENCES identity.user_account(id),
  status TEXT NOT NULL CHECK (status IN ('ACTIVE','SUSPENDED','REVOKED')),
  trust_tier TEXT CHECK (trust_tier IN ('PROBATION','QUALIFIED','TRUSTED')),
  version BIGINT NOT NULL DEFAULT 1 CHECK (version>0)
);
CREATE TABLE operation.operator_application (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  state TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (state IN ('DRAFT','SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED','WITHDRAWN')),
  onboarding_state TEXT NOT NULL DEFAULT 'SUBMITTED',
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision>0),
  policy_version TEXT REFERENCES operation.operator_onboarding_policy(version),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK ((state='SUBMITTED' AND onboarding_state='SUBMITTED') OR
    (state='UNDER_REVIEW' AND onboarding_state='UNDER_REVIEW') OR
    (state='APPROVED' AND policy_version IS NOT NULL AND onboarding_state IN ('VERIFICATION_REQUIRED','QUALIFICATION_REQUIRED')) OR
    (state='REJECTED' AND onboarding_state='REJECTED') OR
    (state IN ('DRAFT','WITHDRAWN') AND onboarding_state='NOT_APPLIED'))
);
CREATE UNIQUE INDEX one_pending_operator_application ON operation.operator_application(user_id)
  WHERE state IN ('DRAFT','SUBMITTED','UNDER_REVIEW');
CREATE INDEX operator_application_owner_history ON operation.operator_application(user_id,submitted_at DESC,id DESC);
CREATE FUNCTION operation.guard_operator_application() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.id,NEW.user_id,NEW.submitted_at) IS DISTINCT FROM (OLD.id,OLD.user_id,OLD.submitted_at)
    OR NEW.revision<>OLD.revision+1 OR NOT (
    (OLD.state='DRAFT' AND NEW.state IN ('SUBMITTED','WITHDRAWN')) OR
    (OLD.state='SUBMITTED' AND NEW.state IN ('UNDER_REVIEW','WITHDRAWN')) OR
    (OLD.state='UNDER_REVIEW' AND NEW.state IN ('APPROVED','REJECTED','WITHDRAWN')))
    THEN RAISE EXCEPTION 'Invalid application transition, identity or revision'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_operator_application BEFORE UPDATE ON operation.operator_application
  FOR EACH ROW EXECUTE FUNCTION operation.guard_operator_application();
CREATE TABLE operation.operator_application_decision (
  id UUID PRIMARY KEY,
  application_id UUID NOT NULL REFERENCES operation.operator_application(id),
  reviewer_id UUID NOT NULL REFERENCES identity.user_account(id),
  action TEXT NOT NULL CHECK (action IN ('START_REVIEW','APPROVE','REJECT')),
  reason TEXT NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
  application_revision INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(application_id,application_revision)
);
CREATE TRIGGER immutable_operator_decision BEFORE UPDATE OR DELETE ON operation.operator_application_decision
  FOR EACH ROW EXECUTE FUNCTION operation.reject_onboarding_policy_change();
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
    GRANT SELECT ON identity.local_operator_reviewer TO tournament_runtime;
    GRANT UPDATE(last_step) ON identity.local_operator_reviewer TO tournament_runtime;
    GRANT SELECT,INSERT,UPDATE ON identity.local_operator_reviewer_session TO tournament_runtime;
    GRANT USAGE ON SCHEMA operation TO tournament_runtime;
    GRANT SELECT ON operation.operator_application,operation.operator_profile,operation.operator_onboarding_policy,operation.operator_application_decision TO tournament_runtime;
    GRANT UPDATE(version) ON operation.operator_profile TO tournament_runtime;
    GRANT INSERT(id,user_id,state) ON operation.operator_application TO tournament_runtime;
    GRANT UPDATE(state,onboarding_state,revision,policy_version,updated_at) ON operation.operator_application TO tournament_runtime;
    GRANT INSERT ON operation.operator_application_decision TO tournament_runtime;
  END IF;
END $$;
