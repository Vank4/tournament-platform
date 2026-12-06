-- CCR-045: immutable budget approval only; no journal or result execution authority.
CREATE FUNCTION wallet.paid_correction_budget_source(proposal_uuid UUID) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE p tournament.result_correction_proposal%ROWTYPE; s JSONB; capture wallet.sandbox_capture%ROWTYPE; f wallet.sandbox_financial_finality%ROWTYPE;
 instance_uuid UUID; final_uuid UUID; winning UUID; losing UUID; rank_one BIGINT:=0; rank_two BIGINT:=0; e JSONB; member JSONB; position_amount BIGINT; member_count INTEGER; member_index INTEGER; old_amount BIGINT; proposed_amount BIGINT; increases NUMERIC:=0; decreases NUMERIC:=0; recipients JSONB:='[]'::jsonb;
BEGIN
 SELECT * INTO p FROM tournament.result_correction_proposal WHERE id=proposal_uuid;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Paid proposal required' USING ERRCODE='P0045';END IF;
 SELECT tournament_instance_id INTO instance_uuid FROM tournament.match WHERE id=p.match_id;
 PERFORM id FROM tournament.tournament_instance WHERE id=instance_uuid FOR UPDATE;
 s:=tournament.read_final_result_source(p.match_id);
 SELECT * INTO capture FROM wallet.sandbox_capture WHERE instance_id=instance_uuid;
 SELECT * INTO f FROM wallet.sandbox_financial_finality WHERE instance_id=instance_uuid;
 IF s->>'kind' IS DISTINCT FROM 'PLAYED' OR s->>'next_match_id' IS NOT NULL OR encode(public.digest(s::text,'sha256'),'hex') IS DISTINCT FROM p.expected_source_hash OR f.instance_id IS NULL OR capture.instance_id IS NULL
 OR f.terms_hash IS DISTINCT FROM s->>'terms_hash' OR f.terms_id IS DISTINCT FROM (s->>'terms_id')::uuid
 OR f.result_hash IS DISTINCT FROM (SELECT source_hash FROM tournament.registration_lifecycle_transition WHERE instance_id=instance_uuid AND action='FINALIZE')
 THEN RAISE EXCEPTION 'Settled original paid final source required' USING ERRCODE='P0045';END IF;
 SELECT entry_id INTO winning FROM tournament.match_participant WHERE match_id=p.match_id AND slot=CASE WHEN p.score_a>p.score_b THEN 'A' ELSE 'B' END;
 SELECT entry_id INTO losing FROM tournament.match_participant WHERE match_id=p.match_id AND slot=CASE WHEN p.score_a>p.score_b THEN 'B' ELSE 'A' END;
 IF winning IS NULL OR losing IS NULL OR winning=losing THEN RAISE EXCEPTION 'Original participants required' USING ERRCODE='P0045';END IF;
 SELECT COALESCE((x->>'amount_v')::bigint,0) INTO rank_one FROM jsonb_array_elements(capture.source->'tournament'->'settlement'->'prize_positions') x WHERE (x->>'position_from')::int<=1 AND (x->>'position_to')::int>=1;
 SELECT COALESCE((x->>'amount_v')::bigint,0) INTO rank_two FROM jsonb_array_elements(capture.source->'tournament'->'settlement'->'prize_positions') x WHERE (x->>'position_from')::int<=2 AND (x->>'position_to')::int>=2;
 rank_one:=COALESCE(rank_one,0);rank_two:=COALESCE(rank_two,0);
 FOR e IN SELECT value FROM jsonb_array_elements(capture.source->'tournament'->'entries') LOOP
  member_count:=jsonb_array_length(e->'members');member_index:=0;
  IF member_count<1 OR member_count>1280 THEN RAISE EXCEPTION 'Captured roster required' USING ERRCODE='P0045';END IF;
  FOR member IN SELECT value FROM jsonb_array_elements(e->'members') ORDER BY value->>'user_id' LOOP
   SELECT COALESCE(sum(amount_v),0)::bigint INTO old_amount FROM wallet.sandbox_entitlement WHERE instance_id=instance_uuid AND kind='PRIZE' AND user_id=(member->>'user_id')::uuid;
   IF (e->>'id')::uuid IN(winning,losing) THEN
    position_amount:=CASE WHEN (e->>'id')::uuid=winning THEN rank_one ELSE rank_two END;
    proposed_amount:=position_amount/member_count+CASE WHEN member_index<position_amount%member_count THEN 1 ELSE 0 END;
   ELSE proposed_amount:=old_amount;END IF;
   IF old_amount>0 OR proposed_amount>0 THEN recipients:=recipients||jsonb_build_array(jsonb_build_object('user_id',member->>'user_id','original_v',old_amount::text,'proposed_v',proposed_amount::text,'increase_v',GREATEST(proposed_amount-old_amount,0)::text,'reduction_v',GREATEST(old_amount-proposed_amount,0)::text));END IF;
   increases:=increases+GREATEST(proposed_amount-old_amount,0);decreases:=decreases+GREATEST(old_amount-proposed_amount,0);member_index:=member_index+1;
  END LOOP;
 END LOOP;
 IF increases<>decreases OR increases>9223372036854775807 THEN RAISE EXCEPTION 'Conserved paid correction required' USING ERRCODE='P0045';END IF;
 SELECT jsonb_agg(x ORDER BY x->>'user_id') INTO recipients FROM jsonb_array_elements(recipients) x;
 RETURN jsonb_build_object('proposal_id',p.id,'match_id',p.match_id,'instance_id',instance_uuid,'source_hash',p.expected_source_hash,'terms_hash',f.terms_hash,'result_set_hash',f.result_hash,'original_proof_hash',f.proof_hash,'payment_stage','SETTLED','recipients',COALESCE(recipients,'[]'::jsonb),'additional_funding_required_v',increases::text,'unrecovered_reductions_v',decreases::text,'execution_allowed',false);
END $$;
CREATE TABLE wallet.paid_correction_plan (
 id UUID PRIMARY KEY,proposal_id UUID NOT NULL REFERENCES tournament.result_correction_proposal(id),instance_id UUID NOT NULL REFERENCES wallet.sandbox_capture(instance_id),
 funding_account_id UUID NOT NULL REFERENCES wallet.wallet_account(id),amount_v BIGINT NOT NULL CHECK(amount_v>0),assessment JSONB NOT NULL,assessment_hash TEXT NOT NULL CHECK(assessment_hash~'^[a-f0-9]{64}$'),
 maker_id UUID NOT NULL REFERENCES identity.user_account(id),session_id UUID NOT NULL REFERENCES identity.session(id),created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet.paid_correction_budget_approval (
 plan_id UUID PRIMARY KEY REFERENCES wallet.paid_correction_plan(id),checker_id UUID NOT NULL REFERENCES identity.user_account(id),session_id UUID NOT NULL REFERENCES identity.session(id),created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet.paid_correction_budget_release (
 plan_id UUID PRIMARY KEY REFERENCES wallet.paid_correction_budget_approval(plan_id),actor_id UUID NOT NULL REFERENCES identity.user_account(id),session_id UUID NOT NULL REFERENCES identity.session(id),created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION wallet.paid_correction_budget_staff(actor UUID,sid UUID,match_uuid UUID) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
 SELECT tournament.correction_staff(actor,sid,match_uuid,clock_timestamp()) AND EXISTS(SELECT 1 FROM identity.local_staff WHERE user_id=actor AND revoked_at IS NULL AND 'FINANCE'=ANY(capabilities))
$$;
CREATE FUNCTION wallet.guard_paid_correction_budget() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p wallet.paid_correction_plan%ROWTYPE; expected JSONB; match_uuid UUID; available NUMERIC; reserved NUMERIC;
BEGIN
 IF TG_TABLE_NAME='paid_correction_plan' THEN
  expected:=wallet.paid_correction_budget_source(NEW.proposal_id);match_uuid:=(expected->>'match_id')::uuid;
  IF NEW.assessment IS DISTINCT FROM expected OR NEW.instance_id IS DISTINCT FROM (expected->>'instance_id')::uuid OR NEW.amount_v IS DISTINCT FROM (expected->>'additional_funding_required_v')::bigint
  OR NOT wallet.paid_correction_budget_staff(NEW.maker_id,NEW.session_id,match_uuid) OR NOT EXISTS(SELECT 1 FROM wallet.sandbox_fund_account f JOIN wallet.wallet_account a ON a.id=f.account_id WHERE f.instance_id=NEW.instance_id AND f.bucket='PLATFORM' AND f.account_id=NEW.funding_account_id AND a.currency='FAKE_V' AND a.account_type='SANDBOX_CLEARING' AND a.user_id IS NULL)
  THEN RAISE EXCEPTION 'Exact assessment and explicit eligible funding account required' USING ERRCODE='P0045';END IF;
  NEW.assessment_hash:=encode(public.digest(expected::text,'sha256'),'hex');
 ELSE
  SELECT * INTO p FROM wallet.paid_correction_plan WHERE id=NEW.plan_id;
  PERFORM id FROM tournament.tournament_instance WHERE id=p.instance_id FOR UPDATE;
  PERFORM id FROM wallet.wallet_account WHERE id=p.funding_account_id FOR UPDATE;
  SELECT match_id INTO match_uuid FROM tournament.result_correction_proposal WHERE id=p.proposal_id;
  IF TG_TABLE_NAME='paid_correction_budget_release' THEN
   IF NOT wallet.paid_correction_budget_staff(NEW.actor_id,NEW.session_id,match_uuid) THEN RAISE EXCEPTION 'Authorized budget release required' USING ERRCODE='P0045';END IF;
  ELSE
   expected:=wallet.paid_correction_budget_source(p.proposal_id);
   IF p.maker_id=NEW.checker_id OR NOT wallet.paid_correction_budget_staff(NEW.checker_id,NEW.session_id,match_uuid) OR NOT wallet.paid_correction_budget_staff(p.maker_id,p.session_id,match_uuid) OR expected IS DISTINCT FROM p.assessment
   OR EXISTS(SELECT 1 FROM wallet.paid_correction_budget_release WHERE plan_id=p.id)
   OR EXISTS(SELECT 1 FROM wallet.paid_correction_budget_approval a JOIN wallet.paid_correction_plan q ON q.id=a.plan_id WHERE q.proposal_id=p.proposal_id AND q.id<>p.id AND NOT EXISTS(SELECT 1 FROM wallet.paid_correction_budget_release r WHERE r.plan_id=q.id))
   THEN RAISE EXCEPTION 'Independent current budget approval required' USING ERRCODE='P0045';END IF;
   SELECT COALESCE(sum(CASE direction WHEN 'CREDIT' THEN amount_v ELSE -amount_v END),0) INTO available FROM wallet.ledger_entry WHERE account_id=p.funding_account_id AND bucket='AVAILABLE';
   SELECT COALESCE(sum(plan.amount_v),0) INTO reserved FROM wallet.paid_correction_budget_approval a JOIN wallet.paid_correction_plan plan ON plan.id=a.plan_id WHERE plan.funding_account_id=p.funding_account_id AND plan.id<>p.id AND NOT EXISTS(SELECT 1 FROM wallet.paid_correction_budget_release r WHERE r.plan_id=plan.id);
   IF available<reserved+p.amount_v THEN RAISE EXCEPTION 'Insufficient unreserved approved funds' USING ERRCODE='P0045';END IF;
  END IF;
 END IF;
 NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guard_paid_plan BEFORE INSERT ON wallet.paid_correction_plan FOR EACH ROW EXECUTE FUNCTION wallet.guard_paid_correction_budget();
CREATE TRIGGER guard_paid_budget BEFORE INSERT ON wallet.paid_correction_budget_approval FOR EACH ROW EXECUTE FUNCTION wallet.guard_paid_correction_budget();
CREATE TRIGGER guard_paid_budget_release BEFORE INSERT ON wallet.paid_correction_budget_release FOR EACH ROW EXECUTE FUNCTION wallet.guard_paid_correction_budget();
DO $$ DECLARE name TEXT;BEGIN
 FOREACH name IN ARRAY ARRAY['paid_correction_plan','paid_correction_budget_approval','paid_correction_budget_release'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_paid_budget BEFORE UPDATE OR DELETE ON wallet.%I FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation()',name);
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN EXECUTE format('GRANT SELECT,INSERT ON wallet.%I TO tournament_runtime',name);END IF;
 END LOOP;
END $$;
