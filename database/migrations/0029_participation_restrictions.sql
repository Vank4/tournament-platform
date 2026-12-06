-- CCR-019 local. No automatic no-show, debt creation authority, seed, waiver or account ban.
ALTER TABLE moderation.sanction ADD COLUMN participation_scope TEXT CHECK(participation_scope IN ('PLATFORM','GAME','TOURNAMENT','NON_PARTICIPATION')),
 ADD COLUMN participation_game_id UUID REFERENCES game.game(id),
 ADD COLUMN participation_instance_id UUID REFERENCES tournament.tournament_instance(id),
 ADD CHECK(participation_scope IS NULL OR sanction_type IN ('FEATURE_RESTRICTION','TOURNAMENT_SUSPENSION')),
 ADD CHECK(((participation_scope IS NULL AND participation_game_id IS NULL AND participation_instance_id IS NULL)
 OR (participation_scope IN ('PLATFORM','NON_PARTICIPATION') AND participation_game_id IS NULL AND participation_instance_id IS NULL)
 OR (participation_scope='GAME' AND participation_game_id IS NOT NULL AND participation_instance_id IS NULL)
 OR (participation_scope='TOURNAMENT' AND participation_game_id IS NULL AND participation_instance_id IS NOT NULL)) IS TRUE);
CREATE FUNCTION moderation.guard_participation_scope() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF (NEW.participation_scope,NEW.participation_game_id,NEW.participation_instance_id) IS DISTINCT FROM (OLD.participation_scope,OLD.participation_game_id,OLD.participation_instance_id)
 THEN RAISE EXCEPTION 'Sanction participation scope is immutable'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER immutable_participation_scope BEFORE UPDATE ON moderation.sanction FOR EACH ROW EXECUTE FUNCTION moderation.guard_participation_scope();
CREATE TABLE wallet.penalty_obligation (
 id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES identity.user_account(id), instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id),
 terms_id UUID NOT NULL REFERENCES tournament.registration_terms(id), policy_version TEXT NOT NULL CHECK(length(policy_version) BETWEEN 1 AND 128),
 source_kind TEXT NOT NULL CHECK(source_kind='CONFIRMED_PLAYER_FAULT_NO_SHOW'), source_ref UUID NOT NULL UNIQUE,
 principal_v BIGINT NOT NULL CHECK(principal_v>0), base_due_v BIGINT NOT NULL CHECK(base_due_v>=0), penalty_surplus_due_v BIGINT NOT NULL CHECK(penalty_surplus_due_v>=0),
 base_account_id UUID REFERENCES wallet.wallet_account(id), penalty_account_id UUID REFERENCES wallet.wallet_account(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), UNIQUE(id,user_id),
 CHECK(principal_v::numeric=base_due_v::numeric+penalty_surplus_due_v::numeric),
 CHECK((base_due_v=0 AND base_account_id IS NULL) OR (base_due_v>0 AND base_account_id IS NOT NULL)),
 CHECK((penalty_surplus_due_v=0 AND penalty_account_id IS NULL) OR (penalty_surplus_due_v>0 AND penalty_account_id IS NOT NULL))
);
CREATE TABLE wallet.penalty_obligation_payment (
 id UUID PRIMARY KEY, obligation_id UUID NOT NULL, user_id UUID NOT NULL, sequence INTEGER NOT NULL CHECK(sequence>0),
 amount_v BIGINT NOT NULL CHECK(amount_v>0), base_v BIGINT NOT NULL CHECK(base_v>=0), penalty_surplus_v BIGINT NOT NULL CHECK(penalty_surplus_v>=0),
 journal_id UUID NOT NULL UNIQUE REFERENCES wallet.ledger_transaction(id), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(obligation_id,user_id) REFERENCES wallet.penalty_obligation(id,user_id), UNIQUE(obligation_id,sequence),
 CHECK(amount_v::numeric=base_v::numeric+penalty_surplus_v::numeric)
);
CREATE FUNCTION wallet.lock_penalty_subject() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 PERFORM id FROM identity.user_account WHERE id=NEW.user_id FOR UPDATE;
 -- Assign AFTER the recipient lock, never before waiting on a concurrent registration.
 NEW.created_at:=clock_timestamp(); RETURN NEW;
END $$;
CREATE TRIGGER lock_penalty_obligation_subject BEFORE INSERT ON wallet.penalty_obligation FOR EACH ROW EXECUTE FUNCTION wallet.lock_penalty_subject();
CREATE TRIGGER lock_penalty_payment_subject BEFORE INSERT ON wallet.penalty_obligation_payment FOR EACH ROW EXECUTE FUNCTION wallet.lock_penalty_subject();
CREATE TRIGGER immutable_penalty_obligation BEFORE UPDATE OR DELETE ON wallet.penalty_obligation FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation();
CREATE TRIGGER immutable_penalty_payment BEFORE UPDATE OR DELETE ON wallet.penalty_obligation_payment FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation();
CREATE INDEX penalty_obligation_owner ON wallet.penalty_obligation(user_id,id);
CREATE FUNCTION wallet.check_penalty_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE o wallet.penalty_obligation%ROWTYPE; wallet_uuid UUID; actual JSONB; expected JSONB; n INTEGER; line_number INTEGER:=2;
 total NUMERIC; base_paid NUMERIC; surplus_paid NUMERIC; prior_base NUMERIC; count_rows INTEGER; max_sequence INTEGER;
BEGIN
 SELECT * INTO o FROM wallet.penalty_obligation WHERE id=NEW.obligation_id;
 SELECT sum(amount_v::numeric),sum(base_v::numeric),sum(penalty_surplus_v::numeric),count(*),max(sequence)
 INTO total,base_paid,surplus_paid,count_rows,max_sequence FROM wallet.penalty_obligation_payment WHERE obligation_id=o.id;
 SELECT COALESCE(sum(base_v::numeric),0) INTO prior_base FROM wallet.penalty_obligation_payment WHERE obligation_id=o.id AND sequence<NEW.sequence;
 IF total>o.principal_v OR base_paid>o.base_due_v OR surplus_paid>o.penalty_surplus_due_v OR count_rows<>max_sequence
 OR NEW.base_v<>LEAST(NEW.amount_v::numeric,o.base_due_v::numeric-prior_base) THEN RAISE EXCEPTION 'Invalid obligation payment totals or allocation'; END IF;
 SELECT id INTO wallet_uuid FROM wallet.wallet_account WHERE user_id=o.user_id AND account_type='USER' AND currency='FAKE_V';
 IF wallet_uuid IS NULL OR NOT EXISTS(SELECT 1 FROM wallet.ledger_transaction WHERE id=NEW.journal_id AND purpose='SANDBOX_PENALTY_PAYMENT' AND business_reference='PENALTY:'||o.id::text||':'||NEW.sequence::text)
 THEN RAISE EXCEPTION 'Invalid obligation payment source'; END IF;
 expected:=jsonb_build_array(jsonb_build_array(1,wallet_uuid::text,'AVAILABLE','DEBIT',NEW.amount_v::text));
 IF NEW.base_v>0 THEN
  IF NOT EXISTS(SELECT 1 FROM wallet.wallet_account WHERE id=o.base_account_id AND account_type='SANDBOX_CLEARING' AND currency='FAKE_V') OR EXISTS(SELECT 1 FROM wallet.sandbox_fund_account WHERE account_id=o.base_account_id) THEN RAISE EXCEPTION 'Unconfigured no-show allocation destination'; END IF;
  expected:=expected||jsonb_build_array(jsonb_build_array(line_number,o.base_account_id::text,'AVAILABLE','CREDIT',NEW.base_v::text)); line_number:=line_number+1;
 END IF;
 IF NEW.penalty_surplus_v>0 THEN
  IF NOT EXISTS(SELECT 1 FROM wallet.wallet_account WHERE id=o.penalty_account_id AND account_type='SANDBOX_CLEARING' AND currency='FAKE_V') OR EXISTS(SELECT 1 FROM wallet.sandbox_fund_account WHERE account_id=o.penalty_account_id) THEN RAISE EXCEPTION 'Unconfigured no-show allocation destination'; END IF;
  expected:=expected||jsonb_build_array(jsonb_build_array(line_number,o.penalty_account_id::text,'AVAILABLE','CREDIT',NEW.penalty_surplus_v::text));
 END IF;
 SELECT jsonb_agg(jsonb_build_array(line_no,account_id::text,bucket,direction,amount_v::text) ORDER BY line_no) INTO actual FROM wallet.ledger_entry WHERE transaction_id=NEW.journal_id;
 IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Obligation payment journal mismatch'; END IF; RETURN NULL;
END $$;
ALTER TABLE wallet.ledger_transaction DROP CONSTRAINT ledger_transaction_purpose_check;
ALTER TABLE wallet.ledger_transaction ADD CONSTRAINT ledger_transaction_purpose_check CHECK(purpose IN ('SANDBOX_TEST_FUNDING','SANDBOX_INTERNAL_MOVEMENT','TOURNAMENT_CAPTURE','TOURNAMENT_SETTLEMENT','SANDBOX_PENALTY_PAYMENT'));
CREATE CONSTRAINT TRIGGER canonical_penalty_payment AFTER INSERT ON wallet.penalty_obligation_payment DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet.check_penalty_payment();
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
 GRANT SELECT ON wallet.penalty_obligation,wallet.penalty_obligation_payment TO tournament_runtime;
 GRANT INSERT ON wallet.penalty_obligation_payment TO tournament_runtime;
 -- Deliberately NO runtime INSERT on obligations until confirmed no-show source integration.
END IF; END $$;
