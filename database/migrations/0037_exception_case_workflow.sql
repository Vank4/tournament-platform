-- CCR-029: real reviewed cases, not proof seeds or arbitrary financial authority.
CREATE TABLE moderation.exception_case (
 id UUID PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN('APPEAL','CLEARANCE','REVOCATION','REOPEN')),
 instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id), review_id UUID REFERENCES tournament.absence_confirmation(review_id),
 outcome_id UUID REFERENCES tournament.no_show_outcome(id), subject_id UUID REFERENCES identity.user_account(id),
 target_kind TEXT CHECK(target_kind IN('CLEARANCE','WAIVER')), target_id UUID,
 source_hash TEXT NOT NULL CHECK(source_hash~'^[a-f0-9]{64}$'), created_by UUID NOT NULL REFERENCES identity.user_account(id),
 revision BIGINT NOT NULL DEFAULT 1 CHECK(revision>0), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), closed_at TIMESTAMPTZ,
 CHECK((target_kind IS NULL)=(target_id IS NULL)), CHECK((kind IN('APPEAL','REOPEN') AND review_id IS NOT NULL AND subject_id IS NOT NULL) OR kind IN('CLEARANCE','REVOCATION'))
);
CREATE UNIQUE INDEX one_normal_absence_appeal ON moderation.exception_case(review_id) WHERE kind='APPEAL';
CREATE UNIQUE INDEX one_open_clearance_case ON moderation.exception_case(instance_id) WHERE kind='CLEARANCE' AND closed_at IS NULL;
CREATE INDEX exception_case_instance ON moderation.exception_case(instance_id,created_at,id);
CREATE TABLE moderation.exception_case_evidence (
 id UUID PRIMARY KEY, case_id UUID NOT NULL REFERENCES moderation.exception_case(id), sequence INTEGER NOT NULL CHECK(sequence>0),
 author_id UUID NOT NULL REFERENCES identity.user_account(id), statement TEXT NOT NULL CHECK(length(statement) BETWEEN 1 AND 4096),
 content_hash TEXT NOT NULL CHECK(content_hash~'^[a-f0-9]{64}$'), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), UNIQUE(case_id,sequence)
);
CREATE TABLE moderation.exception_case_proposal (
 id UUID PRIMARY KEY, case_id UUID NOT NULL REFERENCES moderation.exception_case(id), revision BIGINT NOT NULL,
 action TEXT NOT NULL CHECK(action IN('UPHOLD','DISMISS_REQUEST','WAIVE_ADDITIONAL_OBLIGATION','ISSUE_CLEARANCE','REVOKE_CLEARANCE','REVOKE_WAIVER','OPEN_FINANCIAL_REVIEW')),
 maker_id UUID NOT NULL REFERENCES identity.user_account(id), session_id UUID NOT NULL REFERENCES identity.session(id), evidence_hash TEXT NOT NULL CHECK(evidence_hash~'^[a-f0-9]{64}$'), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE moderation.exception_case_approval (
 id UUID PRIMARY KEY, proposal_id UUID NOT NULL UNIQUE REFERENCES moderation.exception_case_proposal(id),
 checker_id UUID NOT NULL REFERENCES identity.user_account(id), session_id UUID NOT NULL REFERENCES identity.session(id), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE moderation.exception_case_resolution (
 case_id UUID PRIMARY KEY REFERENCES moderation.exception_case(id), approval_id UUID NOT NULL UNIQUE REFERENCES moderation.exception_case_approval(id),
 effect TEXT NOT NULL CHECK(effect IN('APPLIED','REOPEN_REQUIRED')), receipt JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE moderation.obligation_waiver_revocation (
 decision_id UUID PRIMARY KEY REFERENCES moderation.obligation_waiver_evidence(id), approval_id UUID NOT NULL UNIQUE REFERENCES moderation.exception_case_approval(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE moderation.walkover_clearance ADD COLUMN workflow_approval_id UUID UNIQUE REFERENCES moderation.exception_case_approval(id);
ALTER TABLE moderation.walkover_clearance_revocation ADD COLUMN workflow_case_id UUID REFERENCES moderation.exception_case(id);
ALTER TABLE moderation.obligation_waiver_evidence ADD COLUMN workflow_approval_id UUID UNIQUE REFERENCES moderation.exception_case_approval(id);
CREATE FUNCTION moderation.case_evidence_digest(case_uuid UUID,action_text TEXT,revision_n BIGINT) RETURNS TEXT LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT encode(public.digest(c.source_hash||':'||revision_n::text||':'||action_text||':'||COALESCE((SELECT string_agg(e.content_hash,':' ORDER BY sequence) FROM moderation.exception_case_evidence e WHERE e.case_id=c.id),''),'sha256'),'hex') FROM moderation.exception_case c WHERE c.id=case_uuid
$$;
CREATE FUNCTION moderation.guard_exception_case() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r tournament.absence_review%ROWTYPE; subject_uuid UUID; o tournament.no_show_outcome%ROWTYPE;
BEGIN
 PERFORM id FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 IF NEW.review_id IS NOT NULL THEN
  SELECT * INTO r FROM tournament.absence_review WHERE id=NEW.review_id;
  SELECT user_id INTO subject_uuid FROM tournament.tournament_roster_member WHERE id=r.roster_member_id;
  IF r.instance_id IS DISTINCT FROM NEW.instance_id OR subject_uuid IS DISTINCT FROM NEW.subject_id OR (NEW.kind='APPEAL' AND NEW.created_by IS DISTINCT FROM subject_uuid) THEN RAISE EXCEPTION 'Owned confirmed absence review required' USING ERRCODE='P0029';END IF;
 END IF;
 IF NEW.outcome_id IS NOT NULL THEN SELECT * INTO o FROM tournament.no_show_outcome WHERE id=NEW.outcome_id;IF o.instance_id IS DISTINCT FROM NEW.instance_id THEN RAISE EXCEPTION 'Original case outcome required' USING ERRCODE='P0029';END IF;END IF;
 NEW.created_at:=clock_timestamp();NEW.closed_at:=NULL;NEW.revision:=1;RETURN NEW;
END $$;
CREATE TRIGGER guarded_exception_case BEFORE INSERT ON moderation.exception_case FOR EACH ROW EXECUTE FUNCTION moderation.guard_exception_case();
CREATE FUNCTION moderation.guard_exception_case_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c moderation.exception_case%ROWTYPE; seq INTEGER;
BEGIN
 SELECT * INTO c FROM moderation.exception_case WHERE id=NEW.case_id FOR UPDATE;
 SELECT COALESCE(max(sequence),0)+1 INTO seq FROM moderation.exception_case_evidence WHERE case_id=c.id;
 IF c.id IS NULL OR c.closed_at IS NOT NULL OR NEW.sequence<>seq OR NEW.content_hash<>encode(public.digest(NEW.statement,'sha256'),'hex') THEN RAISE EXCEPTION 'Immutable open-case evidence required' USING ERRCODE='P0029';END IF;
 NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guarded_exception_evidence BEFORE INSERT ON moderation.exception_case_evidence FOR EACH ROW EXECUTE FUNCTION moderation.guard_exception_case_evidence();
CREATE FUNCTION moderation.stamp_exception_workflow() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.created_at:=clock_timestamp();RETURN NEW;END $$;
CREATE TRIGGER stamp_case_proposal BEFORE INSERT ON moderation.exception_case_proposal FOR EACH ROW EXECUTE FUNCTION moderation.stamp_exception_workflow();
CREATE TRIGGER stamp_case_approval BEFORE INSERT ON moderation.exception_case_approval FOR EACH ROW EXECUTE FUNCTION moderation.stamp_exception_workflow();
CREATE FUNCTION tournament.block_unresolved_exception_finality() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM moderation.exception_case c LEFT JOIN moderation.exception_case_resolution r ON r.case_id=c.id WHERE c.instance_id=NEW.instance_id AND (c.closed_at IS NULL OR r.effect='REOPEN_REQUIRED')) THEN RAISE EXCEPTION 'Unresolved review blocks finality' USING ERRCODE='P0029';END IF;RETURN NEW;END $$;
CREATE TRIGGER unresolved_review_finality BEFORE INSERT ON tournament.walkover_finality FOR EACH ROW EXECUTE FUNCTION tournament.block_unresolved_exception_finality();
CREATE FUNCTION moderation.block_case_clearances(case_uuid UUID) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE c moderation.exception_case%ROWTYPE;
BEGIN
 SELECT * INTO c FROM moderation.exception_case WHERE id=case_uuid;
 IF c.id IS NULL OR c.closed_at IS NOT NULL THEN RAISE EXCEPTION 'Open case required';END IF;
 PERFORM id FROM tournament.tournament_instance WHERE id=c.instance_id FOR UPDATE;
 INSERT INTO moderation.walkover_clearance_revocation(clearance_id,workflow_case_id)
 SELECT s.id,c.id FROM moderation.walkover_clearance s JOIN tournament.no_show_outcome o ON o.id=s.outcome_id WHERE o.instance_id=c.instance_id AND c.kind<>'CLEARANCE' AND NOT EXISTS(SELECT 1 FROM wallet.exception_execution_receipt WHERE instance_id=c.instance_id) ON CONFLICT DO NOTHING;
END $$;
CREATE FUNCTION moderation.finish_exception_case(approval_uuid UUID) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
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
  IF c.kind<>'APPEAL' OR r.classification<>'PLAYER_FAULT' THEN RAISE EXCEPTION 'Original Player fault obligation required' USING ERRCODE='P0029';END IF;
  SELECT * INTO debt FROM wallet.penalty_obligation WHERE source_ref=r.id AND user_id=c.subject_id AND instance_id=c.instance_id;
  IF debt.id IS NULL THEN RAISE EXCEPTION 'Original obligation required' USING ERRCODE='P0029';END IF;
  IF EXISTS(SELECT 1 FROM wallet.exception_execution WHERE instance_id=c.instance_id) THEN effect_text:='REOPEN_REQUIRED';ELSE
   source_uuid:=gen_random_uuid();INSERT INTO moderation.obligation_waiver_evidence(id,appeal_id,obligation_id,original_decider_id,maker_id,checker_id,revision,evidence_hash,resolved_at,workflow_approval_id) VALUES(source_uuid,c.id,debt.id,original_checker,p.maker_id,a.checker_id,a.id::text,p.evidence_hash,clock_timestamp(),a.id);
  END IF;
 ELSIF p.action='ISSUE_CLEARANCE' THEN
  SELECT * INTO o FROM tournament.no_show_outcome WHERE id=c.outcome_id;SELECT * INTO n FROM notification.walkover_notice_proof WHERE outcome_id=o.id;
  IF c.kind<>'CLEARANCE' OR n.id IS NULL OR n.delivered_at+interval '24 hours'>clock_timestamp() OR o.source->'walkover_finality'->>'appeal_window_seconds' IS DISTINCT FROM '86400'
  OR EXISTS(SELECT 1 FROM moderation.exception_case x LEFT JOIN moderation.exception_case_resolution z ON z.case_id=x.id WHERE x.instance_id=c.instance_id AND x.id<>c.id AND (x.closed_at IS NULL OR z.effect='REOPEN_REQUIRED'))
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
REVOKE ALL ON FUNCTION moderation.finish_exception_case(UUID),moderation.block_case_clearances(UUID) FROM PUBLIC;
DO $$ DECLARE t TEXT;BEGIN
 FOREACH t IN ARRAY ARRAY['exception_case_evidence','exception_case_proposal','exception_case_approval','exception_case_resolution','obligation_waiver_revocation'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_case_record BEFORE UPDATE OR DELETE ON moderation.%I FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation()',t);
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
  GRANT SELECT,INSERT ON moderation.exception_case,moderation.exception_case_evidence,moderation.exception_case_proposal,moderation.exception_case_approval TO tournament_runtime;
  GRANT UPDATE(revision) ON moderation.exception_case TO tournament_runtime;
  GRANT SELECT ON moderation.exception_case_resolution,moderation.obligation_waiver_revocation TO tournament_runtime;
  GRANT EXECUTE ON FUNCTION moderation.finish_exception_case(UUID),moderation.block_case_clearances(UUID) TO tournament_runtime;
 END IF;
END $$;
