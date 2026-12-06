-- Local Player Auth prototype. No staff roles/MFA or production policy implied.
ALTER TABLE identity.user_account ADD COLUMN email TEXT;
ALTER TABLE identity.user_account ADD COLUMN username TEXT;
CREATE TABLE identity.credential (
  user_id UUID PRIMARY KEY REFERENCES identity.user_account(id),
  password_hash TEXT NOT NULL
);
CREATE TABLE identity.email_verification (
  token_hash TEXT PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ
);
CREATE INDEX verification_user ON identity.email_verification(user_id);
CREATE TABLE identity.session (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);
CREATE INDEX identity_session_user_idx ON identity.session(user_id);
CREATE TABLE identity.refresh_token (
  token_hash TEXT PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  session_id UUID NOT NULL REFERENCES identity.session(id),
  consumed_at TIMESTAMPTZ
);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
    GRANT INSERT ON identity.user_account TO tournament_runtime;
    GRANT UPDATE (email_verified_at) ON identity.user_account TO tournament_runtime;
    GRANT SELECT, INSERT ON identity.credential, identity.email_verification,
      identity.session, identity.refresh_token TO tournament_runtime;
    GRANT UPDATE (consumed_at) ON identity.email_verification, identity.refresh_token TO tournament_runtime;
    GRANT UPDATE (revoked_at) ON identity.session TO tournament_runtime;
  END IF;
END
$$;
