-- Safe Alpha display reference only: no wallets, clearing accounts or credit seeds.
CREATE TABLE wallet.currency_config (
  code TEXT PRIMARY KEY CHECK (code='FAKE_V'),
  display_symbol TEXT NOT NULL CHECK (display_symbol='V'),
  reference_vnd_per_unit BIGINT NOT NULL CHECK (reference_vnd_per_unit>0),
  config_version TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode='SANDBOX'),
  real_money_enabled BOOLEAN NOT NULL CHECK (NOT real_money_enabled),
  cash_redeemable BOOLEAN NOT NULL CHECK (NOT cash_redeemable)
);
INSERT INTO wallet.currency_config VALUES ('FAKE_V','V',1000,'alpha-v1','SANDBOX',false,false);
CREATE TABLE wallet.wallet_account (
  id UUID PRIMARY KEY,
  user_id UUID UNIQUE REFERENCES identity.user_account(id),
  account_type TEXT NOT NULL CHECK (account_type IN ('USER','SANDBOX_CLEARING')),
  currency TEXT NOT NULL DEFAULT 'FAKE_V' REFERENCES wallet.currency_config(code),
  version BIGINT NOT NULL DEFAULT 1 CHECK (version>0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK ((account_type='USER' AND user_id IS NOT NULL) OR (account_type='SANDBOX_CLEARING' AND user_id IS NULL))
);
CREATE FUNCTION wallet.guard_wallet_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF current_user='tournament_runtime' AND NEW.account_type<>'USER' THEN
      RAISE EXCEPTION 'Runtime cannot provision system clearing accounts';
    END IF;
  ELSE
    IF (NEW.id,NEW.user_id,NEW.account_type,NEW.currency,NEW.created_at)
      IS DISTINCT FROM (OLD.id,OLD.user_id,OLD.account_type,OLD.currency,OLD.created_at)
      OR NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'Immutable wallet identity or invalid version'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_wallet_identity BEFORE INSERT OR UPDATE ON wallet.wallet_account
  FOR EACH ROW EXECUTE FUNCTION wallet.guard_wallet_identity();
CREATE TABLE wallet.ledger_transaction (
  id UUID PRIMARY KEY,
  business_reference TEXT NOT NULL UNIQUE CHECK (business_reference ~ '^[A-Za-z0-9_.:-]{1,128}$'),
  request_hash TEXT NOT NULL CHECK (request_hash ~ '^[a-f0-9]{64}$'),
  purpose TEXT NOT NULL CHECK (purpose IN ('SANDBOX_TEST_FUNDING','SANDBOX_INTERNAL_MOVEMENT')),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  creation_xid XID8 NOT NULL DEFAULT pg_current_xact_id()
);
CREATE TABLE wallet.ledger_entry (
  seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
  transaction_id UUID NOT NULL REFERENCES wallet.ledger_transaction(id),
  line_no INTEGER NOT NULL CHECK (line_no BETWEEN 1 AND 100),
  account_id UUID NOT NULL REFERENCES wallet.wallet_account(id),
  bucket TEXT NOT NULL CHECK (bucket IN ('AVAILABLE','HELD','PENDING_WITHDRAW')),
  direction TEXT NOT NULL CHECK (direction IN ('DEBIT','CREDIT')),
  amount_v BIGINT NOT NULL CHECK (amount_v>0),
  PRIMARY KEY(transaction_id,line_no)
);
CREATE INDEX wallet_ledger_owner_cursor_idx ON wallet.ledger_entry(account_id,seq DESC);
CREATE FUNCTION wallet.reject_ledger_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Committed ledger and currency configuration are immutable'; END $$;
CREATE TRIGGER immutable_ledger_transaction BEFORE UPDATE OR DELETE ON wallet.ledger_transaction
  FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation();
CREATE TRIGGER immutable_ledger_entry BEFORE UPDATE OR DELETE ON wallet.ledger_entry
  FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation();
CREATE TRIGGER immutable_currency_config BEFORE UPDATE OR DELETE ON wallet.currency_config
  FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation();
CREATE FUNCTION wallet.lock_ledger_entry_account() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE creating_xid XID8;
BEGIN
  SELECT creation_xid INTO creating_xid FROM wallet.ledger_transaction WHERE id=NEW.transaction_id;
  IF creating_xid IS DISTINCT FROM pg_current_xact_id() THEN
    RAISE EXCEPTION 'Committed journal is closed to additional entries';
  END IF;
  PERFORM id FROM wallet.wallet_account WHERE id=NEW.account_id FOR UPDATE;
  RETURN NEW;
END $$;
CREATE TRIGGER lock_ledger_entry_account BEFORE INSERT ON wallet.ledger_entry
  FOR EACH ROW EXECUTE FUNCTION wallet.lock_ledger_entry_account();
CREATE FUNCTION wallet.check_balanced_journal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE journal_id UUID; line_count INTEGER; signed_total NUMERIC;
BEGIN
  IF TG_TABLE_NAME='ledger_transaction' THEN journal_id=NEW.id; ELSE journal_id=NEW.transaction_id; END IF;
  SELECT count(*),COALESCE(sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END),0)
    INTO line_count,signed_total FROM wallet.ledger_entry WHERE transaction_id=journal_id;
  IF line_count<2 OR line_count>100 OR signed_total<>0 THEN
    RAISE EXCEPTION 'Ledger transaction must have 2..100 balanced lines';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER balanced_journal_header AFTER INSERT ON wallet.ledger_transaction
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet.check_balanced_journal();
CREATE CONSTRAINT TRIGGER balanced_journal_entries AFTER INSERT ON wallet.ledger_entry
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet.check_balanced_journal();
CREATE FUNCTION wallet.check_user_bucket_balances() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS(SELECT 1 FROM wallet.wallet_account WHERE id=NEW.account_id AND account_type='USER') AND EXISTS(
    SELECT 1 FROM wallet.ledger_entry WHERE account_id=NEW.account_id GROUP BY bucket
      HAVING sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END)<0
      OR sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END)>9223372036854775807::numeric)
    THEN RAISE EXCEPTION 'User wallet buckets cannot be negative or overflow'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER nonnegative_wallet_buckets AFTER INSERT ON wallet.ledger_entry
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet.check_user_bucket_balances();
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
    GRANT USAGE ON SCHEMA wallet TO tournament_runtime;
    GRANT SELECT ON wallet.currency_config,wallet.wallet_account,wallet.ledger_transaction,wallet.ledger_entry TO tournament_runtime;
    GRANT INSERT (id,user_id,account_type,currency) ON wallet.wallet_account TO tournament_runtime;
    GRANT UPDATE (version) ON wallet.wallet_account TO tournament_runtime;
    GRANT INSERT (id,business_reference,request_hash,purpose) ON wallet.ledger_transaction TO tournament_runtime;
    GRANT INSERT (transaction_id,line_no,account_id,bucket,direction,amount_v) ON wallet.ledger_entry TO tournament_runtime;
    GRANT USAGE ON SEQUENCE wallet.ledger_entry_seq_seq TO tournament_runtime;
  END IF;
END $$;
