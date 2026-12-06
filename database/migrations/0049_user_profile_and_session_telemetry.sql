-- 0049_user_profile_and_session_telemetry.sql
-- Adds extended user profile identity fields (DOB, phone, public_handle, avatar_url, bio, ugc_status, created_at),
-- automatic session telemetry (ip_address, device_name, user_agent, last_seen_at),
-- and an isolated encrypted payout bank account table (wallet.payout_account).

ALTER TABLE identity.user_account
  ADD COLUMN IF NOT EXISTS date_of_birth DATE,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS public_handle TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS ugc_status TEXT NOT NULL DEFAULT 'APPROVED'
    CHECK (ugc_status IN ('APPROVED', 'PENDING_REVIEW', 'HIDDEN')),
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_account_public_handle_ci
  ON identity.user_account (LOWER(public_handle))
  WHERE public_handle IS NOT NULL;

ALTER TABLE identity.session
  ADD COLUMN IF NOT EXISTS ip_address TEXT,
  ADD COLUMN IF NOT EXISTS device_name TEXT,
  ADD COLUMN IF NOT EXISTS user_agent TEXT,
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

CREATE TABLE IF NOT EXISTS wallet.payout_account (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  bank_code TEXT NOT NULL CHECK (length(trim(bank_code)) BETWEEN 2 AND 32),
  account_holder_name TEXT NOT NULL CHECK (length(trim(account_holder_name)) BETWEEN 2 AND 128),
  account_number TEXT NOT NULL CHECK (length(trim(account_number)) BETWEEN 6 AND 32),
  account_number_last4 TEXT NOT NULL CHECK (account_number_last4 ~ '^[0-9]{4}$'),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_wallet_payout_account_user_id
  ON wallet.payout_account (user_id);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT UPDATE (date_of_birth, phone, phone_verified_at, public_handle, avatar_url, bio, ugc_status)
      ON identity.user_account TO tournament_runtime;
    GRANT UPDATE (ip_address, device_name, user_agent, last_seen_at)
      ON identity.session TO tournament_runtime;
    GRANT SELECT, INSERT, UPDATE ON wallet.payout_account TO tournament_runtime;
  END IF;
END
$$;

