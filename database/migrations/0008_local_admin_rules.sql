-- Local-only RULES_ADMIN capability. No account is promoted or rule seeded.
CREATE TABLE identity.local_rules_admin (
  user_id UUID PRIMARY KEY REFERENCES identity.user_account(id),
  secret_cipher TEXT NOT NULL,
  last_step BIGINT NOT NULL DEFAULT -1,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE identity.local_admin_session (
  session_id UUID PRIMARY KEY REFERENCES identity.session(id),
  verified_until TIMESTAMPTZ NOT NULL
);
CREATE TABLE identity.rule_draft (
  id UUID PRIMARY KEY,
  rule_type TEXT NOT NULL CHECK (rule_type IN ('COMMUNITY_RULES','PLAYER_CODE_OF_CONDUCT','OPERATOR_CODE_OF_CONDUCT')),
  rule_version TEXT NOT NULL CHECK (length(rule_version) BETWEEN 1 AND 128),
  content TEXT NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 60000),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision>0),
  created_by UUID NOT NULL REFERENCES identity.user_account(id),
  updated_by UUID NOT NULL REFERENCES identity.user_account(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ,
  effective_from TIMESTAMPTZ,
  CHECK ((published_at IS NULL) = (effective_from IS NULL))
);
CREATE FUNCTION identity.guard_published_draft() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.published_at IS NOT NULL THEN RAISE EXCEPTION 'Published drafts are immutable'; END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER immutable_published_draft BEFORE UPDATE OR DELETE ON identity.rule_draft
  FOR EACH ROW EXECUTE FUNCTION identity.guard_published_draft();
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
    GRANT SELECT ON identity.local_rules_admin TO tournament_runtime;
    GRANT UPDATE (last_step) ON identity.local_rules_admin TO tournament_runtime;
    GRANT SELECT,INSERT,UPDATE ON identity.local_admin_session TO tournament_runtime;
    GRANT SELECT,INSERT ON identity.rule_draft,identity.rule_document,identity.rule_document_content TO tournament_runtime;
    GRANT UPDATE (rule_type,rule_version,content,revision,updated_by,updated_at,published_at,effective_from)
      ON identity.rule_draft TO tournament_runtime;
  END IF;
END $$;
