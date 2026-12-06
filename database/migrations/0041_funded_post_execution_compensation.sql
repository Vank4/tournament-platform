-- CCR-036: append-only funded full additional-obligation refund, never award clawback.
CREATE OR REPLACE FUNCTION moderation.finish_exception_case(approval_uuid UUID) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a moderation.exception_case_approval%ROWTYPE; p moderation.exception_case_proposal%ROWTYPE; c moderation.exception_case%ROWTYPE; r tournament.absence_review%ROWTYPE; original_checker UUID; o tournament.no_show_outcome%ROWTYPE; n notification.walkover_notice_proof%ROWTYPE; debt wallet.penalty_obligation%ROWTYPE; effect_text TEXT:='APPLIED'; source_uuid UUID; result JSONB; caps TEXT[]:=ARRAY['MODERATION'];
BEGIN
 SELECT * INTO a FROM moderation.exception_case_approval WHERE id=approval_uuid;
 SELECT * INTO p FROM moderation.exception_case_proposal WHERE id=a.proposal_id;
 SELECT * INTO c FROM moderation.exception_case WHERE id=p.case_id FOR UPDATE;
 PERFORM id FROM tournament.tournament_instance WHERE id=c.instance_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM moderation.exception_case_resolution WHERE approval_id=a.id) THEN RETURN (SELECT receipt FROM moderation.exception_case_resolution WHERE approval_id=a.id);END IF;
 IF p.action IN('WAIVE_ADDITIONAL_OBLIGATION','REVOKE_WAIVER','OPEN_FINANCIAL_REVIEW') THEN caps:=caps||ARRAY['FINANCE'];END IF;
 IF p.action IN('ISSUE_CLEARANCE','REVOKE_CLEARANCE') THEN caps:=caps||ARRAY['TOURNAMENT_OPERATIONS'];END IF;
 IF p.action='DISMISS_REQUEST' AND (c.kind='REOPEN' OR c.target_kind='WAIVER') THEN caps:=caps||ARRAY['FINANCE'];END IF;
 IF p.action='DISMISS_REQUEST' AND (c.kind='CLEARANCE' OR c.target_kind='CLEARANCE') THEN caps:=caps||ARRAY['TOURNAMENT_OPERATIONS'];END IF;
 IF NOT EXISTS(SELECT 1 FROM identity.local_staff g JOIN identity.user_account u ON u.id=g.user_id JOIN identity.session s ON s.user_id=g.user_id JOIN identity.local_staff_session m ON m.session_id=s.id WHERE g.user_id=p.maker_id AND g.revoked_at IS NULL AND g.capabilities @> caps AND u.status='ACTIVE' AND u.email_verified_at IS NOT NULL AND s.id=p.session_id AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND m.verified_until>=p.created_at)
 OR NOT EXISTS(SELECT 1 FROM identity.local_staff g JOIN identity.user_account u ON u.id=g.user_id JOIN identity.session s ON s.user_id=g.user_id JOIN identity.local_staff_session m ON m.session_id=s.id WHERE g.user_id=a.checker_id AND g.revoked_at IS NULL AND g.capabilities @> caps AND u.status='ACTIVE' AND u.email_verified_at IS NOT NULL AND s.id=a.session_id AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND m.verified_until>clock_timestamp())
 THEN RAISE EXCEPTION 'Current staff and session-bound MFA required' USING ERRCODE='P0029';END IF;
 IF a.id IS NULL OR c.closed_at IS NOT NULL OR c.revision<>p.revision OR p.maker_id=a.checker_id OR p.evidence_hash IS DISTINCT FROM moderation.case_evidence_digest(c.id,p.action,p.revision)
 OR EXISTS(SELECT 1 FROM tournament.competition_entry e JOIN tournament.tournament_roster_member m ON m.competition_entry_id=e.id WHERE e.tournament_instance_id=c.instance_id AND m.user_id IN(p.maker_id,a.checker_id))
 OR EXISTS(SELECT 1 FROM operation.operator_assignment WHERE tournament_instance_id=c.instance_id AND operator_user_id IN(p.maker_id,a.checker_id))
 THEN RAISE EXCEPTION 'Current independent case approval required' USING ERRCODE='P0029';END IF;
 IF c.review_id IS NOT NULL THEN
  SELECT * INTO r FROM tournament.absence_review WHERE id=c.review_id;SELECT checker_id INTO original_checker FROM tournament.absence_confirmation WHERE review_id=r.id;
  IF r.proposer_id IN(p.maker_id,a.checker_id) OR original_checker IN(p.maker_id,a.checker_id) THEN RAISE EXCEPTION 'Original decision makers cannot review appeal' USING ERRCODE='P0029';END IF;
 END IF;
 IF p.action='DISMISS_REQUEST' THEN NULL;
 ELSIF p.action='UPHOLD' THEN IF c.kind<>'APPEAL' THEN RAISE EXCEPTION 'Appeal required' USING ERRCODE='P0029';END IF;
 ELSIF p.action='WAIVE_ADDITIONAL_OBLIGATION' THEN
  IF c.kind NOT IN('APPEAL','REOPEN') OR r.classification<>'PLAYER_FAULT' THEN RAISE EXCEPTION 'Original Player fault obligation required' USING ERRCODE='P0029';END IF;
  SELECT * INTO debt FROM wallet.penalty_obligation WHERE source_ref=r.id AND user_id=c.subject_id AND instance_id=c.instance_id;
  IF debt.id IS NULL THEN RAISE EXCEPTION 'Original obligation required' USING ERRCODE='P0029';END IF;
  IF EXISTS(SELECT 1 FROM wallet.exception_execution WHERE instance_id=c.instance_id) THEN effect_text:='REOPEN_REQUIRED';ELSE
   source_uuid:=gen_random_uuid();INSERT INTO moderation.obligation_waiver_evidence(id,appeal_id,obligation_id,original_decider_id,maker_id,checker_id,revision,evidence_hash,resolved_at,workflow_approval_id) VALUES(source_uuid,c.id,debt.id,original_checker,p.maker_id,a.checker_id,a.id::text,p.evidence_hash,clock_timestamp(),a.id);
  END IF;
 ELSIF p.action='ISSUE_CLEARANCE' THEN
  SELECT * INTO o FROM tournament.no_show_outcome WHERE id=c.outcome_id;SELECT * INTO n FROM notification.walkover_notice_proof WHERE outcome_id=o.id;
  IF c.kind<>'CLEARANCE' OR n.id IS NULL OR n.delivered_at+interval '24 hours'>clock_timestamp() OR o.source->'walkover_finality'->>'appeal_window_seconds' IS DISTINCT FROM '86400'
  OR EXISTS(SELECT 1 FROM moderation.exception_case x LEFT JOIN moderation.exception_case_resolution z ON z.case_id=x.id WHERE x.instance_id=c.instance_id AND x.id<>c.id AND (x.closed_at IS NULL OR (z.effect='REOPEN_REQUIRED' AND NOT EXISTS(SELECT 1 FROM moderation.completed_financial_case f WHERE f.case_id=x.id))))
  OR EXISTS(SELECT 1 FROM tournament.absence_review r JOIN tournament.absence_confirmation k ON k.review_id=r.id WHERE r.instance_id=c.instance_id AND (r.proposer_id IN(p.maker_id,a.checker_id) OR k.checker_id IN(p.maker_id,a.checker_id)))
  THEN RAISE EXCEPTION 'Genuine notification and resolved independent appeals required' USING ERRCODE='P0029';END IF;
  source_uuid:=gen_random_uuid();INSERT INTO moderation.walkover_clearance(id,outcome_id,notice_id,revision,evidence_hash,reviewed_at,workflow_approval_id) VALUES(source_uuid,o.id,n.id,a.id::text,p.evidence_hash,clock_timestamp(),a.id);
 ELSIF p.action='REVOKE_CLEARANCE' THEN
  IF c.kind<>'REVOCATION' OR c.target_kind<>'CLEARANCE' OR NOT EXISTS(SELECT 1 FROM moderation.walkover_clearance s JOIN tournament.no_show_outcome o ON o.id=s.outcome_id WHERE s.id=c.target_id AND o.instance_id=c.instance_id) THEN RAISE EXCEPTION 'Original clearance required' USING ERRCODE='P0029';END IF;
  IF EXISTS(SELECT 1 FROM wallet.exception_execution_receipt WHERE instance_id=c.instance_id) THEN effect_text:='REOPEN_REQUIRED';ELSE INSERT INTO moderation.walkover_clearance_revocation(clearance_id,workflow_case_id) VALUES(c.target_id,c.id) ON CONFLICT DO NOTHING;source_uuid:=c.target_id;END IF;
 ELSIF p.action='REVOKE_WAIVER' THEN
  IF c.kind<>'REVOCATION' OR c.target_kind<>'WAIVER' THEN RAISE EXCEPTION 'Waiver case required' USING ERRCODE='P0029';END IF;
  SELECT d.* INTO debt FROM wallet.penalty_obligation d JOIN moderation.obligation_waiver_evidence e ON e.obligation_id=d.id WHERE e.id=c.target_id AND d.instance_id=c.instance_id;
  IF debt.id IS NULL THEN RAISE EXCEPTION 'Original waiver required' USING ERRCODE='P0029';END IF;
  IF EXISTS(SELECT 1 FROM wallet.obligation_compensation WHERE obligation_id=debt.id) OR EXISTS(SELECT 1 FROM wallet.exception_execution WHERE instance_id=c.instance_id) THEN effect_text:='REOPEN_REQUIRED';ELSE INSERT INTO moderation.obligation_waiver_revocation(decision_id,approval_id) VALUES(c.target_id,a.id) ON CONFLICT DO NOTHING;source_uuid:=c.target_id;END IF;
 ELSIF p.action='OPEN_FINANCIAL_REVIEW' THEN IF c.kind<>'REOPEN' THEN RAISE EXCEPTION 'Reopening case required' USING ERRCODE='P0029';END IF;effect_text:='REOPEN_REQUIRED';
 ELSE RAISE EXCEPTION 'Unsupported case action' USING ERRCODE='P0029';END IF;
 UPDATE moderation.exception_case SET closed_at=clock_timestamp(),revision=revision+1 WHERE id=c.id;
 result:=jsonb_build_object('case_id',c.id,'proposal_id',p.id,'approval_id',a.id,'action',p.action,'effect',effect_text,'source_id',source_uuid,'revision',(c.revision+1)::text);
 INSERT INTO moderation.exception_case_resolution(case_id,approval_id,effect,receipt) VALUES(c.id,a.id,effect_text,result);
 IF effect_text='REOPEN_REQUIRED' THEN INSERT INTO wallet.no_show_finance_attention(instance_id,fingerprint) VALUES(c.instance_id,p.evidence_hash) ON CONFLICT DO NOTHING;END IF;
 RETURN result;
END $$;
CREATE FUNCTION wallet.reopening_staff(actor UUID,sid UUID,instance UUID,at_time TIMESTAMPTZ) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM identity.local_staff g JOIN identity.user_account u ON u.id=g.user_id JOIN identity.session s ON s.user_id=u.id JOIN identity.local_staff_session m ON m.session_id=s.id
 WHERE g.user_id=actor AND g.revoked_at IS NULL AND g.capabilities @> ARRAY['FINANCE','MODERATION','TOURNAMENT_OPERATIONS'] AND u.status='ACTIVE' AND u.email_verified_at IS NOT NULL AND s.id=sid AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND m.verified_until>at_time)
 AND NOT EXISTS(SELECT 1 FROM tournament.competition_entry e JOIN tournament.tournament_roster_member r ON r.competition_entry_id=e.id WHERE e.tournament_instance_id=instance AND r.user_id=actor)
 AND NOT EXISTS(SELECT 1 FROM operation.operator_assignment WHERE tournament_instance_id=instance AND operator_user_id=actor)
 AND NOT EXISTS(SELECT 1 FROM tournament.absence_review r JOIN tournament.absence_confirmation c ON c.review_id=r.id WHERE r.instance_id=instance AND actor IN(r.proposer_id,c.checker_id))
$$;
CREATE FUNCTION wallet.read_post_compensation_source(case_uuid UUID) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE c moderation.exception_case%ROWTYPE; r moderation.exception_case_resolution%ROWTYPE; d wallet.penalty_obligation%ROWTYPE; x wallet.exception_execution_receipt%ROWTYPE;
 paid NUMERIC; base NUMERIC; surplus NUMERIC; platform UUID; recipient UUID; payments JSONB; v JSONB; lines JSONB; idx INTEGER; seq INTEGER:=0;
BEGIN
 SELECT * INTO c FROM moderation.exception_case WHERE id=case_uuid;SELECT * INTO r FROM moderation.exception_case_resolution WHERE case_id=c.id;
 SELECT * INTO d FROM wallet.penalty_obligation WHERE instance_id=c.instance_id AND source_ref=c.review_id AND user_id=c.subject_id;
 SELECT * INTO x FROM wallet.exception_execution_receipt WHERE instance_id=c.instance_id;
 IF c.id IS NULL OR c.kind NOT IN('APPEAL','REOPEN') OR c.closed_at IS NULL OR r.receipt->>'action' IS DISTINCT FROM 'WAIVE_ADDITIONAL_OBLIGATION' OR r.effect IS DISTINCT FROM 'REOPEN_REQUIRED'
 OR d.id IS NULL OR x.instance_id IS NULL OR x.receipt->'financial_finality' IS DISTINCT FROM 'true'::jsonb OR x.created_at>r.created_at
 OR EXISTS(SELECT 1 FROM wallet.obligation_compensation WHERE obligation_id=d.id)
 OR EXISTS(SELECT 1 FROM moderation.exception_case z WHERE z.instance_id=c.instance_id AND z.closed_at IS NULL)
 THEN RAISE EXCEPTION 'Resolved independent post-execution waiver required' USING ERRCODE='P0036';END IF;
 SELECT COALESCE(sum(amount_v::numeric),0),COALESCE(sum(base_v::numeric),0),COALESCE(sum(penalty_surplus_v::numeric),0),jsonb_agg(jsonb_build_object('id',id,'sequence',sequence,'journal_id',journal_id,'amount_v',amount_v::text,'base_v',base_v::text,'penalty_surplus_v',penalty_surplus_v::text) ORDER BY sequence)
 INTO paid,base,surplus,payments FROM wallet.penalty_obligation_payment WHERE obligation_id=d.id;
 SELECT account_id INTO platform FROM wallet.exception_fund_account WHERE instance_id=c.instance_id AND kind='platform';
 SELECT id INTO recipient FROM wallet.wallet_account WHERE user_id=d.user_id AND account_type='USER' AND currency='FAKE_V';
 IF paid<>d.principal_v OR paid<>base+surplus OR base<>d.base_due_v OR surplus<>d.penalty_surplus_due_v OR paid<=0 OR platform IS NULL OR recipient IS NULL OR (surplus>0 AND d.penalty_account_id IS NULL)
 THEN RAISE EXCEPTION 'Fully collected original obligation and fund accounts required' USING ERRCODE='P0036';END IF;
 FOR v IN SELECT value FROM jsonb_array_elements(payments) LOOP
  seq:=seq+1;IF (v->>'sequence')::int<>seq THEN RAISE EXCEPTION 'Ordered original payment source required' USING ERRCODE='P0036';END IF;
  lines:=jsonb_build_array(jsonb_build_array(1,recipient::text,'AVAILABLE','DEBIT',v->>'amount_v'));idx:=2;
  IF (v->>'base_v')::numeric>0 THEN lines:=lines||jsonb_build_array(jsonb_build_array(idx,d.base_account_id::text,'AVAILABLE','CREDIT',v->>'base_v'));idx:=idx+1;END IF;
  IF (v->>'penalty_surplus_v')::numeric>0 THEN lines:=lines||jsonb_build_array(jsonb_build_array(idx,d.penalty_account_id::text,'AVAILABLE','CREDIT',v->>'penalty_surplus_v'));END IF;
  IF (v->>'journal_id')::uuid IS DISTINCT FROM wallet.require_exception_journal('PENALTY:'||d.id::text||':'||seq::text,'SANDBOX_PENALTY_PAYMENT',lines) THEN RAISE EXCEPTION 'Committed payment evidence required' USING ERRCODE='P0036';END IF;
 END LOOP;
 RETURN jsonb_build_object('case_id',c.id,'decision_id',r.approval_id,'obligation_id',d.id,'instance_id',c.instance_id,'user_id',d.user_id,'original_proof_hash',x.receipt->>'proof_hash',
 'refund_v',paid::text,'refund_base_v',base::text,'refund_surplus_v',surplus::text,'platform_account',platform,'surplus_account',d.penalty_account_id,'user_account',recipient,'payments',payments);
END $$;
CREATE TABLE wallet.post_compensation_plan (
 id UUID PRIMARY KEY,case_id UUID NOT NULL REFERENCES moderation.exception_case(id),instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id),
 source JSONB NOT NULL,source_hash TEXT NOT NULL CHECK(source_hash~'^[a-f0-9]{64}$'),maker_id UUID NOT NULL REFERENCES identity.user_account(id),session_id UUID NOT NULL REFERENCES identity.session(id),created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet.post_compensation_approval (
 plan_id UUID PRIMARY KEY REFERENCES wallet.post_compensation_plan(id),checker_id UUID NOT NULL REFERENCES identity.user_account(id),session_id UUID NOT NULL REFERENCES identity.session(id),created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet.post_compensation_execution (
 obligation_id UUID PRIMARY KEY REFERENCES wallet.penalty_obligation(id),plan_id UUID NOT NULL UNIQUE REFERENCES wallet.post_compensation_approval(plan_id),
 instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id),user_id UUID NOT NULL REFERENCES identity.user_account(id),refund_v BIGINT NOT NULL CHECK(refund_v>0),refund_base_v BIGINT NOT NULL CHECK(refund_base_v>=0),refund_surplus_v BIGINT NOT NULL CHECK(refund_surplus_v>=0),
 journal_id UUID NOT NULL UNIQUE REFERENCES wallet.ledger_transaction(id),executor_id UUID NOT NULL REFERENCES identity.user_account(id),session_id UUID NOT NULL REFERENCES identity.session(id),receipt JSONB NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 CHECK(refund_v::numeric=refund_base_v::numeric+refund_surplus_v::numeric)
);
CREATE FUNCTION wallet.guard_post_compensation_plan() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE expected JSONB;
BEGIN
 expected:=wallet.read_post_compensation_source(NEW.case_id);
 IF NEW.source IS DISTINCT FROM expected OR NEW.instance_id IS DISTINCT FROM (expected->>'instance_id')::uuid OR NOT wallet.reopening_staff(NEW.maker_id,NEW.session_id,NEW.instance_id,clock_timestamp()) THEN RAISE EXCEPTION 'Original source and independent finance maker required' USING ERRCODE='P0036';END IF;
 NEW.source_hash:=encode(public.digest(expected::text,'sha256'),'hex');NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guard_post_compensation_plan BEFORE INSERT ON wallet.post_compensation_plan FOR EACH ROW EXECUTE FUNCTION wallet.guard_post_compensation_plan();
CREATE FUNCTION wallet.guard_post_compensation_approval() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p wallet.post_compensation_plan%ROWTYPE;
BEGIN
 SELECT * INTO p FROM wallet.post_compensation_plan WHERE id=NEW.plan_id;
 IF p.id IS NULL OR p.source IS DISTINCT FROM wallet.read_post_compensation_source(p.case_id) OR p.maker_id=NEW.checker_id OR NOT wallet.reopening_staff(p.maker_id,p.session_id,p.instance_id,p.created_at) OR NOT wallet.reopening_staff(NEW.checker_id,NEW.session_id,p.instance_id,clock_timestamp()) THEN RAISE EXCEPTION 'Current independent finance checker required' USING ERRCODE='P0036';END IF;
 NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guard_post_compensation_approval BEFORE INSERT ON wallet.post_compensation_approval FOR EACH ROW EXECUTE FUNCTION wallet.guard_post_compensation_approval();
CREATE FUNCTION wallet.guard_post_compensation_execution() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p wallet.post_compensation_plan%ROWTYPE; a wallet.post_compensation_approval%ROWTYPE; s JSONB; lines JSONB:='[]'::jsonb; idx INTEGER:=1; current_balance NUMERIC; expected_balance NUMERIC; proof TEXT;
BEGIN
 SELECT * INTO p FROM wallet.post_compensation_plan WHERE id=NEW.plan_id;SELECT * INTO a FROM wallet.post_compensation_approval WHERE plan_id=p.id;s:=wallet.read_post_compensation_source(p.case_id);
 PERFORM id FROM tournament.tournament_instance WHERE id=p.instance_id FOR UPDATE;
 IF a.plan_id IS NULL OR p.source IS DISTINCT FROM s OR NEW.instance_id IS DISTINCT FROM p.instance_id OR NEW.obligation_id IS DISTINCT FROM (s->>'obligation_id')::uuid OR NEW.user_id IS DISTINCT FROM (s->>'user_id')::uuid
 OR NEW.refund_v IS DISTINCT FROM (s->>'refund_v')::bigint OR NEW.refund_base_v IS DISTINCT FROM (s->>'refund_base_v')::bigint OR NEW.refund_surplus_v IS DISTINCT FROM (s->>'refund_surplus_v')::bigint
 OR NOT wallet.reopening_staff(p.maker_id,p.session_id,p.instance_id,p.created_at) OR NOT wallet.reopening_staff(a.checker_id,a.session_id,p.instance_id,a.created_at) OR NOT wallet.reopening_staff(NEW.executor_id,NEW.session_id,p.instance_id,clock_timestamp())
 THEN RAISE EXCEPTION 'Approved source-bound finance execution required' USING ERRCODE='P0036';END IF;
 IF NEW.refund_base_v>0 THEN lines:=lines||jsonb_build_array(jsonb_build_array(idx,s->>'platform_account','AVAILABLE','DEBIT',NEW.refund_base_v::text));idx:=idx+1;END IF;
 IF NEW.refund_surplus_v>0 THEN lines:=lines||jsonb_build_array(jsonb_build_array(idx,s->>'surplus_account','AVAILABLE','DEBIT',NEW.refund_surplus_v::text));idx:=idx+1;END IF;
 lines:=lines||jsonb_build_array(jsonb_build_array(idx,s->>'user_account','AVAILABLE','CREDIT',NEW.refund_v::text));
 IF NEW.journal_id IS DISTINCT FROM wallet.require_exception_journal('EX_POST_WAIVER:'||NEW.obligation_id::text,'TOURNAMENT_SETTLEMENT',lines) THEN RAISE EXCEPTION 'Exact funded compensating journal required' USING ERRCODE='P0036';END IF;
 SELECT COALESCE(sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END),0) INTO current_balance FROM wallet.ledger_entry WHERE account_id=(s->>'platform_account')::uuid AND bucket='AVAILABLE';
 SELECT (o.source->'pricing'->>'platform_v')::numeric-COALESCE((SELECT sum(refund_base_v::numeric) FROM wallet.post_compensation_execution WHERE instance_id=p.instance_id),0)-NEW.refund_base_v INTO expected_balance FROM tournament.no_show_outcome o WHERE instance_id=p.instance_id;
 IF current_balance<0 OR current_balance IS DISTINCT FROM expected_balance THEN RAISE EXCEPTION 'Funded correction reconciliation required' USING ERRCODE='P0036';END IF;
 IF NEW.refund_surplus_v>0 THEN
  SELECT COALESCE(sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END),0) INTO current_balance FROM wallet.ledger_entry WHERE account_id=(s->>'surplus_account')::uuid AND bucket='AVAILABLE';
  SELECT COALESCE(sum(pay.penalty_surplus_v::numeric),0)-COALESCE((SELECT sum(c.refund_surplus_v::numeric) FROM wallet.obligation_compensation c JOIN wallet.penalty_obligation d ON d.id=c.obligation_id WHERE d.instance_id=p.instance_id),0)-COALESCE((SELECT sum(refund_surplus_v::numeric) FROM wallet.post_compensation_execution WHERE instance_id=p.instance_id),0)-NEW.refund_surplus_v INTO expected_balance FROM wallet.penalty_obligation_payment pay JOIN wallet.penalty_obligation d ON d.id=pay.obligation_id WHERE d.instance_id=p.instance_id;
  IF current_balance<0 OR current_balance IS DISTINCT FROM expected_balance THEN RAISE EXCEPTION 'Retained surplus reconciliation required' USING ERRCODE='P0036';END IF;
 END IF;
 proof:=encode(public.digest(p.source_hash||':'||NEW.journal_id::text||':'||current_balance::text,'sha256'),'hex');
 NEW.receipt:=jsonb_build_object('obligation_id',NEW.obligation_id,'plan_id',p.id,'case_id',p.case_id,'refund_v',NEW.refund_v::text,'journal_id',NEW.journal_id,'source_hash',p.source_hash,'original_proof_hash',s->>'original_proof_hash','correction_proof_hash',proof,'status','COMPENSATED');NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guard_post_compensation_execution BEFORE INSERT ON wallet.post_compensation_execution FOR EACH ROW EXECUTE FUNCTION wallet.guard_post_compensation_execution();
CREATE OR REPLACE VIEW wallet.effective_obligation_compensation AS
 SELECT obligation_id,write_off_v,refund_v FROM wallet.obligation_compensation UNION ALL SELECT obligation_id,0::bigint,refund_v FROM wallet.post_compensation_execution;
CREATE OR REPLACE FUNCTION wallet.reject_waived_payment() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM wallet.effective_obligation_compensation WHERE obligation_id=NEW.obligation_id) THEN RAISE EXCEPTION 'Original obligation already compensated';END IF;RETURN NEW;END $$;
DO $$ DECLARE t TEXT;BEGIN
 FOREACH t IN ARRAY ARRAY['post_compensation_plan','post_compensation_approval','post_compensation_execution'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_post_compensation BEFORE UPDATE OR DELETE ON wallet.%I FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation()',t);
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN GRANT SELECT,INSERT ON wallet.post_compensation_plan,wallet.post_compensation_approval,wallet.post_compensation_execution TO tournament_runtime;GRANT SELECT ON wallet.effective_obligation_compensation TO tournament_runtime;END IF;
END $$;
-- A completed source-specific compensation clears only its own financial-review hold.
CREATE VIEW moderation.completed_financial_case AS
 SELECT p.case_id,e.instance_id,e.receipt->>'correction_proof_hash' AS correction_proof_hash
 FROM wallet.post_compensation_execution e JOIN wallet.post_compensation_plan p ON p.id=e.plan_id;
CREATE OR REPLACE FUNCTION tournament.block_unresolved_exception_finality() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM moderation.exception_case c LEFT JOIN moderation.exception_case_resolution r ON r.case_id=c.id WHERE c.instance_id=NEW.instance_id AND (c.closed_at IS NULL OR (r.effect='REOPEN_REQUIRED' AND NOT EXISTS(SELECT 1 FROM moderation.completed_financial_case f WHERE f.case_id=c.id)))) THEN RAISE EXCEPTION 'Unresolved review blocks finality' USING ERRCODE='P0029';END IF;RETURN NEW;END $$;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN GRANT SELECT ON moderation.completed_financial_case TO tournament_runtime;END IF;END $$;
