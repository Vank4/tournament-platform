-- CCR-025. No mock PUSH/PF, arbitrary debt grant, AVAILABLE collection or completion authority.
CREATE TABLE wallet.no_show_settlement (
 id UUID PRIMARY KEY, instance_id UUID NOT NULL UNIQUE REFERENCES tournament.tournament_instance(id),
 outcome_id UUID NOT NULL UNIQUE REFERENCES tournament.no_show_outcome(id), source JSONB NOT NULL,
 source_hash TEXT NOT NULL CHECK(source_hash~'^[a-f0-9]{64}$'), creation_xid XID8 NOT NULL DEFAULT pg_current_xact_id(),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet.no_show_revenue_account (
 settlement_id UUID NOT NULL REFERENCES wallet.no_show_settlement(id),
 kind TEXT NOT NULL CHECK(kind IN ('BASE_TEAM_REVENUE','NO_SHOW_PENALTY_REVENUE')),
 account_id UUID NOT NULL UNIQUE REFERENCES wallet.wallet_account(id), PRIMARY KEY(settlement_id,kind)
);
CREATE TABLE wallet.no_show_settlement_item (
 settlement_id UUID NOT NULL REFERENCES wallet.no_show_settlement(id), roster_id UUID NOT NULL,
 user_id UUID NOT NULL REFERENCES identity.user_account(id), hold_id UUID NOT NULL UNIQUE REFERENCES wallet.participation_hold(id),
 action TEXT NOT NULL CHECK(action IN ('REFUND','FORFEIT')), amount_v BIGINT NOT NULL CHECK(amount_v>0),
 journal_id UUID NOT NULL UNIQUE REFERENCES wallet.ledger_transaction(id), obligation_id UUID UNIQUE REFERENCES wallet.penalty_obligation(id),
 PRIMARY KEY(settlement_id,roster_id)
);
CREATE TABLE wallet.no_show_finance_attention (
 instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id), fingerprint TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(instance_id,fingerprint)
);
CREATE FUNCTION wallet.guard_no_show_header() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE o tournament.no_show_outcome%ROWTYPE; BEGIN
 SELECT * INTO o FROM tournament.no_show_outcome WHERE id=NEW.outcome_id;
 PERFORM id FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 IF o.instance_id IS DISTINCT FROM NEW.instance_id OR o.source IS DISTINCT FROM NEW.source OR o.source_hash IS DISTINCT FROM NEW.source_hash
 OR (o.source->'pricing'->>'fee_v')::bigint<=0 OR EXISTS(SELECT 1 FROM wallet.sandbox_capture WHERE instance_id=NEW.instance_id)
 OR EXISTS(SELECT 1 FROM wallet.tournament_fund WHERE tournament_instance_id=NEW.instance_id)
 THEN RAISE EXCEPTION 'Sealed paid no-show source required' USING ERRCODE='P0026'; END IF;
 NEW.creation_xid:=pg_current_xact_id();NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guarded_no_show_header BEFORE INSERT ON wallet.no_show_settlement FOR EACH ROW EXECUTE FUNCTION wallet.guard_no_show_header();
CREATE FUNCTION wallet.provision_no_show_revenue(settlement_uuid UUID) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE h wallet.no_show_settlement%ROWTYPE; kind_text TEXT; account_uuid UUID; BEGIN
 SELECT * INTO h FROM wallet.no_show_settlement WHERE id=settlement_uuid;
 IF h.id IS NULL OR h.creation_xid<>pg_current_xact_id() THEN RAISE EXCEPTION 'Creation transaction required'; END IF;
 FOR kind_text IN SELECT unnest(ARRAY['BASE_TEAM_REVENUE','NO_SHOW_PENALTY_REVENUE']) LOOP
  IF NOT EXISTS(SELECT 1 FROM wallet.no_show_revenue_account WHERE settlement_id=h.id AND kind=kind_text) THEN
   account_uuid:=gen_random_uuid();INSERT INTO wallet.wallet_account(id,account_type) VALUES(account_uuid,'SANDBOX_CLEARING');
   INSERT INTO wallet.no_show_revenue_account(settlement_id,kind,account_id) VALUES(h.id,kind_text,account_uuid);
  END IF;
 END LOOP;
END $$;
CREATE FUNCTION wallet.issue_no_show_obligation(settlement_uuid UUID,roster_uuid UUID) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE h wallet.no_show_settlement%ROWTYPE; m JSONB; entry JSONB; fee NUMERIC; team NUMERIC; additional NUMERIC; base_due NUMERIC; k INTEGER; prior_count INTEGER; base_account UUID; surplus_account UUID; obligation_uuid UUID; review_uuid UUID;
BEGIN
 SELECT * INTO h FROM wallet.no_show_settlement WHERE id=settlement_uuid;
 IF h.id IS NULL OR h.creation_xid<>pg_current_xact_id() THEN RAISE EXCEPTION 'Creation transaction required'; END IF;
 SELECT e INTO entry FROM jsonb_array_elements(h.source->'entries') e WHERE e->>'entry_id'=h.source->'plan'->>'loser_entry_id';
 SELECT v INTO m FROM jsonb_array_elements(entry->'members') v WHERE v->>'roster_id'=roster_uuid::text;
 IF m IS NULL OR m->'checked_in' IS DISTINCT FROM 'false'::jsonb OR m->>'classification'<>'PLAYER_FAULT' OR m->'confirmed' IS DISTINCT FROM 'true'::jsonb OR m->'proof_valid' IS DISTINCT FROM 'true'::jsonb
 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(h.source->'plan'->'responsible') r WHERE r->>'roster_id'=roster_uuid::text AND r->>'review_id'=m->>'review_id')
 THEN RAISE EXCEPTION 'Source-derived responsible member required'; END IF;
 fee:=(h.source->'pricing'->>'fee_v')::numeric;team:=fee*(h.source->'pricing'->>'roster_size')::int;additional:=team-fee;
 IF additional=0 THEN RETURN NULL; END IF;
 SELECT count(*),count(*) FILTER(WHERE (v->>'user_id')::uuid<(m->>'user_id')::uuid) INTO k,prior_count FROM jsonb_array_elements(entry->'members') v WHERE v->'checked_in'='false'::jsonb;
 base_due:=LEAST(additional,GREATEST(0,team-k*fee-prior_count*additional));
 SELECT account_id INTO base_account FROM wallet.no_show_revenue_account WHERE settlement_id=h.id AND kind='BASE_TEAM_REVENUE';
 SELECT account_id INTO surplus_account FROM wallet.no_show_revenue_account WHERE settlement_id=h.id AND kind='NO_SHOW_PENALTY_REVENUE';
 IF base_account IS NULL OR surplus_account IS NULL THEN RAISE EXCEPTION 'Original revenue classifications required'; END IF;
 review_uuid:=(m->>'review_id')::uuid;obligation_uuid:=gen_random_uuid();
 INSERT INTO wallet.penalty_obligation(id,user_id,instance_id,terms_id,policy_version,source_kind,source_ref,principal_v,base_due_v,penalty_surplus_due_v,base_account_id,penalty_account_id)
 VALUES(obligation_uuid,(m->>'user_id')::uuid,h.instance_id,(h.source->>'terms_id')::uuid,h.source->'no_show_policy'->>'policy_version','CONFIRMED_PLAYER_FAULT_NO_SHOW',review_uuid,additional,base_due,additional-base_due,CASE WHEN base_due>0 THEN base_account END,CASE WHEN additional>base_due THEN surplus_account END);
 RETURN obligation_uuid;
END $$;
REVOKE ALL ON FUNCTION wallet.provision_no_show_revenue(UUID),wallet.issue_no_show_obligation(UUID,UUID) FROM PUBLIC;
CREATE FUNCTION wallet.check_no_show_transaction() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE h wallet.no_show_settlement%ROWTYPE; entry JSONB; m JSONB; item wallet.no_show_settlement_item%ROWTYPE; hold wallet.participation_hold%ROWTYPE; o wallet.penalty_obligation%ROWTYPE; original JSONB; actual JSONB; expected JSONB; account_uuid UUID; base_account UUID; fee NUMERIC; team NUMERIC; additional NUMERIC; k INTEGER; prior_count INTEGER; base_due NUMERIC; expected_action TEXT; n INTEGER;
BEGIN
 IF TG_TABLE_NAME='no_show_settlement' THEN SELECT * INTO h FROM wallet.no_show_settlement WHERE id=NEW.id;
 ELSE SELECT * INTO h FROM wallet.no_show_settlement WHERE id=NEW.settlement_id; END IF;
 SELECT e INTO entry FROM jsonb_array_elements(h.source->'entries') e WHERE e->>'entry_id'=h.source->'plan'->>'loser_entry_id';
 fee:=(h.source->'pricing'->>'fee_v')::numeric;team:=fee*(h.source->'pricing'->>'roster_size')::int;additional:=team-fee;
 IF (SELECT count(*) FROM wallet.no_show_settlement_item WHERE settlement_id=h.id)<>jsonb_array_length(entry->'members') THEN RAISE EXCEPTION 'Incomplete no-show transaction'; END IF;
 SELECT account_id INTO base_account FROM wallet.no_show_revenue_account WHERE settlement_id=h.id AND kind='BASE_TEAM_REVENUE';
 IF base_account IS NULL OR (SELECT count(*) FROM wallet.no_show_revenue_account WHERE settlement_id=h.id)<>2 THEN RAISE EXCEPTION 'No-show revenue classifications required'; END IF;
 FOR m IN SELECT v FROM jsonb_array_elements(entry->'members') v LOOP
  SELECT * INTO item FROM wallet.no_show_settlement_item WHERE settlement_id=h.id AND roster_id=(m->>'roster_id')::uuid;
  SELECT * INTO hold FROM wallet.participation_hold WHERE id=(m->>'hold_id')::uuid;
  SELECT id INTO account_uuid FROM wallet.wallet_account WHERE user_id=(m->>'user_id')::uuid AND account_type='USER' AND currency='FAKE_V';
  expected_action:=CASE WHEN m->'checked_in'='true'::jsonb THEN 'REFUND' ELSE 'FORFEIT' END;
  IF item.roster_id IS NULL OR account_uuid IS NULL OR item.user_id IS DISTINCT FROM (m->>'user_id')::uuid OR item.hold_id IS DISTINCT FROM hold.id OR item.amount_v<>fee OR item.action<>expected_action OR hold.user_id IS DISTINCT FROM item.user_id OR hold.queue_id IS DISTINCT FROM (h.source->>'queue_id')::uuid OR hold.team_id IS DISTINCT FROM (entry->>'team_id')::uuid OR hold.amount_v<>fee
  OR hold.status<>(CASE WHEN expected_action='REFUND' THEN 'RELEASED' ELSE 'CAPTURED' END)
  OR (CASE WHEN expected_action='REFUND' THEN hold.release_transaction_id ELSE hold.capture_transaction_id END) IS DISTINCT FROM item.journal_id
  THEN RAISE EXCEPTION 'No-show hold/effect mismatch'; END IF;
  SELECT jsonb_agg(jsonb_build_array(line_no,account_id::text,bucket,direction,amount_v::text) ORDER BY line_no) INTO original FROM wallet.ledger_entry WHERE transaction_id=hold.ledger_transaction_id;
  expected:=jsonb_build_array(jsonb_build_array(1,account_uuid::text,'AVAILABLE','DEBIT',fee::text),jsonb_build_array(2,account_uuid::text,'HELD','CREDIT',fee::text));
  IF original IS DISTINCT FROM expected OR NOT EXISTS(SELECT 1 FROM wallet.ledger_transaction WHERE id=hold.ledger_transaction_id AND purpose='SANDBOX_INTERNAL_MOVEMENT' AND business_reference='REG_HOLD:'||hold.id::text) THEN RAISE EXCEPTION 'Original no-show hold journal mismatch'; END IF;
  SELECT jsonb_agg(jsonb_build_array(line_no,account_id::text,bucket,direction,amount_v::text) ORDER BY line_no) INTO actual FROM wallet.ledger_entry WHERE transaction_id=item.journal_id;
  expected:=jsonb_build_array(jsonb_build_array(1,account_uuid::text,'HELD','DEBIT',fee::text),jsonb_build_array(2,CASE WHEN expected_action='REFUND' THEN account_uuid::text ELSE base_account::text END,'AVAILABLE','CREDIT',fee::text));
  IF actual IS DISTINCT FROM expected OR NOT EXISTS(SELECT 1 FROM wallet.ledger_transaction WHERE id=item.journal_id AND purpose='SANDBOX_NO_SHOW_SETTLEMENT' AND business_reference='NS_HOLD:'||h.id::text||':'||hold.id::text) THEN RAISE EXCEPTION 'No-show effect journal mismatch'; END IF;
  IF expected_action='REFUND' OR additional=0 THEN IF item.obligation_id IS NOT NULL THEN RAISE EXCEPTION 'Unexpected obligation'; END IF;
  ELSE
   SELECT * INTO o FROM wallet.penalty_obligation WHERE id=item.obligation_id;
   SELECT count(*),count(*) FILTER(WHERE (v->>'user_id')::uuid<(m->>'user_id')::uuid) INTO k,prior_count FROM jsonb_array_elements(entry->'members') v WHERE v->'checked_in'='false'::jsonb;
   base_due:=LEAST(additional,GREATEST(0,team-k*fee-prior_count*additional));
   IF o.user_id IS DISTINCT FROM item.user_id OR o.instance_id IS DISTINCT FROM h.instance_id OR o.terms_id IS DISTINCT FROM (h.source->>'terms_id')::uuid OR o.policy_version IS DISTINCT FROM h.source->'no_show_policy'->>'policy_version' OR o.source_ref IS DISTINCT FROM (m->>'review_id')::uuid OR o.principal_v IS DISTINCT FROM additional OR o.base_due_v IS DISTINCT FROM base_due OR o.penalty_surplus_due_v IS DISTINCT FROM additional-base_due
   OR (base_due>0 AND o.base_account_id IS DISTINCT FROM base_account) OR (additional>base_due AND o.penalty_account_id IS DISTINCT FROM (SELECT account_id FROM wallet.no_show_revenue_account WHERE settlement_id=h.id AND kind='NO_SHOW_PENALTY_REVENUE'))
   THEN RAISE EXCEPTION 'No-show obligation source mismatch'; END IF;
  END IF;
 END LOOP;RETURN NULL;
END $$;
ALTER TABLE wallet.ledger_transaction DROP CONSTRAINT ledger_transaction_purpose_check;
ALTER TABLE wallet.ledger_transaction ADD CONSTRAINT ledger_transaction_purpose_check CHECK(purpose IN ('SANDBOX_TEST_FUNDING','SANDBOX_INTERNAL_MOVEMENT','TOURNAMENT_CAPTURE','TOURNAMENT_SETTLEMENT','SANDBOX_PENALTY_PAYMENT','SANDBOX_NO_SHOW_SETTLEMENT'));
CREATE CONSTRAINT TRIGGER canonical_no_show_header AFTER INSERT ON wallet.no_show_settlement DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet.check_no_show_transaction();
CREATE CONSTRAINT TRIGGER canonical_no_show_item AFTER INSERT ON wallet.no_show_settlement_item DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet.check_no_show_transaction();
CREATE TRIGGER immutable_no_show_settlement BEFORE UPDATE OR DELETE ON wallet.no_show_settlement FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation();
CREATE TRIGGER immutable_no_show_accounts BEFORE UPDATE OR DELETE ON wallet.no_show_revenue_account FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation();
CREATE TRIGGER immutable_no_show_items BEFORE UPDATE OR DELETE ON wallet.no_show_settlement_item FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation();
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
 GRANT SELECT,INSERT ON wallet.no_show_settlement,wallet.no_show_settlement_item,wallet.no_show_finance_attention TO tournament_runtime;
 GRANT SELECT ON wallet.no_show_revenue_account TO tournament_runtime;
 GRANT EXECUTE ON FUNCTION wallet.provision_no_show_revenue(UUID),wallet.issue_no_show_obligation(UUID,UUID) TO tournament_runtime;
END IF; END $$;
