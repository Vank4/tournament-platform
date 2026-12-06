-- CCR-028. No source seeds/provider grants; persistent tournament is not migrated by this task.
CREATE TABLE notification.walkover_notice_proof (
 id UUID PRIMARY KEY, outcome_id UUID NOT NULL UNIQUE REFERENCES tournament.no_show_outcome(id),
 delivered_at TIMESTAMPTZ NOT NULL, covered_users JSONB NOT NULL CHECK(jsonb_typeof(covered_users)='array'),
 provider_reference TEXT NOT NULL UNIQUE CHECK(length(provider_reference) BETWEEN 1 AND 256),
 evidence_hash TEXT NOT NULL CHECK(evidence_hash~'^[a-f0-9]{64}$')
);
CREATE TABLE moderation.walkover_clearance (
 id UUID PRIMARY KEY, outcome_id UUID NOT NULL REFERENCES tournament.no_show_outcome(id),
 notice_id UUID NOT NULL REFERENCES notification.walkover_notice_proof(id), revision TEXT NOT NULL CHECK(length(revision) BETWEEN 1 AND 128),
 evidence_hash TEXT NOT NULL CHECK(evidence_hash~'^[a-f0-9]{64}$'), reviewed_at TIMESTAMPTZ NOT NULL, UNIQUE(outcome_id,revision)
);
CREATE INDEX walkover_clearance_latest ON moderation.walkover_clearance(outcome_id,reviewed_at DESC,id DESC);
CREATE TABLE moderation.walkover_clearance_revocation (
 clearance_id UUID PRIMARY KEY REFERENCES moderation.walkover_clearance(id), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION moderation.lock_walkover_clearance_source() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE outcome_uuid UUID;
BEGIN
 IF TG_TABLE_NAME='walkover_clearance_revocation' THEN SELECT outcome_id INTO outcome_uuid FROM moderation.walkover_clearance WHERE id=NEW.clearance_id;ELSE outcome_uuid:=NEW.outcome_id;END IF;
 PERFORM i.id FROM tournament.tournament_instance i JOIN tournament.no_show_outcome o ON o.instance_id=i.id WHERE o.id=outcome_uuid FOR UPDATE OF i;RETURN NEW;
END $$;
CREATE TRIGGER lock_clearance_source BEFORE INSERT ON moderation.walkover_clearance FOR EACH ROW EXECUTE FUNCTION moderation.lock_walkover_clearance_source();
CREATE TRIGGER lock_clearance_revocation_source BEFORE INSERT ON moderation.walkover_clearance_revocation FOR EACH ROW EXECUTE FUNCTION moderation.lock_walkover_clearance_source();
CREATE TABLE moderation.obligation_waiver_evidence (
 id UUID PRIMARY KEY, appeal_id UUID NOT NULL UNIQUE, obligation_id UUID NOT NULL UNIQUE REFERENCES wallet.penalty_obligation(id),
 original_decider_id UUID NOT NULL REFERENCES identity.user_account(id), maker_id UUID NOT NULL REFERENCES identity.user_account(id),
 checker_id UUID NOT NULL REFERENCES identity.user_account(id), revision TEXT NOT NULL,
 evidence_hash TEXT NOT NULL CHECK(evidence_hash~'^[a-f0-9]{64}$'), resolved_at TIMESTAMPTZ NOT NULL,
 CHECK(maker_id<>checker_id AND original_decider_id<>maker_id AND original_decider_id<>checker_id)
);
CREATE TABLE tournament.walkover_finality (
 id UUID PRIMARY KEY, instance_id UUID NOT NULL UNIQUE REFERENCES tournament.tournament_instance(id),
 outcome_id UUID NOT NULL UNIQUE REFERENCES tournament.no_show_outcome(id), notice_id UUID NOT NULL REFERENCES notification.walkover_notice_proof(id),
 clearance_id UUID NOT NULL REFERENCES moderation.walkover_clearance(id), source_hash TEXT NOT NULL,
 finality_hash TEXT NOT NULL CHECK(finality_hash~'^[a-f0-9]{64}$'), revision TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION tournament.guard_walkover_finality() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE o tournament.no_show_outcome%ROWTYPE; n notification.walkover_notice_proof%ROWTYPE; c moderation.walkover_clearance%ROWTYPE; users JSONB;
BEGIN
 SELECT * INTO o FROM tournament.no_show_outcome WHERE id=NEW.outcome_id;
 SELECT * INTO n FROM notification.walkover_notice_proof WHERE id=NEW.notice_id;
 SELECT * INTO c FROM moderation.walkover_clearance WHERE id=NEW.clearance_id;
 PERFORM id FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 SELECT jsonb_agg(u ORDER BY u) INTO users FROM (SELECT (m->>'user_id')::uuid::text u FROM jsonb_array_elements(o.source->'entries') e CROSS JOIN LATERAL jsonb_array_elements(e->'members') m) a;
 IF o.id IS NULL OR o.instance_id IS DISTINCT FROM NEW.instance_id OR o.source_hash IS DISTINCT FROM NEW.source_hash
 OR o.source->'walkover_finality'->>'appeal_window_seconds' IS DISTINCT FROM '86400'
 OR o.source->'walkover_finality'->>'starts_at' IS DISTINCT FROM 'DECISION_NOTIFICATION_DELIVERED'
 OR n.outcome_id IS DISTINCT FROM o.id OR n.covered_users IS DISTINCT FROM users OR n.delivered_at<o.occurred_at OR n.delivered_at+interval '24 hours'>clock_timestamp()
 OR c.outcome_id IS DISTINCT FROM o.id OR c.notice_id IS DISTINCT FROM n.id OR c.revision IS DISTINCT FROM NEW.revision
 OR c.id IS DISTINCT FROM (SELECT id FROM moderation.walkover_clearance WHERE outcome_id=o.id ORDER BY reviewed_at DESC,id DESC LIMIT 1)
 OR c.reviewed_at<n.delivered_at+interval '24 hours' OR c.reviewed_at>clock_timestamp()
 OR EXISTS(SELECT 1 FROM moderation.walkover_clearance_revocation WHERE clearance_id=c.id)
 THEN RAISE EXCEPTION 'Genuine delivered decision and current appeal clearance required' USING ERRCODE='P0028'; END IF;
 NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guarded_walkover_finality BEFORE INSERT ON tournament.walkover_finality FOR EACH ROW EXECUTE FUNCTION tournament.guard_walkover_finality();
CREATE TABLE wallet.exception_execution (
 instance_id UUID PRIMARY KEY REFERENCES tournament.tournament_instance(id), finality_id UUID NOT NULL UNIQUE REFERENCES tournament.walkover_finality(id),
 plan_id UUID NOT NULL UNIQUE REFERENCES wallet.walkover_prize_plan(id), commission JSONB,
 creation_xid XID8 NOT NULL DEFAULT pg_current_xact_id(), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet.exception_fund_account (
 instance_id UUID NOT NULL REFERENCES wallet.exception_execution(instance_id), kind TEXT NOT NULL CHECK(kind IN ('revenue','prize','operator','platform')),
 account_id UUID NOT NULL UNIQUE REFERENCES wallet.wallet_account(id), PRIMARY KEY(instance_id,kind)
);
CREATE TABLE wallet.exception_execution_receipt (
 instance_id UUID PRIMARY KEY REFERENCES wallet.exception_execution(instance_id), receipt JSONB NOT NULL,
 manifest JSONB NOT NULL CHECK(jsonb_typeof(manifest)='array'), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet.obligation_compensation (
 obligation_id UUID PRIMARY KEY REFERENCES wallet.penalty_obligation(id), decision_id UUID NOT NULL UNIQUE REFERENCES moderation.obligation_waiver_evidence(id),
 user_id UUID NOT NULL REFERENCES identity.user_account(id), plan_hash TEXT NOT NULL CHECK(plan_hash~'^[a-f0-9]{64}$'),
 write_off_v BIGINT NOT NULL CHECK(write_off_v>=0), refund_v BIGINT NOT NULL CHECK(refund_v>=0),
 refund_base_v BIGINT NOT NULL CHECK(refund_base_v>=0), refund_surplus_v BIGINT NOT NULL CHECK(refund_surplus_v>=0),
 journal_id UUID UNIQUE REFERENCES wallet.ledger_transaction(id), receipt JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 CHECK(refund_v::numeric=refund_base_v::numeric+refund_surplus_v::numeric), CHECK((refund_v=0)=(journal_id IS NULL))
);
CREATE TABLE tournament.walkover_terminal (
 instance_id UUID PRIMARY KEY REFERENCES wallet.exception_execution_receipt(instance_id), outcome_id UUID NOT NULL UNIQUE REFERENCES tournament.no_show_outcome(id),
 source_hash TEXT NOT NULL, proof_hash TEXT NOT NULL, effects JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE engagement.unplayed_outcome_effect (
 instance_id UUID PRIMARY KEY REFERENCES tournament.walkover_terminal(instance_id), outcome_id UUID NOT NULL UNIQUE REFERENCES tournament.no_show_outcome(id),
 source_hash TEXT NOT NULL, effects JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION tournament.guard_unplayed_terminal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE o tournament.no_show_outcome%ROWTYPE; expected JSONB; receipt JSONB;
BEGIN
 SELECT * INTO o FROM tournament.no_show_outcome WHERE id=NEW.outcome_id;
 SELECT r.receipt INTO receipt FROM wallet.exception_execution_receipt r WHERE r.instance_id=NEW.instance_id;
 expected:=jsonb_build_object('instance_id',o.instance_id::text,'outcome_id',o.id::text,'source_hash',o.source_hash,'placements',o.source->'plan'->'placements','match_results','[]'::jsonb,'played_wins',0,'played_losses',0,'streak_delta',0,'reset_streak',false,'season_points',0,'bracket_action','NO_DEPENDENT_MATCH');
 IF o.instance_id IS DISTINCT FROM NEW.instance_id OR o.source_hash IS DISTINCT FROM NEW.source_hash OR NEW.effects IS DISTINCT FROM expected OR receipt IS NULL OR receipt->'financial_finality' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Canonical unplayed terminal effects required';END IF;
 IF TG_TABLE_SCHEMA='tournament' AND to_jsonb(NEW)->>'proof_hash' IS DISTINCT FROM receipt->>'proof_hash' THEN RAISE EXCEPTION 'Wallet terminal proof required';END IF;RETURN NEW;
END $$;
CREATE TRIGGER guarded_walkover_terminal BEFORE INSERT ON tournament.walkover_terminal FOR EACH ROW EXECUTE FUNCTION tournament.guard_unplayed_terminal();
CREATE TRIGGER guarded_unplayed_effect BEFORE INSERT ON engagement.unplayed_outcome_effect FOR EACH ROW EXECUTE FUNCTION tournament.guard_unplayed_terminal();
CREATE FUNCTION wallet.guard_exception_header() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE f tournament.walkover_finality%ROWTYPE; p wallet.walkover_prize_plan%ROWTYPE; o tournament.no_show_outcome%ROWTYPE;
BEGIN
 SELECT * INTO f FROM tournament.walkover_finality WHERE id=NEW.finality_id;
 SELECT * INTO p FROM wallet.walkover_prize_plan WHERE id=NEW.plan_id;
 SELECT * INTO o FROM tournament.no_show_outcome WHERE id=f.outcome_id;
 PERFORM id FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 IF f.instance_id IS DISTINCT FROM NEW.instance_id OR p.instance_id IS DISTINCT FROM NEW.instance_id OR p.outcome_id IS DISTINCT FROM f.outcome_id OR p.source_hash IS DISTINCT FROM f.source_hash
 OR f.id IS NULL OR p.id IS NULL OR EXISTS(SELECT 1 FROM moderation.walkover_clearance_revocation WHERE clearance_id=f.clearance_id)
 OR NOT EXISTS(SELECT 1 FROM tournament.tournament_instance WHERE id=NEW.instance_id AND status='ROSTER_LOCKED')
 OR EXISTS(SELECT 1 FROM tournament.match WHERE tournament_instance_id=NEW.instance_id)
 OR EXISTS(SELECT 1 FROM wallet.penalty_obligation d WHERE d.instance_id=NEW.instance_id AND d.principal_v::numeric<>COALESCE((SELECT sum(amount_v::numeric) FROM wallet.penalty_obligation_payment WHERE obligation_id=d.id),0)+COALESCE((SELECT write_off_v FROM wallet.obligation_compensation WHERE obligation_id=d.id),0))
 THEN RAISE EXCEPTION 'Final original collected exception source required' USING ERRCODE='P0028'; END IF;
 IF (o.source->'pricing'->>'operator_v')::numeric>0 THEN
  IF (SELECT count(*) FROM operation.operator_assignment WHERE tournament_instance_id=NEW.instance_id AND state IN('OFFERED','CONFIRMED','LOCKED','CHECKED_IN','ACTIVE','COMPLETED'))<>1
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(o.source->'entries') e CROSS JOIN LATERAL jsonb_array_elements(e->'members') m WHERE m->>'user_id'=NEW.commission->>'user_id')
  OR NOT EXISTS(SELECT 1 FROM operation.operator_assignment a JOIN operation.assignment_scope s ON s.instance_id=a.tournament_instance_id AND s.busy_start=a.busy_start AND s.busy_end=a.busy_end AND s.policy_version=a.policy_version WHERE a.id=(NEW.commission->>'assignment_id')::uuid)
  THEN RAISE EXCEPTION 'Exactly one independent canonical assignment required';END IF;
  IF NOT EXISTS(SELECT 1 FROM operation.operator_assignment a WHERE a.id=(NEW.commission->>'assignment_id')::uuid AND a.tournament_instance_id=NEW.instance_id AND a.operator_user_id=(NEW.commission->>'user_id')::uuid AND a.policy_version=NEW.commission->>'policy_version' AND a.state='COMPLETED' AND a.completed_at IS NOT NULL AND EXISTS(SELECT 1 FROM operation.operator_reliability_event r WHERE r.source_id=a.id AND r.operator_user_id=a.operator_user_id AND r.event_type='ASSIGNMENT_COMPLETED'))
  THEN RAISE EXCEPTION 'Original completed commission required'; END IF;
 ELSIF NEW.commission IS NOT NULL THEN RAISE EXCEPTION 'Unexpected commission'; END IF;
 NEW.creation_xid:=pg_current_xact_id();NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guarded_exception_header BEFORE INSERT ON wallet.exception_execution FOR EACH ROW EXECUTE FUNCTION wallet.guard_exception_header();
CREATE FUNCTION wallet.provision_exception_accounts(instance_uuid UUID) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE h wallet.exception_execution%ROWTYPE; k TEXT; a UUID;
BEGIN
 SELECT * INTO h FROM wallet.exception_execution WHERE instance_id=instance_uuid;
 IF h.instance_id IS NULL OR h.creation_xid<>pg_current_xact_id() THEN RAISE EXCEPTION 'Verified exception creation transaction required'; END IF;
 FOREACH k IN ARRAY ARRAY['revenue','prize','operator','platform'] LOOP
  a:=gen_random_uuid();INSERT INTO wallet.wallet_account(id,account_type) VALUES(a,'SANDBOX_CLEARING');
  INSERT INTO wallet.exception_fund_account(instance_id,kind,account_id) VALUES(instance_uuid,k,a);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION wallet.provision_exception_accounts(UUID) FROM PUBLIC;
-- Verify a journal against exact server-derived line tuples, never a caller amount/hash alone.
CREATE FUNCTION wallet.require_exception_journal(ref TEXT,purpose_text TEXT,expected JSONB) RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE j UUID; actual JSONB;
BEGIN
 SELECT id INTO j FROM wallet.ledger_transaction WHERE business_reference=ref AND purpose=purpose_text;
 SELECT jsonb_agg(jsonb_build_array(line_no,account_id::text,bucket,direction,amount_v::text) ORDER BY line_no) INTO actual FROM wallet.ledger_entry WHERE transaction_id=j;
 IF j IS NULL OR actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Exact exception journal required'; END IF;RETURN j;
END $$;
CREATE FUNCTION wallet.check_exception_execution() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE h wallet.exception_execution%ROWTYPE; f tournament.walkover_finality%ROWTYPE; p wallet.walkover_prize_plan%ROWTYPE; o tournament.no_show_outcome%ROWTYPE; r wallet.exception_execution_receipt%ROWTYPE;
 a JSONB; m JSONB; e JSONB; award JSONB; lines JSONB; refs TEXT[]:=ARRAY[]::text[]; ref TEXT; j UUID; user_wallet UUID; base UUID; fee NUMERIC; team NUMERIC; gross NUMERIC; amount NUMERIC; idx INTEGER; hold wallet.participation_hold%ROWTYPE;
BEGIN
 SELECT * INTO h FROM wallet.exception_execution WHERE instance_id=NEW.instance_id;
 SELECT * INTO f FROM tournament.walkover_finality WHERE id=h.finality_id;
 SELECT * INTO p FROM wallet.walkover_prize_plan WHERE id=h.plan_id;
 SELECT * INTO o FROM tournament.no_show_outcome WHERE id=f.outcome_id;
 SELECT * INTO r FROM wallet.exception_execution_receipt WHERE instance_id=h.instance_id;
 SELECT jsonb_object_agg(kind,account_id::text) INTO a FROM wallet.exception_fund_account WHERE instance_id=h.instance_id;
 SELECT account_id INTO base FROM wallet.no_show_revenue_account WHERE settlement_id=p.no_show_settlement_id AND kind='BASE_TEAM_REVENUE';
 fee:=(o.source->'pricing'->>'fee_v')::numeric;team:=fee*(o.source->'pricing'->>'roster_size')::int;gross:=team*2;
 IF r.instance_id IS NULL OR a IS NULL OR (SELECT count(*) FROM wallet.exception_fund_account WHERE instance_id=h.instance_id)<>4 OR base IS NULL
 OR gross<>(o.source->'pricing'->>'expected_gross_v')::numeric OR gross<>(o.source->'pricing'->>'prize_v')::numeric+(o.source->'pricing'->>'operator_v')::numeric+(o.source->'pricing'->>'platform_v')::numeric
 OR r.receipt->>'instance_id' IS DISTINCT FROM h.instance_id::text OR r.receipt->>'outcome_id' IS DISTINCT FROM o.id::text OR r.receipt->>'source_hash' IS DISTINCT FROM o.source_hash OR r.receipt->>'plan_hash' IS DISTINCT FROM p.plan_hash OR r.receipt->>'finality_hash' IS DISTINCT FROM f.finality_hash OR r.receipt->>'revision' IS DISTINCT FROM f.revision OR r.receipt->'financial_finality' IS DISTINCT FROM 'true'::jsonb
 OR COALESCE(r.receipt->>'proof_hash'~'^[a-f0-9]{64}$',false) IS NOT TRUE
 THEN RAISE EXCEPTION 'Complete exception receipt and budget required'; END IF;
 SELECT v INTO e FROM jsonb_array_elements(o.source->'entries') v WHERE v->>'entry_id'=o.source->'plan'->>'winner_entry_id';
 FOR m IN SELECT v FROM jsonb_array_elements(e->'members') v LOOP
  SELECT * INTO hold FROM wallet.participation_hold WHERE id=(m->>'hold_id')::uuid;
  SELECT id INTO user_wallet FROM wallet.wallet_account WHERE user_id=(m->>'user_id')::uuid AND account_type='USER' AND currency='FAKE_V';
  PERFORM wallet.require_exception_journal('REG_HOLD:'||hold.id::text,'SANDBOX_INTERNAL_MOVEMENT',jsonb_build_array(jsonb_build_array(1,user_wallet::text,'AVAILABLE','DEBIT',fee::text),jsonb_build_array(2,user_wallet::text,'HELD','CREDIT',fee::text)));
  ref:='EX_CAPTURE:'||h.instance_id::text||':'||hold.id::text;refs:=array_append(refs,ref);
  j:=wallet.require_exception_journal(ref,'TOURNAMENT_CAPTURE',jsonb_build_array(jsonb_build_array(1,user_wallet::text,'HELD','DEBIT',fee::text),jsonb_build_array(2,a->>'revenue','AVAILABLE','CREDIT',fee::text)));
  IF hold.user_id IS DISTINCT FROM (m->>'user_id')::uuid OR hold.queue_id IS DISTINCT FROM (o.source->>'queue_id')::uuid OR hold.team_id IS DISTINCT FROM (e->>'team_id')::uuid OR hold.amount_v<>fee OR hold.status<>'CAPTURED' OR hold.capture_transaction_id IS DISTINCT FROM j THEN RAISE EXCEPTION 'Exact winning hold transition required'; END IF;
 END LOOP;
 ref:='EX_BASE:'||h.instance_id::text;refs:=array_append(refs,ref);
 PERFORM wallet.require_exception_journal(ref,'TOURNAMENT_SETTLEMENT',jsonb_build_array(jsonb_build_array(1,base::text,'AVAILABLE','DEBIT',team::text),jsonb_build_array(2,a->>'revenue','AVAILABLE','CREDIT',team::text)));
 lines:=jsonb_build_array(jsonb_build_array(1,a->>'revenue','AVAILABLE','DEBIT',gross::text));idx:=2;
 FOREACH ref IN ARRAY ARRAY['prize','operator','platform'] LOOP
  amount:=(o.source->'pricing'->>(ref||'_v'))::numeric;IF amount>0 THEN lines:=lines||jsonb_build_array(jsonb_build_array(idx,a->>ref,'AVAILABLE','CREDIT',amount::text));idx:=idx+1;END IF;
 END LOOP;
 ref:='EX_ALLOCATE:'||h.instance_id::text;refs:=array_append(refs,ref);PERFORM wallet.require_exception_journal(ref,'TOURNAMENT_SETTLEMENT',lines);
 FOR award IN SELECT v FROM jsonb_array_elements(p.awards) v LOOP
  SELECT id INTO user_wallet FROM wallet.wallet_account WHERE user_id=(award->>'user_id')::uuid AND account_type='USER' AND currency='FAKE_V';
  ref:='EX_PRIZE:'||h.instance_id::text||':'||(award->>'user_id');refs:=array_append(refs,ref);
  PERFORM wallet.require_exception_journal(ref,'TOURNAMENT_SETTLEMENT',jsonb_build_array(jsonb_build_array(1,a->>'prize','AVAILABLE','DEBIT',award->>'amount_v'),jsonb_build_array(2,user_wallet::text,'AVAILABLE','CREDIT',award->>'amount_v')));
 END LOOP;
 IF h.commission IS NOT NULL THEN
  SELECT id INTO user_wallet FROM wallet.wallet_account WHERE user_id=(h.commission->>'user_id')::uuid AND account_type='USER' AND currency='FAKE_V';
  ref:='EX_OPERATOR:'||h.instance_id::text||':'||(h.commission->>'user_id');refs:=array_append(refs,ref);
  PERFORM wallet.require_exception_journal(ref,'TOURNAMENT_SETTLEMENT',jsonb_build_array(jsonb_build_array(1,a->>'operator','AVAILABLE','DEBIT',o.source->'pricing'->>'operator_v'),jsonb_build_array(2,user_wallet::text,'AVAILABLE','CREDIT',o.source->'pricing'->>'operator_v')));
 END IF;
 IF jsonb_array_length(r.manifest)<>cardinality(refs) OR EXISTS(SELECT 1 FROM jsonb_array_elements(r.manifest) x WHERE NOT(x->>'reference'=ANY(refs))) OR (SELECT count(DISTINCT x->>'reference') FROM jsonb_array_elements(r.manifest) x)<>cardinality(refs)
 OR EXISTS(SELECT 1 FROM wallet.ledger_entry l JOIN wallet.exception_fund_account x ON x.account_id=l.account_id JOIN wallet.ledger_transaction t ON t.id=l.transaction_id WHERE x.instance_id=h.instance_id AND (l.bucket<>'AVAILABLE' OR NOT(t.business_reference=ANY(refs))))
 OR NOT EXISTS(SELECT 1 FROM tournament.walkover_terminal WHERE instance_id=h.instance_id AND outcome_id=o.id AND source_hash=o.source_hash AND proof_hash=r.receipt->>'proof_hash')
 OR NOT EXISTS(SELECT 1 FROM engagement.unplayed_outcome_effect WHERE instance_id=h.instance_id AND outcome_id=o.id AND source_hash=o.source_hash)
 THEN RAISE EXCEPTION 'Complete journal manifest and owner effects required';END IF;
 FOR m IN SELECT x FROM jsonb_array_elements(r.manifest) x LOOP
  SELECT t.id,jsonb_build_object('reference',t.business_reference,'purpose',t.purpose,'lines',(SELECT jsonb_agg(jsonb_build_object('accountId',l.account_id::text,'bucket',l.bucket,'direction',l.direction,'amountV',l.amount_v::text) ORDER BY l.line_no) FROM wallet.ledger_entry l WHERE l.transaction_id=t.id)) INTO j,lines FROM wallet.ledger_transaction t WHERE t.business_reference=m->>'reference';
  IF j IS NULL OR m IS DISTINCT FROM lines THEN RAISE EXCEPTION 'Stored manifest differs from exact committed journal';END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM wallet.ledger_entry l JOIN wallet.no_show_revenue_account nr ON nr.account_id=l.account_id JOIN wallet.ledger_transaction t ON t.id=l.transaction_id WHERE nr.settlement_id=p.no_show_settlement_id AND (l.bucket<>'AVAILABLE' OR NOT(t.business_reference='EX_BASE:'||h.instance_id::text OR EXISTS(SELECT 1 FROM wallet.no_show_settlement_item i WHERE i.settlement_id=nr.settlement_id AND i.journal_id=l.transaction_id AND i.action='FORFEIT') OR EXISTS(SELECT 1 FROM wallet.penalty_obligation_payment pay JOIN wallet.no_show_settlement_item i ON i.obligation_id=pay.obligation_id WHERE i.settlement_id=nr.settlement_id AND pay.journal_id=l.transaction_id) OR EXISTS(SELECT 1 FROM wallet.obligation_compensation c JOIN wallet.no_show_settlement_item i ON i.obligation_id=c.obligation_id WHERE i.settlement_id=nr.settlement_id AND c.journal_id=l.transaction_id))))
 THEN RAISE EXCEPTION 'Unknown movement on original collection accounts';END IF;
 SELECT COALESCE(sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END),0) INTO amount FROM wallet.ledger_entry WHERE account_id=base;
 IF amount<>0 THEN RAISE EXCEPTION 'Original base collection not fully reconciled';END IF;
 FOREACH ref IN ARRAY ARRAY['revenue','prize','operator','platform'] LOOP
  SELECT COALESCE(sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END),0) INTO amount FROM wallet.ledger_entry WHERE account_id=(a->>ref)::uuid;
  IF amount<>(CASE WHEN ref='platform' THEN (o.source->'pricing'->>'platform_v')::numeric ELSE 0 END) THEN RAISE EXCEPTION 'Exception fund balance mismatch';END IF;
 END LOOP;RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER complete_exception_header AFTER INSERT ON wallet.exception_execution DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet.check_exception_execution();
CREATE CONSTRAINT TRIGGER complete_exception_receipt AFTER INSERT ON wallet.exception_execution_receipt DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet.check_exception_execution();
CREATE FUNCTION wallet.guard_obligation_compensation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE o wallet.penalty_obligation%ROWTYPE; d moderation.obligation_waiver_evidence%ROWTYPE; paid NUMERIC; b NUMERIC; s NUMERIC; a UUID; lines JSONB:='[]'::jsonb; idx INTEGER:=1;
BEGIN
 SELECT * INTO o FROM wallet.penalty_obligation WHERE id=NEW.obligation_id;
 PERFORM id FROM identity.user_account WHERE id=o.user_id FOR UPDATE;
 SELECT * INTO d FROM moderation.obligation_waiver_evidence WHERE id=NEW.decision_id;
 SELECT COALESCE(sum(amount_v::numeric),0),COALESCE(sum(base_v::numeric),0),COALESCE(sum(penalty_surplus_v::numeric),0) INTO paid,b,s FROM wallet.penalty_obligation_payment WHERE obligation_id=o.id;
 IF o.id IS NULL OR d.obligation_id IS DISTINCT FROM o.id OR d.resolved_at>clock_timestamp() OR d.resolved_at<o.created_at OR NEW.user_id IS DISTINCT FROM o.user_id OR o.user_id IN(d.maker_id,d.checker_id,d.original_decider_id)
 OR NOT EXISTS(SELECT 1 FROM tournament.absence_confirmation WHERE review_id=o.source_ref AND checker_id=d.original_decider_id)
 OR EXISTS(SELECT 1 FROM tournament.absence_review WHERE id=o.source_ref AND proposer_id IN(d.maker_id,d.checker_id))
 OR EXISTS(SELECT 1 FROM tournament.competition_entry e JOIN tournament.tournament_roster_member r ON r.competition_entry_id=e.id WHERE e.tournament_instance_id=o.instance_id AND r.user_id IN(d.maker_id,d.checker_id))
 OR EXISTS(SELECT 1 FROM wallet.exception_execution WHERE instance_id=o.instance_id)
 OR NEW.write_off_v IS DISTINCT FROM o.principal_v::numeric-paid OR NEW.refund_v IS DISTINCT FROM paid OR NEW.refund_base_v IS DISTINCT FROM b OR NEW.refund_surplus_v IS DISTINCT FROM s
 OR NEW.receipt->>'plan_hash' IS DISTINCT FROM NEW.plan_hash OR NEW.receipt->>'obligation_id' IS DISTINCT FROM o.id::text OR NEW.receipt->>'decision_id' IS DISTINCT FROM d.id::text
 THEN RAISE EXCEPTION 'Independent original additional-obligation waiver required' USING ERRCODE='P0028';END IF;
 IF paid>0 THEN
  IF b>0 THEN lines:=lines||jsonb_build_array(jsonb_build_array(idx,o.base_account_id::text,'AVAILABLE','DEBIT',b::text));idx:=idx+1;END IF;
  IF s>0 THEN lines:=lines||jsonb_build_array(jsonb_build_array(idx,o.penalty_account_id::text,'AVAILABLE','DEBIT',s::text));idx:=idx+1;END IF;
  SELECT id INTO a FROM wallet.wallet_account WHERE user_id=o.user_id AND account_type='USER' AND currency='FAKE_V';
  lines:=lines||jsonb_build_array(jsonb_build_array(idx,a::text,'AVAILABLE','CREDIT',paid::text));
  IF NEW.journal_id IS DISTINCT FROM wallet.require_exception_journal('EX_WAIVER:'||o.id::text,'TOURNAMENT_SETTLEMENT',lines) THEN RAISE EXCEPTION 'Exact compensation refund journal required';END IF;
 END IF;NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guarded_obligation_compensation BEFORE INSERT ON wallet.obligation_compensation FOR EACH ROW EXECUTE FUNCTION wallet.guard_obligation_compensation();
CREATE FUNCTION wallet.reject_waived_payment() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM wallet.obligation_compensation WHERE obligation_id=NEW.obligation_id) THEN RAISE EXCEPTION 'Original obligation already waived';END IF;RETURN NEW;END $$;
CREATE TRIGGER no_payment_after_compensation BEFORE INSERT ON wallet.penalty_obligation_payment FOR EACH ROW EXECUTE FUNCTION wallet.reject_waived_payment();
CREATE FUNCTION wallet.check_exception_nonnegative() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM wallet.exception_fund_account WHERE account_id=NEW.account_id) OR EXISTS(SELECT 1 FROM wallet.no_show_revenue_account WHERE account_id=NEW.account_id) THEN
  IF EXISTS(SELECT 1 FROM wallet.ledger_entry WHERE account_id=NEW.account_id GROUP BY bucket HAVING sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END) NOT BETWEEN 0 AND 9223372036854775807::numeric) THEN RAISE EXCEPTION 'Exception accounts cannot be negative or overflow';END IF;
 END IF;RETURN NULL;END $$;
CREATE CONSTRAINT TRIGGER exception_nonnegative AFTER INSERT ON wallet.ledger_entry DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet.check_exception_nonnegative();
DO $$ DECLARE t TEXT;BEGIN
 FOREACH t IN ARRAY ARRAY['notification.walkover_notice_proof','moderation.walkover_clearance','moderation.walkover_clearance_revocation','moderation.obligation_waiver_evidence','tournament.walkover_finality','wallet.exception_execution','wallet.exception_fund_account','wallet.exception_execution_receipt','wallet.obligation_compensation','tournament.walkover_terminal','engagement.unplayed_outcome_effect'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_exception_record BEFORE UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation()',t);
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN EXECUTE format('GRANT SELECT ON %s TO tournament_runtime',t);END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
  GRANT INSERT ON tournament.walkover_finality,wallet.exception_execution,wallet.exception_execution_receipt,wallet.obligation_compensation,tournament.walkover_terminal,engagement.unplayed_outcome_effect TO tournament_runtime;
  GRANT EXECUTE ON FUNCTION wallet.provision_exception_accounts(UUID) TO tournament_runtime;
 END IF;
END $$;
