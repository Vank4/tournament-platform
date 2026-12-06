-- CCR-031. No scoring preset, provider seed, admission or Wallet grant.
CREATE TABLE tournament.br_revision (
 id UUID PRIMARY KEY, match_id UUID NOT NULL REFERENCES tournament.match(id), revision BIGINT NOT NULL CHECK(revision>0),
 terms_id UUID NOT NULL REFERENCES tournament.registration_terms(id), author_id UUID NOT NULL REFERENCES identity.user_account(id),
 session_id UUID NOT NULL REFERENCES identity.session(id), policy JSONB NOT NULL, placements JSONB NOT NULL, computed JSONB NOT NULL,
 source_hash TEXT NOT NULL CHECK(source_hash~'^[a-f0-9]{64}$'), evidence_statement TEXT NOT NULL CHECK(length(evidence_statement) BETWEEN 1 AND 4096),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), UNIQUE(match_id,revision)
);
CREATE TABLE tournament.br_submission (
 revision_id UUID PRIMARY KEY REFERENCES tournament.br_revision(id), author_id UUID NOT NULL REFERENCES identity.user_account(id),
 session_id UUID NOT NULL REFERENCES identity.session(id), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE tournament.br_review (
 revision_id UUID PRIMARY KEY REFERENCES tournament.br_submission(revision_id), reviewer_id UUID NOT NULL REFERENCES identity.user_account(id),
 session_id UUID NOT NULL REFERENCES identity.session(id), evidence_statement TEXT NOT NULL CHECK(length(evidence_statement) BETWEEN 1 AND 4096),
 reviewed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), dispute_closes_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE tournament.br_final (
 match_id UUID PRIMARY KEY REFERENCES tournament.match(id), revision_id UUID NOT NULL UNIQUE REFERENCES tournament.br_review(revision_id),
 finalized_by UUID NOT NULL REFERENCES identity.user_account(id), session_id UUID NOT NULL REFERENCES identity.session(id),
 finalized_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION tournament.result_staff(user_uuid UUID,session_uuid UUID,caps TEXT[]) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM identity.local_staff g JOIN identity.user_account u ON u.id=g.user_id JOIN identity.session s ON s.user_id=u.id JOIN identity.local_staff_session m ON m.session_id=s.id
 WHERE u.id=user_uuid AND s.id=session_uuid AND u.status='ACTIVE' AND u.email_verified_at IS NOT NULL AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()
 AND g.revoked_at IS NULL AND g.capabilities @> caps AND m.verified_until>clock_timestamp())
$$;
CREATE FUNCTION tournament.br_operator(user_uuid UUID,session_uuid UUID,instance_uuid UUID) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM operation.operator_assignment a JOIN operation.operator_profile p ON p.user_id=a.operator_user_id JOIN identity.user_account u ON u.id=p.user_id JOIN identity.session s ON s.user_id=u.id
 WHERE a.operator_user_id=user_uuid AND a.tournament_instance_id=instance_uuid AND a.state='ACTIVE' AND p.status='ACTIVE' AND u.status='ACTIVE' AND u.email_verified_at IS NOT NULL AND s.id=session_uuid AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp())
$$;
CREATE FUNCTION tournament.compute_br_scores(p JSONB,rows_json JSONB) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE n INTEGER; row_json JSONB; deduction JSONB; rule JSONB; result_json JSONB;
BEGIN
 n:=(p->>'entry_count')::int;
 IF n NOT BETWEEN 2 AND 128 OR p->>'scoring' NOT IN('PLACEMENT_ONLY','POINTS') OR p->'review_required'<>'true'::jsonb OR jsonb_array_length(p->'rank_points')<>n
 OR (p->>'kill_points')::int NOT BETWEEN 0 AND 10000 OR (p->>'max_kills')::int NOT BETWEEN 0 AND 10000 OR (p->>'dispute_seconds')::int NOT BETWEEN 1 AND 604800
 OR p->'tie_break' NOT IN ('["PLACEMENT_ASC"]'::jsonb,'["TOTAL_POINTS_DESC","PLACEMENT_ASC"]'::jsonb,'["TOTAL_POINTS_DESC","KILLS_DESC","PLACEMENT_ASC"]'::jsonb)
 OR (p->>'scoring'='POINTS' AND p->'tie_break'->>0<>'TOTAL_POINTS_DESC')
 OR jsonb_typeof(rows_json)<>'array' OR jsonb_array_length(rows_json)<>n THEN RAISE EXCEPTION 'Invalid BR policy or rows' USING ERRCODE='P0032'; END IF;
 IF p->>'scoring'='PLACEMENT_ONLY' AND ((p->>'kill_points')::int<>0 OR (p->>'max_kills')::int<>0 OR jsonb_array_length(p->'penalty_rules')<>0 OR p->'tie_break'<>'["PLACEMENT_ASC"]'::jsonb OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p->'rank_points') x WHERE x::int<>0)) THEN RAISE EXCEPTION 'Invalid placement-only policy' USING ERRCODE='P0032'; END IF;
 IF (SELECT count(DISTINCT x->>'entry_id') FROM jsonb_array_elements(rows_json) x)<>n OR (SELECT count(DISTINCT (x->>'placement')::int) FROM jsonb_array_elements(rows_json) x)<>n THEN RAISE EXCEPTION 'Duplicate BR entry/placement' USING ERRCODE='P0032'; END IF;
 FOR row_json IN SELECT * FROM jsonb_array_elements(rows_json) LOOP
  IF row_json-ARRAY['entry_id','placement','kills','penalties']<>'{}'::jsonb OR NOT row_json ?& ARRAY['entry_id','placement','kills','penalties']
  OR jsonb_typeof(row_json->'placement')<>'number' OR (row_json->>'placement') !~ '^[0-9]+$' OR (row_json->>'placement')::int NOT BETWEEN 1 AND n
  OR jsonb_typeof(row_json->'kills')<>'number' OR (row_json->>'kills') !~ '^[0-9]+$' OR (row_json->>'kills')::int NOT BETWEEN 0 AND (p->>'max_kills')::int
  OR jsonb_typeof(row_json->'penalties')<>'array' OR jsonb_array_length(row_json->'penalties')>32 THEN RAISE EXCEPTION 'Invalid BR row' USING ERRCODE='P0032'; END IF;
  IF (SELECT count(DISTINCT x->>'code') FROM jsonb_array_elements(row_json->'penalties') x)<>jsonb_array_length(row_json->'penalties') THEN RAISE EXCEPTION 'Duplicate deduction' USING ERRCODE='P0032'; END IF;
  FOR deduction IN SELECT * FROM jsonb_array_elements(row_json->'penalties') LOOP
   SELECT x INTO rule FROM jsonb_array_elements(p->'penalty_rules') x WHERE x->>'code'=deduction->>'code';
   IF rule IS NULL OR deduction-ARRAY['code','count']<>'{}'::jsonb OR jsonb_typeof(deduction->'count')<>'number' OR (deduction->>'count') !~ '^[0-9]+$' OR (deduction->>'count')::int NOT BETWEEN 1 AND (rule->>'max_count')::int THEN RAISE EXCEPTION 'Invalid deduction' USING ERRCODE='P0032'; END IF;
  END LOOP;
 END LOOP;
 WITH scored AS (
  SELECT x, (p->'rank_points'->>((x->>'placement')::int-1))::int AS rp,(x->>'kills')::int*(p->>'kill_points')::int AS kp,
  COALESCE((SELECT sum((d->>'count')::int*(r->>'points')::int)::int FROM jsonb_array_elements(x->'penalties') d JOIN jsonb_array_elements(p->'penalty_rules') r ON r->>'code'=d->>'code'),0) AS pp
  FROM jsonb_array_elements(rows_json) x
 ), ranked AS (
  SELECT *,row_number() OVER(ORDER BY CASE WHEN p->>'scoring'='POINTS' THEN rp+kp-pp ELSE 0 END DESC,CASE WHEN p->'tie_break' ? 'KILLS_DESC' THEN (x->>'kills')::int ELSE 0 END DESC,(x->>'placement')::int) AS rank FROM scored
 ) SELECT jsonb_agg(jsonb_build_object('entry_id',x->>'entry_id','placement',(x->>'placement')::int,'kills',(x->>'kills')::int,'penalties',COALESCE((SELECT jsonb_agg(d ORDER BY d->>'code') FROM jsonb_array_elements(x->'penalties') d),'[]'::jsonb),'rankPoints',rp,'killPoints',kp,'penaltyPoints',pp,'totalPoints',rp+kp-pp,'rank',rank) ORDER BY rank) INTO result_json FROM ranked;
 RETURN result_json;
END $$;
CREATE FUNCTION tournament.guard_br_record() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r tournament.br_revision%ROWTYPE; instance_uuid UUID; terms_row tournament.registration_terms%ROWTYPE; match_row tournament.match%ROWTYPE; next_revision BIGINT;
BEGIN
 IF TG_TABLE_NAME='br_revision' THEN r:=NEW; ELSE SELECT * INTO r FROM tournament.br_revision WHERE id=NEW.revision_id; END IF;
 SELECT tournament_instance_id INTO instance_uuid FROM tournament.match WHERE id=r.match_id;
 PERFORM id FROM tournament.tournament_instance WHERE id=instance_uuid FOR UPDATE;
 SELECT * INTO match_row FROM tournament.match WHERE id=r.match_id;
 IF match_row.state='CANCELLED' OR EXISTS(SELECT 1 FROM tournament.br_final WHERE match_id=r.match_id) OR NOT EXISTS(SELECT 1 FROM tournament.tournament_instance WHERE id=instance_uuid AND status IN('ROSTER_LOCKED','IN_PROGRESS'))
 OR NOT EXISTS(SELECT 1 FROM tournament.tournament_instance i JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id JOIN tournament.tournament_template t ON t.id=s.template_id WHERE i.id=instance_uuid AND t.format='BATTLE_ROYALE' AND match_row.next_match_id IS NULL)
 THEN RAISE EXCEPTION 'BR source unavailable/final' USING ERRCODE='P0032'; END IF;
 IF TG_TABLE_NAME='br_revision' THEN
  SELECT * INTO terms_row FROM tournament.registration_terms WHERE id=r.terms_id;
  SELECT COALESCE(max(revision),0)+1 INTO next_revision FROM tournament.br_revision WHERE match_id=r.match_id;
  IF r.revision<>next_revision OR r.policy IS DISTINCT FROM terms_row.document->'battle_royale' OR terms_row.policy_candidate_id IS NULL OR terms_row.document->>'instance_id'<>instance_uuid::text
  OR NOT EXISTS(SELECT 1 FROM tournament.registration_policy_approval WHERE candidate_id=terms_row.policy_candidate_id)
  OR r.computed IS DISTINCT FROM tournament.compute_br_scores(r.policy,r.placements)
  OR (SELECT array_agg((x->>'entry_id')::uuid ORDER BY (x->>'entry_id')::uuid) FROM jsonb_array_elements(r.placements) x) IS DISTINCT FROM (SELECT array_agg(entry_id ORDER BY entry_id) FROM tournament.match_participant WHERE match_id=r.match_id)
  OR EXISTS(SELECT 1 FROM tournament.match_participant p LEFT JOIN tournament.competition_entry e ON e.id=p.entry_id WHERE p.match_id=r.match_id AND (e.id IS NULL OR e.tournament_instance_id<>instance_uuid))
  OR EXISTS(SELECT 1 FROM tournament.competition_entry e JOIN tournament.tournament_roster_member m ON m.competition_entry_id=e.id WHERE e.tournament_instance_id=instance_uuid AND m.user_id=r.author_id)
  OR NOT (tournament.br_operator(r.author_id,r.session_id,instance_uuid) OR tournament.result_staff(r.author_id,r.session_id,ARRAY['TOURNAMENT_OPERATIONS']))
  THEN RAISE EXCEPTION 'Invalid original BR revision' USING ERRCODE='P0032'; END IF;
  NEW.created_at:=clock_timestamp();
 ELSE
  IF r.revision<>(SELECT max(revision) FROM tournament.br_revision WHERE match_id=r.match_id) THEN RAISE EXCEPTION 'Stale BR revision' USING ERRCODE='P0032'; END IF;
  IF TG_TABLE_NAME='br_submission' THEN
   IF NEW.author_id<>r.author_id OR NOT(tournament.br_operator(NEW.author_id,NEW.session_id,instance_uuid) OR tournament.result_staff(NEW.author_id,NEW.session_id,ARRAY['TOURNAMENT_OPERATIONS'])) THEN RAISE EXCEPTION 'BR author required' USING ERRCODE='P0032'; END IF;
   NEW.created_at:=clock_timestamp();
  ELSIF TG_TABLE_NAME='br_review' THEN
   IF NEW.reviewer_id=r.author_id OR NOT tournament.result_staff(NEW.reviewer_id,NEW.session_id,ARRAY['TOURNAMENT_OPERATIONS','MODERATION'])
   OR EXISTS(SELECT 1 FROM operation.operator_assignment WHERE tournament_instance_id=instance_uuid AND operator_user_id=NEW.reviewer_id)
   OR EXISTS(SELECT 1 FROM tournament.competition_entry e JOIN tournament.tournament_roster_member m ON m.competition_entry_id=e.id WHERE e.tournament_instance_id=instance_uuid AND m.user_id=NEW.reviewer_id)
   THEN RAISE EXCEPTION 'Independent BR reviewer required' USING ERRCODE='P0032'; END IF;
   NEW.reviewed_at:=clock_timestamp();NEW.dispute_closes_at:=NEW.reviewed_at+make_interval(secs=>(r.policy->>'dispute_seconds')::int);
  ELSE
   IF NEW.match_id<>r.match_id OR NOT tournament.result_staff(NEW.finalized_by,NEW.session_id,ARRAY['TOURNAMENT_OPERATIONS'])
   OR NOT EXISTS(SELECT 1 FROM tournament.br_review WHERE revision_id=r.id AND dispute_closes_at<=clock_timestamp())
   OR EXISTS(SELECT 1 FROM tournament.match_dispute WHERE match_id=r.match_id AND status IN('OPEN','UNDER_REVIEW'))
   THEN RAISE EXCEPTION 'BR finality blocked' USING ERRCODE='P0032'; END IF;
   NEW.finalized_at:=clock_timestamp();
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_br_revision BEFORE INSERT ON tournament.br_revision FOR EACH ROW EXECUTE FUNCTION tournament.guard_br_record();
CREATE TRIGGER guard_br_submission BEFORE INSERT ON tournament.br_submission FOR EACH ROW EXECUTE FUNCTION tournament.guard_br_record();
CREATE TRIGGER guard_br_review BEFORE INSERT ON tournament.br_review FOR EACH ROW EXECUTE FUNCTION tournament.guard_br_record();
CREATE TRIGGER guard_br_final BEFORE INSERT ON tournament.br_final FOR EACH ROW EXECUTE FUNCTION tournament.guard_br_record();
CREATE TRIGGER immutable_br_revision BEFORE UPDATE OR DELETE ON tournament.br_revision FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_br_submission BEFORE UPDATE OR DELETE ON tournament.br_submission FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_br_review BEFORE UPDATE OR DELETE ON tournament.br_review FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_br_final BEFORE UPDATE OR DELETE ON tournament.br_final FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
 GRANT SELECT,INSERT ON tournament.br_revision,tournament.br_submission,tournament.br_review,tournament.br_final TO tournament_runtime;
END IF; END $$;
