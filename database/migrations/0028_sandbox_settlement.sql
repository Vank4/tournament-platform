-- CCR-018 local only. No funding, grants to people, policy defaults or historical backfill.
ALTER TABLE tournament.tournament_roster_member ADD COLUMN prize_eligible BOOLEAN;
CREATE FUNCTION tournament.guard_prize_eligibility() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NEW.prize_eligible IS DISTINCT FROM OLD.prize_eligible THEN RAISE EXCEPTION 'Locked prize eligibility is immutable'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER immutable_prize_eligibility BEFORE UPDATE ON tournament.tournament_roster_member FOR EACH ROW EXECUTE FUNCTION tournament.guard_prize_eligibility();
CREATE FUNCTION tournament.lock_prize_policy_parent() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='UPDATE' AND NEW.pricing_plan_id<>OLD.pricing_plan_id THEN RAISE EXCEPTION 'Prize policy ownership is immutable'; END IF;
 IF TG_OP='DELETE' THEN PERFORM id FROM tournament.pricing_plan WHERE id=OLD.pricing_plan_id FOR UPDATE; RETURN OLD;
 ELSE PERFORM id FROM tournament.pricing_plan WHERE id=NEW.pricing_plan_id FOR UPDATE; RETURN NEW; END IF;
END $$;
CREATE TRIGGER lock_prize_policy_parent BEFORE INSERT OR UPDATE OR DELETE ON tournament.prize_rule_position FOR EACH ROW EXECUTE FUNCTION tournament.lock_prize_policy_parent();
-- Shared recipient lock protocol: state/expiry changes cannot race a sandbox payout check.
CREATE FUNCTION moderation.lock_financial_sanction_subject() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='UPDATE' AND NEW.subject_user_id<>OLD.subject_user_id THEN RAISE EXCEPTION 'Sanction subject is immutable'; END IF;
 IF TG_OP='DELETE' THEN PERFORM id FROM identity.user_account WHERE id=OLD.subject_user_id FOR UPDATE; RETURN OLD;
 ELSE PERFORM id FROM identity.user_account WHERE id=NEW.subject_user_id FOR UPDATE; RETURN NEW; END IF;
END $$;
CREATE TRIGGER lock_financial_sanction_subject BEFORE INSERT OR UPDATE OR DELETE ON moderation.sanction FOR EACH ROW EXECUTE FUNCTION moderation.lock_financial_sanction_subject();
CREATE TABLE wallet.sandbox_fund_account (
 instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id), bucket TEXT NOT NULL CHECK(bucket IN ('REVENUE','PRIZE','OPERATOR','PLATFORM')),
 account_id UUID NOT NULL UNIQUE REFERENCES wallet.wallet_account(id), PRIMARY KEY(instance_id,bucket)
);
CREATE TABLE wallet.sandbox_capture (
 instance_id UUID PRIMARY KEY REFERENCES tournament.tournament_instance(id), queue_id UUID NOT NULL UNIQUE REFERENCES tournament.queue(id),
 terms_id UUID NOT NULL REFERENCES tournament.registration_terms(id), terms_hash TEXT NOT NULL CHECK(terms_hash ~ '^[a-f0-9]{64}$'),
 source_hash TEXT NOT NULL CHECK(source_hash ~ '^[a-f0-9]{64}$'), source JSONB NOT NULL CHECK(jsonb_typeof(source)='object'),
 receipt JSONB NOT NULL, captured_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet.sandbox_capture_item (
 instance_id UUID NOT NULL REFERENCES wallet.sandbox_capture(instance_id), hold_id UUID PRIMARY KEY REFERENCES wallet.participation_hold(id),
 user_id UUID NOT NULL REFERENCES identity.user_account(id), account_id UUID NOT NULL REFERENCES wallet.wallet_account(id), amount_v BIGINT NOT NULL CHECK(amount_v>0),
 original_journal_id UUID NOT NULL REFERENCES wallet.ledger_transaction(id), capture_journal_id UUID NOT NULL UNIQUE REFERENCES wallet.ledger_transaction(id)
);
ALTER TABLE wallet.participation_hold ADD COLUMN capture_transaction_id UUID REFERENCES wallet.ledger_transaction(id);
CREATE TABLE wallet.sandbox_allocation (
 instance_id UUID PRIMARY KEY REFERENCES wallet.sandbox_capture(instance_id), journal_id UUID NOT NULL UNIQUE REFERENCES wallet.ledger_transaction(id),
 prize_v BIGINT NOT NULL CHECK(prize_v>=0), operator_v BIGINT NOT NULL CHECK(operator_v>=0), platform_v BIGINT NOT NULL CHECK(platform_v>=0),
 receipt JSONB NOT NULL, allocated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet.sandbox_entitlement (
 id UUID PRIMARY KEY, instance_id UUID NOT NULL REFERENCES wallet.sandbox_capture(instance_id), kind TEXT NOT NULL CHECK(kind IN ('PRIZE','OPERATOR')),
 source_id UUID NOT NULL, user_id UUID NOT NULL REFERENCES identity.user_account(id), amount_v BIGINT NOT NULL CHECK(amount_v>0), placement INTEGER CHECK(placement>=1),
 source_hash TEXT NOT NULL CHECK(source_hash ~ '^[a-f0-9]{64}$'), UNIQUE(instance_id,kind,source_id,user_id)
);
CREATE TABLE wallet.sandbox_distribution (
 instance_id UUID PRIMARY KEY REFERENCES wallet.sandbox_capture(instance_id), result_hash TEXT NOT NULL CHECK(result_hash ~ '^[a-f0-9]{64}$'),
 plan_hash TEXT NOT NULL CHECK(plan_hash ~ '^[a-f0-9]{64}$'), awards JSONB NOT NULL CHECK(jsonb_typeof(awards)='array')
);
CREATE UNIQUE INDEX one_sandbox_commission_per_assignment ON wallet.sandbox_entitlement(source_id) WHERE kind='OPERATOR';
CREATE TABLE wallet.sandbox_payment (
 entitlement_id UUID PRIMARY KEY REFERENCES wallet.sandbox_entitlement(id), journal_id UUID NOT NULL UNIQUE REFERENCES wallet.ledger_transaction(id),
 paid_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet.sandbox_financial_finality (
 instance_id UUID PRIMARY KEY REFERENCES wallet.sandbox_capture(instance_id), terms_id UUID NOT NULL REFERENCES tournament.registration_terms(id),
 terms_hash TEXT NOT NULL CHECK(terms_hash ~ '^[a-f0-9]{64}$'), result_hash TEXT NOT NULL CHECK(result_hash ~ '^[a-f0-9]{64}$'),
 proof_hash TEXT NOT NULL CHECK(proof_hash ~ '^[a-f0-9]{64}$'), receipt JSONB NOT NULL, settled_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet.sandbox_finance_attention (
 instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id), reason_code TEXT NOT NULL,
 fingerprint TEXT NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(instance_id,fingerprint)
);
CREATE FUNCTION wallet.provision_sandbox_fund_accounts(instance_uuid UUID) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE kind TEXT; account_uuid UUID;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('sandbox-fund:'||instance_uuid::text,0));
 PERFORM id FROM tournament.tournament_instance WHERE id=instance_uuid; IF NOT FOUND THEN RAISE EXCEPTION 'Unknown instance'; END IF;
 FOREACH kind IN ARRAY ARRAY['REVENUE','PRIZE','OPERATOR','PLATFORM'] LOOP
  IF NOT EXISTS(SELECT 1 FROM wallet.sandbox_fund_account WHERE instance_id=instance_uuid AND bucket=kind) THEN
   account_uuid:=gen_random_uuid();
   INSERT INTO wallet.wallet_account(id,account_type,currency) VALUES(account_uuid,'SANDBOX_CLEARING','FAKE_V');
   INSERT INTO wallet.sandbox_fund_account(instance_id,bucket,account_id) VALUES(instance_uuid,kind,account_uuid);
  END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION wallet.provision_sandbox_fund_accounts(UUID) FROM PUBLIC;
CREATE FUNCTION wallet.check_sandbox_escrow_balance() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM wallet.sandbox_fund_account WHERE account_id=NEW.account_id) AND EXISTS(
  SELECT 1 FROM wallet.ledger_entry WHERE account_id=NEW.account_id GROUP BY bucket
  HAVING sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END)<0 OR sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END)>9223372036854775807::numeric)
 THEN RAISE EXCEPTION 'Sandbox escrow cannot be negative or overflow'; END IF; RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER nonnegative_sandbox_escrow AFTER INSERT ON wallet.ledger_entry DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet.check_sandbox_escrow_balance();
DO $$ DECLARE tbl TEXT; BEGIN
 FOREACH tbl IN ARRAY ARRAY['sandbox_fund_account','sandbox_capture','sandbox_capture_item','sandbox_allocation','sandbox_distribution','sandbox_entitlement','sandbox_payment','sandbox_financial_finality','sandbox_finance_attention'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_sandbox_record BEFORE UPDATE OR DELETE ON wallet.%I FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation()',tbl);
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
   EXECUTE format('GRANT SELECT ON wallet.%I TO tournament_runtime',tbl);
   IF tbl<>'sandbox_fund_account' THEN EXECUTE format('GRANT INSERT ON wallet.%I TO tournament_runtime',tbl); END IF;
  END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
  GRANT EXECUTE ON FUNCTION wallet.provision_sandbox_fund_accounts(UUID) TO tournament_runtime;
 END IF;
END $$;
