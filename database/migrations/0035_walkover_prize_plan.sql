-- CCR-026 future terms only. No roster flag rewrite, payouts, fake source or stats grants.
CREATE TABLE wallet.walkover_prize_plan (
 id UUID PRIMARY KEY, instance_id UUID NOT NULL UNIQUE REFERENCES tournament.tournament_instance(id),
 outcome_id UUID NOT NULL UNIQUE REFERENCES tournament.no_show_outcome(id),
 no_show_settlement_id UUID NOT NULL UNIQUE REFERENCES wallet.no_show_settlement(id),
 source_hash TEXT NOT NULL CHECK(source_hash~'^[a-f0-9]{64}$'), policy_version TEXT NOT NULL,
 awards JSONB NOT NULL CHECK(jsonb_typeof(awards)='array'), plan_hash TEXT NOT NULL CHECK(plan_hash~'^[a-f0-9]{64}$'),
 receipt JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION wallet.guard_walkover_prize_plan() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE h wallet.no_show_settlement%ROWTYPE; o tournament.no_show_outcome%ROWTYPE; entry JSONB; member JSONB; rule JSONB; eligible JSONB; expected JSONB:='[]'::jsonb; position_n INTEGER; count_n INTEGER; i INTEGER; prize NUMERIC; share NUMERIC; remainder_n NUMERIC; total NUMERIC:=0;
BEGIN
 SELECT * INTO h FROM wallet.no_show_settlement WHERE id=NEW.no_show_settlement_id;
 SELECT * INTO o FROM tournament.no_show_outcome WHERE id=NEW.outcome_id;
 PERFORM id FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 IF h.instance_id IS DISTINCT FROM NEW.instance_id OR o.instance_id IS DISTINCT FROM NEW.instance_id OR h.outcome_id IS DISTINCT FROM o.id OR h.source_hash IS DISTINCT FROM NEW.source_hash OR o.source_hash IS DISTINCT FROM NEW.source_hash OR h.source IS DISTINCT FROM o.source
 OR h.source->'exception_settlement'->>'policy_version' IS DISTINCT FROM NEW.policy_version
 OR h.source->'exception_settlement'->>'eligibility' IS DISTINCT FROM 'PRESENT_ONLY_EXCLUDE_RESPONSIBLE'
 OR h.source->'exception_settlement'->>'split' IS DISTINCT FROM 'EQUAL_USER_ID_ASC'
 OR NOT EXISTS(SELECT 1 FROM tournament.registration_terms WHERE id=o.terms_id AND document->'exception_settlement'=h.source->'exception_settlement' AND document->'settlement'=h.source->'settlement')
 THEN RAISE EXCEPTION 'Original future-terms prize policy required' USING ERRCODE='P0027'; END IF;
 FOR entry IN SELECT e FROM jsonb_array_elements(h.source->'entries') e ORDER BY (e->>'entry_id')::uuid LOOP
  SELECT (p->>'position')::int INTO position_n FROM jsonb_array_elements(h.source->'plan'->'placements') p WHERE p->>'entry_id'=entry->>'entry_id';
  IF position_n IS NULL OR position_n NOT IN (1,2) THEN RAISE EXCEPTION 'Original placement required' USING ERRCODE='P0027'; END IF;
  SELECT COALESCE(sum((p->>'amount_v')::numeric),0) INTO prize FROM jsonb_array_elements(h.source->'settlement'->'prize_positions') p WHERE position_n BETWEEN (p->>'position_from')::int AND (p->>'position_to')::int;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(entry->'members') m WHERE m->'checked_in'='true'::jsonb AND m->>'classification'='PLAYER_FAULT' AND m->'confirmed'='true'::jsonb) THEN RAISE EXCEPTION 'Contradictory attendance and responsibility' USING ERRCODE='P0027'; END IF;
  SELECT COALESCE(jsonb_agg(m ORDER BY (m->>'user_id')::uuid),'[]'::jsonb) INTO eligible FROM jsonb_array_elements(entry->'members') m WHERE m->'checked_in'='true'::jsonb AND (m->>'classification' IS DISTINCT FROM 'PLAYER_FAULT' OR m->'confirmed' IS DISTINCT FROM 'true'::jsonb);
  count_n:=jsonb_array_length(eligible);
  IF prize>0 AND count_n=0 THEN RAISE EXCEPTION 'Original prize has no eligible recipient' USING ERRCODE='P0027'; END IF;
  IF prize=0 THEN CONTINUE; END IF;share:=trunc(prize/count_n);remainder_n:=mod(prize,count_n);
  FOR i IN 0..count_n-1 LOOP
   member:=eligible->i;
   IF share+(CASE WHEN i<remainder_n THEN 1 ELSE 0 END)>0 THEN
    expected:=expected||jsonb_build_array(jsonb_build_object('entry_id',entry->>'entry_id','user_id',member->>'user_id','roster_id',member->>'roster_id','snapshot_id',member->>'snapshot_id','position',position_n,'amount_v',(share+(CASE WHEN i<remainder_n THEN 1 ELSE 0 END))::text));
    total:=total+share+(CASE WHEN i<remainder_n THEN 1 ELSE 0 END);
   END IF;
  END LOOP;
 END LOOP;
 IF expected IS DISTINCT FROM NEW.awards OR total<>(h.source->'pricing'->>'prize_v')::numeric
 OR NEW.receipt->>'plan_hash' IS DISTINCT FROM NEW.plan_hash OR NEW.receipt->'payout_authorized' IS DISTINCT FROM 'false'::jsonb OR NEW.receipt->'financial_finality' IS DISTINCT FROM 'false'::jsonb
 THEN RAISE EXCEPTION 'Exact original prize conservation without payout authority required' USING ERRCODE='P0027'; END IF;
 NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guarded_walkover_prize_plan BEFORE INSERT ON wallet.walkover_prize_plan FOR EACH ROW EXECUTE FUNCTION wallet.guard_walkover_prize_plan();
CREATE TRIGGER immutable_walkover_prize_plan BEFORE UPDATE OR DELETE ON wallet.walkover_prize_plan FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation();
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN GRANT SELECT,INSERT ON wallet.walkover_prize_plan TO tournament_runtime; END IF; END $$;
