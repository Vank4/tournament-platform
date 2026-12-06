-- CCR-046: one source-bound sandbox paid-final correction per instance.

CREATE TABLE wallet.paid_correction_execution (
 plan_id UUID PRIMARY KEY REFERENCES wallet.paid_correction_budget_approval(plan_id),proposal_id UUID NOT NULL UNIQUE REFERENCES tournament.result_correction_proposal(id),
 instance_id UUID NOT NULL UNIQUE REFERENCES wallet.sandbox_financial_finality(instance_id),executor_id UUID NOT NULL REFERENCES identity.user_account(id),session_id UUID NOT NULL REFERENCES identity.session(id),created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet.paid_correction_payment (
 plan_id UUID NOT NULL REFERENCES wallet.paid_correction_execution(plan_id),user_id UUID NOT NULL REFERENCES identity.user_account(id),account_id UUID NOT NULL REFERENCES wallet.wallet_account(id),amount_v BIGINT NOT NULL CHECK(amount_v>0),journal_id UUID NOT NULL UNIQUE REFERENCES wallet.ledger_transaction(id),PRIMARY KEY(plan_id,user_id)
);
CREATE TABLE tournament.registration_result_revision (
 instance_id UUID PRIMARY KEY REFERENCES tournament.tournament_instance(id),correction_id UUID NOT NULL UNIQUE REFERENCES tournament.result_correction(id),prior_result_hash TEXT NOT NULL,result_hash TEXT NOT NULL CHECK(result_hash~'^[a-f0-9]{64}$'),created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet.paid_correction_finality (
 plan_id UUID PRIMARY KEY REFERENCES wallet.paid_correction_execution(plan_id),instance_id UUID NOT NULL UNIQUE REFERENCES wallet.sandbox_financial_finality(instance_id),original_proof_hash TEXT NOT NULL,proof_hash TEXT NOT NULL CHECK(proof_hash~'^[a-f0-9]{64}$'),result_hash TEXT NOT NULL CHECK(result_hash~'^[a-f0-9]{64}$'),receipt JSONB NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION wallet.guard_paid_execution() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p wallet.paid_correction_plan%ROWTYPE; a wallet.paid_correction_budget_approval%ROWTYPE; source JSONB; match_uuid UUID; available NUMERIC; reserved NUMERIC;
BEGIN
 SELECT * INTO p FROM wallet.paid_correction_plan WHERE id=NEW.plan_id;
 SELECT * INTO a FROM wallet.paid_correction_budget_approval WHERE plan_id=p.id;
 source:=wallet.paid_correction_budget_source(p.proposal_id);match_uuid:=(source->>'match_id')::uuid;
 PERFORM id FROM wallet.wallet_account WHERE id=p.funding_account_id FOR UPDATE;
 IF p.id IS NULL OR a.plan_id IS NULL OR source IS DISTINCT FROM p.assessment OR NEW.proposal_id IS DISTINCT FROM p.proposal_id OR NEW.instance_id IS DISTINCT FROM p.instance_id
 OR NOT wallet.paid_correction_budget_staff(NEW.executor_id,NEW.session_id,match_uuid) OR NOT wallet.paid_correction_budget_staff(p.maker_id,p.session_id,match_uuid) OR NOT wallet.paid_correction_budget_staff(a.checker_id,a.session_id,match_uuid)
 OR EXISTS(SELECT 1 FROM wallet.paid_correction_budget_release WHERE plan_id=p.id)
 THEN RAISE EXCEPTION 'Current approved exact sandbox source required' USING ERRCODE='P0046';END IF;
 SELECT COALESCE(sum(CASE direction WHEN 'CREDIT' THEN amount_v ELSE -amount_v END),0) INTO available FROM wallet.ledger_entry WHERE account_id=p.funding_account_id AND bucket='AVAILABLE';
 -- Payment journals already posted in this transaction: reconstruct pre-execution available.
 SELECT COALESCE(sum(q.amount_v),0) INTO reserved FROM wallet.paid_correction_budget_approval b JOIN wallet.paid_correction_plan q ON q.id=b.plan_id WHERE q.funding_account_id=p.funding_account_id AND NOT EXISTS(SELECT 1 FROM wallet.paid_correction_budget_release r WHERE r.plan_id=q.id) AND NOT EXISTS(SELECT 1 FROM wallet.paid_correction_execution x WHERE x.plan_id=q.id);
 IF available<0 OR available+p.amount_v<reserved THEN RAISE EXCEPTION 'Approved budgets lack funding' USING ERRCODE='P0046';END IF;
 NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guard_paid_execution BEFORE INSERT ON wallet.paid_correction_execution FOR EACH ROW EXECUTE FUNCTION wallet.guard_paid_execution();
CREATE FUNCTION wallet.guard_paid_correction_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p wallet.paid_correction_plan%ROWTYPE; x wallet.paid_correction_execution%ROWTYPE; amount_text TEXT; journal UUID;
BEGIN
 SELECT * INTO x FROM wallet.paid_correction_execution WHERE plan_id=NEW.plan_id;SELECT * INTO p FROM wallet.paid_correction_plan WHERE id=x.plan_id;
 SELECT r->>'increase_v' INTO amount_text FROM jsonb_array_elements(p.assessment->'recipients') r WHERE r->>'user_id'=NEW.user_id::text;
 IF x.plan_id IS NULL OR amount_text IS NULL OR amount_text='0' OR NEW.amount_v IS DISTINCT FROM amount_text::bigint OR NOT EXISTS(SELECT 1 FROM wallet.wallet_account WHERE id=NEW.account_id AND user_id=NEW.user_id AND account_type='USER' AND currency='FAKE_V') THEN RAISE EXCEPTION 'Exact approved positive recipient required' USING ERRCODE='P0046';END IF;
 journal:=wallet.require_exception_journal('PC_PAY:'||x.proposal_id::text||':'||NEW.user_id::text,'TOURNAMENT_SETTLEMENT',jsonb_build_array(jsonb_build_array(1,p.funding_account_id::text,'AVAILABLE','DEBIT',amount_text),jsonb_build_array(2,NEW.account_id::text,'AVAILABLE','CREDIT',amount_text)));
 IF journal IS DISTINCT FROM NEW.journal_id THEN RAISE EXCEPTION 'Compensation journal mismatch' USING ERRCODE='P0046';END IF;RETURN NEW;
END $$;
CREATE TRIGGER guard_paid_payment BEFORE INSERT ON wallet.paid_correction_payment FOR EACH ROW EXECUTE FUNCTION wallet.guard_paid_correction_payment();
CREATE FUNCTION tournament.guard_registration_result_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM wallet.paid_correction_execution x JOIN wallet.paid_correction_plan p ON p.id=x.plan_id JOIN tournament.result_correction c ON c.id=x.proposal_id WHERE x.instance_id=NEW.instance_id AND c.id=NEW.correction_id AND p.assessment->>'result_set_hash'=NEW.prior_result_hash)
 THEN RAISE EXCEPTION 'Executed reviewed result revision required' USING ERRCODE='P0046';END IF;RETURN NEW;
END $$;
CREATE TRIGGER guard_registration_result_revision BEFORE INSERT ON tournament.registration_result_revision FOR EACH ROW EXECUTE FUNCTION tournament.guard_registration_result_revision();
CREATE FUNCTION wallet.guard_paid_correction_finality() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM wallet.paid_correction_execution x JOIN wallet.sandbox_financial_finality f ON f.instance_id=x.instance_id JOIN tournament.registration_result_revision r ON r.instance_id=x.instance_id AND r.correction_id=x.proposal_id WHERE x.plan_id=NEW.plan_id AND x.instance_id=NEW.instance_id AND f.proof_hash=NEW.original_proof_hash AND r.result_hash=NEW.result_hash)
 OR NEW.receipt->>'proof_hash' IS DISTINCT FROM NEW.proof_hash OR NEW.receipt->>'result_set_hash' IS DISTINCT FROM NEW.result_hash OR NEW.receipt->>'plan_id' IS DISTINCT FROM NEW.plan_id::text
 THEN RAISE EXCEPTION 'Complete revised finality required' USING ERRCODE='P0046';END IF;RETURN NEW;
END $$;
CREATE TRIGGER guard_paid_correction_finality BEFORE INSERT ON wallet.paid_correction_finality FOR EACH ROW EXECUTE FUNCTION wallet.guard_paid_correction_finality();
CREATE FUNCTION wallet.block_executed_budget_release() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM wallet.paid_correction_execution WHERE plan_id=NEW.plan_id) THEN RAISE EXCEPTION 'Executed budget cannot release' USING ERRCODE='P0046';END IF;RETURN NEW;
END $$;
CREATE TRIGGER block_executed_budget_release BEFORE INSERT ON wallet.paid_correction_budget_release FOR EACH ROW EXECUTE FUNCTION wallet.block_executed_budget_release();
CREATE FUNCTION wallet.complete_paid_correction() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p wallet.paid_correction_plan%ROWTYPE; n INTEGER;
BEGIN
 SELECT * INTO p FROM wallet.paid_correction_plan WHERE id=NEW.plan_id;SELECT count(*) INTO n FROM jsonb_array_elements(p.assessment->'recipients') r WHERE (r->>'increase_v')::bigint>0;
 IF (SELECT count(*) FROM wallet.paid_correction_payment WHERE plan_id=p.id)<>n OR (SELECT COALESCE(sum(amount_v),0) FROM wallet.paid_correction_payment WHERE plan_id=p.id)<>p.amount_v OR NOT EXISTS(SELECT 1 FROM wallet.paid_correction_finality WHERE plan_id=p.id) OR NOT EXISTS(SELECT 1 FROM tournament.result_correction WHERE id=NEW.proposal_id)
 THEN RAISE EXCEPTION 'Atomic payments, result, statistics and revised finality required' USING ERRCODE='P0046';END IF;RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER complete_paid_correction AFTER INSERT ON wallet.paid_correction_execution DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet.complete_paid_correction();
CREATE VIEW tournament.effective_registration_finalization AS
 SELECT t.instance_id,COALESCE(r.result_hash,t.source_hash) AS source_hash FROM tournament.registration_lifecycle_transition t LEFT JOIN tournament.registration_result_revision r ON r.instance_id=t.instance_id WHERE t.action='FINALIZE';
CREATE VIEW wallet.effective_sandbox_financial_finality AS
 SELECT f.instance_id,f.terms_id,f.terms_hash,COALESCE(r.result_hash,f.result_hash) AS result_hash,COALESCE(r.proof_hash,f.proof_hash) AS proof_hash,COALESCE(r.receipt,f.receipt) AS receipt FROM wallet.sandbox_financial_finality f LEFT JOIN wallet.paid_correction_finality r ON r.instance_id=f.instance_id;
DO $$ DECLARE name TEXT;BEGIN
 FOREACH name IN ARRAY ARRAY['wallet.paid_correction_execution','wallet.paid_correction_payment','wallet.paid_correction_finality','tournament.registration_result_revision'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_paid_correction BEFORE UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation()',name);
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN EXECUTE format('GRANT SELECT,INSERT ON %s TO tournament_runtime',name);END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN GRANT SELECT ON tournament.effective_registration_finalization,wallet.effective_sandbox_financial_finality TO tournament_runtime;END IF;
END $$;
