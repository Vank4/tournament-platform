CREATE TABLE identity.user_account (
  id UUID PRIMARY KEY,
  canonical_email TEXT NOT NULL UNIQUE,
  email_verified_at TIMESTAMPTZ,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE','RESTRICTED','TEMPORARILY_SUSPENDED','PERMANENTLY_BANNED')),
  version BIGINT NOT NULL DEFAULT 1 CHECK (version > 0)
);
CREATE TABLE identity.rule_document (
  rule_type TEXT NOT NULL CHECK (rule_type IN ('COMMUNITY_RULES','PLAYER_CODE_OF_CONDUCT','OPERATOR_CODE_OF_CONDUCT')),
  version TEXT NOT NULL CHECK (length(version) > 0),
  effective_from TIMESTAMPTZ NOT NULL,
  content_ref TEXT NOT NULL,
  content_hash TEXT NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),
  required BOOLEAN NOT NULL,
  PRIMARY KEY (rule_type, version),
  UNIQUE (rule_type, effective_from),
  UNIQUE (rule_type, version, content_hash)
);
CREATE TABLE identity.rule_acceptance (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  rule_type TEXT NOT NULL,
  rule_version TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL,
  UNIQUE (user_id, rule_type, rule_version),
  FOREIGN KEY (rule_type, rule_version, content_hash)
    REFERENCES identity.rule_document(rule_type, version, content_hash)
);
CREATE FUNCTION identity.reject_immutable_rule_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Rule documents and acceptances are immutable';
END
$$;
CREATE TRIGGER immutable_rule_document BEFORE UPDATE OR DELETE ON identity.rule_document
  FOR EACH ROW EXECUTE FUNCTION identity.reject_immutable_rule_change();
CREATE TRIGGER immutable_rule_acceptance BEFORE UPDATE OR DELETE ON identity.rule_acceptance
  FOR EACH ROW EXECUTE FUNCTION identity.reject_immutable_rule_change();
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
    GRANT USAGE ON SCHEMA identity TO tournament_runtime;
    GRANT SELECT ON identity.user_account, identity.rule_document, identity.rule_acceptance TO tournament_runtime;
    GRANT UPDATE (version) ON identity.user_account TO tournament_runtime;
    GRANT INSERT ON identity.rule_acceptance TO tournament_runtime;
  END IF;
END
$$;
