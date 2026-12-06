-- CCR-033. No provider seed, SeasonPoint mapping or Wallet authority.
ALTER TABLE tournament.match DROP CONSTRAINT match_state_check;
ALTER TABLE tournament.match ADD CHECK(state IN('PENDING','SCHEDULED','READY','IN_PROGRESS','RESULT_PENDING','PROVISIONAL','COMPLETED','DISPUTED','CANCELLED','FINAL'));
ALTER TABLE tournament.match_submission ADD COLUMN session_id UUID REFERENCES identity.session(id),ADD COLUMN source_terms_id UUID REFERENCES tournament.registration_terms(id);
CREATE FUNCTION tournament.guard_reviewed_head_submission() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m tournament.match%ROWTYPE; t tournament.registration_terms%ROWTYPE;
BEGIN
 IF TG_OP<>'INSERT' AND OLD.source_terms_id IS NOT NULL THEN RAISE EXCEPTION 'Reviewed captain submission is immutable';END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;
 IF NEW.source_terms_id IS NULL THEN RETURN NEW;END IF;
 SELECT * INTO m FROM tournament.match WHERE id=NEW.match_id;SELECT * INTO t FROM tournament.registration_terms WHERE id=NEW.source_terms_id;
 IF m.started_at IS NULL OR m.started_at>clock_timestamp() OR m.state NOT IN('IN_PROGRESS','RESULT_PENDING') OR t.policy_candidate_id IS NULL OR t.document->>'instance_id'<>m.tournament_instance_id::text
 OR t.document->'head_to_head'->>'evidence_source' IS DISTINCT FROM 'DUAL_CAPTAIN_SUBMISSIONS'
 OR NOT EXISTS(SELECT 1 FROM tournament.match_participant p JOIN tournament.competition_entry e ON e.id=p.entry_id WHERE p.match_id=m.id AND e.id=NEW.entry_id AND e.captain_user_id=NEW.submitter_user_id)
 OR NEW.submitter_role<>'CAPTAIN' OR NOT EXISTS(SELECT 1 FROM identity.session s JOIN identity.user_account u ON u.id=s.user_id WHERE s.id=NEW.session_id AND u.id=NEW.submitter_user_id AND u.status='ACTIVE' AND u.email_verified_at IS NOT NULL AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'Original authenticated captain source required' USING ERRCODE='P0033';END IF;
 NEW.submitted_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guard_reviewed_head_submission BEFORE INSERT OR UPDATE OR DELETE ON tournament.match_submission FOR EACH ROW EXECUTE FUNCTION tournament.guard_reviewed_head_submission();
CREATE TABLE tournament.final_result_effect (
 match_id UUID PRIMARY KEY REFERENCES tournament.match(id), source_id UUID NOT NULL UNIQUE, source JSONB NOT NULL,
 source_hash TEXT NOT NULL CHECK(source_hash~'^[a-f0-9]{64}$'), recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE engagement.canonical_result_fact (
 match_id UUID NOT NULL REFERENCES tournament.final_result_effect(match_id), user_id UUID NOT NULL REFERENCES identity.user_account(id),
 entry_id UUID NOT NULL REFERENCES tournament.competition_entry(id), game_id UUID NOT NULL REFERENCES game.game(id), mode_id UUID NOT NULL REFERENCES game.game_mode(id),
 source_hash TEXT NOT NULL CHECK(source_hash~'^[a-f0-9]{64}$'), kind TEXT NOT NULL CHECK(kind IN('PLAYED','BR')),
 played INTEGER NOT NULL CHECK(played IN(0,1)), wins INTEGER NOT NULL CHECK(wins IN(0,1)), losses INTEGER NOT NULL CHECK(losses IN(0,1)),
 br_sessions INTEGER NOT NULL CHECK(br_sessions IN(0,1)), first_places INTEGER NOT NULL CHECK(first_places IN(0,1)), placement INTEGER CHECK(placement BETWEEN 1 AND 128),
 occurred_at TIMESTAMPTZ NOT NULL, PRIMARY KEY(match_id,user_id)
);
CREATE INDEX canonical_result_fact_owner ON engagement.canonical_result_fact(user_id,game_id,mode_id,occurred_at,match_id);
CREATE FUNCTION tournament.read_final_result_source(match_uuid UUID) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE m tournament.match%ROWTYPE; r tournament.match_result%ROWTYPE; br tournament.br_revision%ROWTYPE; f tournament.br_final%ROWTYPE; t tournament.registration_terms%ROWTYPE;
 instance_status TEXT; original_format TEXT; source_entries JSONB; source_uuid UUID; kind_text TEXT; finished TIMESTAMPTZ; n INTEGER; entries_n INTEGER; h JSONB;
BEGIN
 SELECT * INTO m FROM tournament.match WHERE id=match_uuid;
 SELECT i.status,x.format INTO instance_status,original_format FROM tournament.tournament_instance i JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id JOIN tournament.tournament_template x ON x.id=s.template_id WHERE i.id=m.tournament_instance_id;
 SELECT x.* INTO t FROM tournament.queue q JOIN tournament.registration_terms x ON x.queue_id=q.id WHERE q.instance_id=m.tournament_instance_id;
 IF m.id IS NULL OR m.state<>'FINAL' OR t.id IS NULL OR t.policy_candidate_id IS NULL OR instance_status NOT IN('ROSTER_LOCKED','IN_PROGRESS','COMPLETED')
 OR NOT EXISTS(SELECT 1 FROM tournament.registration_policy_approval WHERE candidate_id=t.policy_candidate_id)
 OR m.dispute_closes_at IS NULL OR m.dispute_closes_at>clock_timestamp()
 OR EXISTS(SELECT 1 FROM tournament.match_dispute WHERE match_id=m.id AND status IN('OPEN','UNDER_REVIEW'))
 THEN RAISE EXCEPTION 'Verified FINAL source required' USING ERRCODE='P0033';END IF;
 SELECT count(*) INTO n FROM tournament.match_participant WHERE match_id=m.id;
 IF original_format='BATTLE_ROYALE' THEN
  SELECT * INTO f FROM tournament.br_final WHERE match_id=m.id;SELECT * INTO br FROM tournament.br_revision WHERE id=f.revision_id;
  IF f.match_id IS NULL OR br.match_id<>m.id OR br.terms_id<>t.id OR br.policy IS DISTINCT FROM t.document->'battle_royale' OR m.next_match_id IS NOT NULL
  OR br.computed IS DISTINCT FROM tournament.compute_br_scores(br.policy,br.placements)
  OR n<>jsonb_array_length(br.computed) OR n<>(t.document->'pricing'->>'required_entries')::int
  THEN RAISE EXCEPTION 'Verified BR finality required' USING ERRCODE='P0033';END IF;
  source_uuid:=br.id;kind_text:='BR';finished:=f.finalized_at;
  SELECT jsonb_agg(jsonb_build_object('entry_id',p.entry_id,'position',(v->>'rank')::int,'outcome',NULL,'users',(SELECT jsonb_agg(x.user_id ORDER BY x.user_id) FROM tournament.tournament_roster_member x WHERE x.competition_entry_id=p.entry_id AND x.registration_snapshot_id IS NOT NULL)) ORDER BY p.entry_id) INTO source_entries
  FROM tournament.match_participant p JOIN jsonb_array_elements(br.computed) v ON (v->>'entry_id')::uuid=p.entry_id WHERE p.match_id=m.id;
 ELSE
  SELECT * INTO r FROM tournament.match_result WHERE match_id=m.id;h:=t.document->'head_to_head';
  IF original_format<>'SINGLE_ELIMINATION' OR n<>2 OR r.id IS NULL OR r.status<>'FINAL' OR r.decided_by<>'MUTUAL_SUBMISSION' OR r.finalized_at IS NULL OR r.finalized_at>clock_timestamp()
  OR m.started_at IS NULL OR m.started_at>r.provisional_at OR r.score_a=r.score_b OR h IS NULL OR h->>'evidence_source' IS DISTINCT FROM 'DUAL_CAPTAIN_SUBMISSIONS'
  OR m.dispute_closes_at IS DISTINCT FROM r.provisional_at+make_interval(secs=>(h->>'dispute_seconds')::int)
  OR (SELECT count(*) FROM tournament.match_submission s JOIN tournament.match_participant p ON p.match_id=s.match_id AND p.entry_id=s.entry_id JOIN tournament.competition_entry e ON e.id=p.entry_id
    WHERE s.match_id=m.id AND s.submitter_user_id=e.captain_user_id AND s.submitter_role='CAPTAIN' AND s.source_terms_id=t.id AND s.session_id IS NOT NULL AND s.claimed_winner_entry_id=r.winner_entry_id AND s.score_a=r.score_a AND s.score_b=r.score_b AND s.submitted_at>=m.started_at AND s.submitted_at<=r.provisional_at)<>2
  OR NOT EXISTS(SELECT 1 FROM tournament.match_participant WHERE match_id=m.id AND slot=CASE WHEN r.score_a>r.score_b THEN 'A' ELSE 'B' END AND entry_id=r.winner_entry_id)
  OR NOT EXISTS(SELECT 1 FROM tournament.match_participant WHERE match_id=m.id AND slot=CASE WHEN r.score_a>r.score_b THEN 'B' ELSE 'A' END AND entry_id=r.loser_entry_id)
  THEN RAISE EXCEPTION 'Played result requires original captain/policy evidence' USING ERRCODE='P0033';END IF;
  source_uuid:=r.id;kind_text:='PLAYED';finished:=r.finalized_at;
  SELECT jsonb_agg(jsonb_build_object('entry_id',p.entry_id,'position',NULL,'outcome',CASE WHEN p.entry_id=r.winner_entry_id THEN 'WIN' ELSE 'LOSS' END,'users',(SELECT jsonb_agg(x.user_id ORDER BY x.user_id) FROM tournament.tournament_roster_member x WHERE x.competition_entry_id=p.entry_id AND x.registration_snapshot_id IS NOT NULL)) ORDER BY p.entry_id) INTO source_entries FROM tournament.match_participant p WHERE p.match_id=m.id;
 END IF;
 SELECT count(*) INTO entries_n FROM tournament.match_participant p JOIN tournament.competition_entry e ON e.id=p.entry_id WHERE p.match_id=m.id AND e.tournament_instance_id=m.tournament_instance_id;
 IF source_entries IS NULL OR jsonb_array_length(source_entries)<>n OR entries_n<>n
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(source_entries) x WHERE x->'users'='null'::jsonb OR x->'users' IS NULL OR jsonb_array_length(x->'users')<>(t.document->'pricing'->>'roster_size')::int)
 OR (SELECT count(DISTINCT u) FROM jsonb_array_elements(source_entries) x CROSS JOIN LATERAL jsonb_array_elements_text(x->'users') u)<>n*(t.document->'pricing'->>'roster_size')::int
 THEN RAISE EXCEPTION 'Original result roster required' USING ERRCODE='P0033';END IF;
 RETURN jsonb_build_object('match_id',m.id,'instance_id',m.tournament_instance_id,'source_id',source_uuid,'terms_id',t.id,'terms_hash',t.terms_hash,'kind',kind_text,
  'game_id',t.document->'game'->>'game_id','mode_id',t.document->'game'->>'game_mode_id','occurred_at',to_char(finished AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
  'next_match_id',m.next_match_id,'next_match_slot',m.next_match_slot,'winner_entry_id',CASE WHEN kind_text='PLAYED' THEN r.winner_entry_id ELSE NULL END,'entries',source_entries);
END $$;
CREATE FUNCTION tournament.guard_final_result_effect() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE expected JSONB;
BEGIN
 expected:=tournament.read_final_result_source(NEW.match_id);
 IF NEW.source IS DISTINCT FROM expected OR NEW.source_id IS DISTINCT FROM (expected->>'source_id')::uuid THEN RAISE EXCEPTION 'Result source mismatch' USING ERRCODE='P0033';END IF;
 NEW.source_hash:=encode(public.digest(expected::text,'sha256'),'hex');NEW.recorded_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guard_final_result_effect BEFORE INSERT ON tournament.final_result_effect FOR EACH ROW EXECUTE FUNCTION tournament.guard_final_result_effect();
CREATE FUNCTION engagement.guard_canonical_result_fact() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s tournament.final_result_effect%ROWTYPE; e JSONB; is_played INTEGER; first_n INTEGER;
BEGIN
 SELECT * INTO s FROM tournament.final_result_effect WHERE match_id=NEW.match_id;
 SELECT x INTO e FROM jsonb_array_elements(s.source->'entries') x WHERE (x->>'entry_id')::uuid=NEW.entry_id;
 is_played:=CASE WHEN s.source->>'kind'='PLAYED' THEN 1 ELSE 0 END;first_n:=CASE WHEN is_played=0 AND (e->>'position')::int=1 THEN 1 ELSE 0 END;
 IF s.match_id IS NULL OR e IS NULL OR NOT (e->'users' ? NEW.user_id::text) OR NEW.source_hash<>s.source_hash OR NEW.kind<>s.source->>'kind'
 OR NEW.game_id<>(s.source->>'game_id')::uuid OR NEW.mode_id<>(s.source->>'mode_id')::uuid OR NEW.occurred_at<>(s.source->>'occurred_at')::timestamptz
 OR NEW.played<>is_played OR NEW.br_sessions<>1-is_played OR NEW.wins<>(CASE WHEN e->>'outcome'='WIN' THEN 1 ELSE 0 END)
 OR NEW.losses<>(CASE WHEN e->>'outcome'='LOSS' THEN 1 ELSE 0 END) OR NEW.first_places<>first_n OR NEW.placement IS DISTINCT FROM (e->>'position')::int
 THEN RAISE EXCEPTION 'Canonical statistic source mismatch' USING ERRCODE='P0033';END IF;RETURN NEW;
END $$;
CREATE TRIGGER guard_canonical_result_fact BEFORE INSERT ON engagement.canonical_result_fact FOR EACH ROW EXECUTE FUNCTION engagement.guard_canonical_result_fact();
CREATE TRIGGER immutable_final_result_effect BEFORE UPDATE OR DELETE ON tournament.final_result_effect FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_canonical_result_fact BEFORE UPDATE OR DELETE ON engagement.canonical_result_fact FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE FUNCTION tournament.freeze_consumed_result() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE match_uuid UUID; instance_uuid UUID; old_match_uuid UUID; old_instance_uuid UUID;
BEGIN
 IF TG_TABLE_NAME='match' THEN IF TG_OP='DELETE' THEN match_uuid:=OLD.id;ELSE match_uuid:=NEW.id;END IF;
 ELSIF TG_TABLE_NAME IN('match_result','match_submission','match_participant') THEN IF TG_OP='DELETE' THEN match_uuid:=OLD.match_id;ELSE match_uuid:=NEW.match_id;END IF;
 ELSIF TG_TABLE_NAME='competition_entry' THEN IF TG_OP='DELETE' THEN instance_uuid:=OLD.tournament_instance_id;ELSE instance_uuid:=NEW.tournament_instance_id;END IF;
 ELSE IF TG_OP='DELETE' THEN SELECT tournament_instance_id INTO instance_uuid FROM tournament.competition_entry WHERE id=OLD.competition_entry_id;ELSE SELECT tournament_instance_id INTO instance_uuid FROM tournament.competition_entry WHERE id=NEW.competition_entry_id;END IF;
 END IF;
 IF TG_OP='UPDATE' THEN
  IF TG_TABLE_NAME='match' THEN old_match_uuid:=OLD.id;
  ELSIF TG_TABLE_NAME IN('match_result','match_submission','match_participant') THEN old_match_uuid:=OLD.match_id;
  ELSIF TG_TABLE_NAME='competition_entry' THEN old_instance_uuid:=OLD.tournament_instance_id;
  ELSE SELECT tournament_instance_id INTO old_instance_uuid FROM tournament.competition_entry WHERE id=OLD.competition_entry_id;
  END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM tournament.final_result_effect f WHERE f.match_id IN(match_uuid,old_match_uuid) OR (f.source->>'instance_id')::uuid IN(instance_uuid,old_instance_uuid))
 OR EXISTS(SELECT 1 FROM tournament.br_final f WHERE f.match_id IN(match_uuid,old_match_uuid) OR EXISTS(SELECT 1 FROM tournament.match m WHERE m.id=f.match_id AND m.tournament_instance_id IN(instance_uuid,old_instance_uuid)))
 THEN RAISE EXCEPTION 'Consumed FINAL result/roster is immutable';END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;ELSE RETURN NEW;END IF;
END $$;
CREATE TRIGGER freeze_consumed_match BEFORE UPDATE OR DELETE ON tournament.match FOR EACH ROW EXECUTE FUNCTION tournament.freeze_consumed_result();
CREATE TRIGGER freeze_consumed_result BEFORE UPDATE OR DELETE ON tournament.match_result FOR EACH ROW EXECUTE FUNCTION tournament.freeze_consumed_result();
CREATE TRIGGER freeze_consumed_submission BEFORE UPDATE OR DELETE ON tournament.match_submission FOR EACH ROW EXECUTE FUNCTION tournament.freeze_consumed_result();
CREATE TRIGGER freeze_consumed_participant BEFORE INSERT OR UPDATE OR DELETE ON tournament.match_participant FOR EACH ROW EXECUTE FUNCTION tournament.freeze_consumed_result();
CREATE TRIGGER freeze_consumed_entry BEFORE UPDATE OR DELETE ON tournament.competition_entry FOR EACH ROW EXECUTE FUNCTION tournament.freeze_consumed_result();
CREATE TRIGGER freeze_consumed_roster BEFORE INSERT OR UPDATE OR DELETE ON tournament.tournament_roster_member FOR EACH ROW EXECUTE FUNCTION tournament.freeze_consumed_result();
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
 GRANT SELECT,INSERT ON tournament.final_result_effect,engagement.canonical_result_fact TO tournament_runtime;
END IF;END $$;
