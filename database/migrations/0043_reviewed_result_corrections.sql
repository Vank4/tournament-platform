-- CCR-038: historical rows remain immutable; effective sources are append-only.
CREATE TABLE tournament.result_correction_proposal (
 id UUID PRIMARY KEY,match_id UUID NOT NULL REFERENCES tournament.final_result_effect(match_id),expected_source_hash TEXT NOT NULL CHECK(expected_source_hash~'^[a-f0-9]{64}$'),
 score_a INTEGER NOT NULL CHECK(score_a BETWEEN 0 AND 10000),score_b INTEGER NOT NULL CHECK(score_b BETWEEN 0 AND 10000),
 statement TEXT NOT NULL CHECK(length(statement) BETWEEN 1 AND 4096),evidence_hash TEXT NOT NULL CHECK(evidence_hash~'^[a-f0-9]{64}$'),maker_id UUID NOT NULL REFERENCES identity.user_account(id),session_id UUID NOT NULL REFERENCES identity.session(id),created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),CHECK(score_a<>score_b)
);
CREATE TABLE tournament.result_correction (
 id UUID PRIMARY KEY REFERENCES tournament.result_correction_proposal(id),match_id UUID NOT NULL REFERENCES tournament.final_result_effect(match_id),revision BIGINT NOT NULL CHECK(revision>0),
 checker_id UUID NOT NULL REFERENCES identity.user_account(id),session_id UUID NOT NULL REFERENCES identity.session(id),source JSONB NOT NULL,source_hash TEXT NOT NULL CHECK(source_hash~'^[a-f0-9]{64}$'),prior_source_hash TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),UNIQUE(match_id,revision)
);
CREATE TABLE engagement.result_correction_fact (
 correction_id UUID NOT NULL REFERENCES tournament.result_correction(id),match_id UUID NOT NULL,user_id UUID NOT NULL,revision BIGINT NOT NULL,source_hash TEXT NOT NULL,prior_source_hash TEXT NOT NULL,
 wins INTEGER NOT NULL CHECK(wins IN(0,1)),losses INTEGER NOT NULL CHECK(losses IN(0,1)),win_delta INTEGER NOT NULL CHECK(win_delta BETWEEN -1 AND 1),loss_delta INTEGER NOT NULL CHECK(loss_delta BETWEEN -1 AND 1),
 PRIMARY KEY(correction_id,user_id),FOREIGN KEY(match_id,user_id) REFERENCES engagement.canonical_result_fact(match_id,user_id),UNIQUE(match_id,user_id,revision)
);
CREATE FUNCTION tournament.correction_staff(actor UUID,sid UUID,match_uuid UUID,at_time TIMESTAMPTZ) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM identity.local_staff g JOIN identity.user_account u ON u.id=g.user_id JOIN identity.session s ON s.user_id=u.id JOIN identity.local_staff_session m ON m.session_id=s.id WHERE g.user_id=actor AND g.revoked_at IS NULL AND g.capabilities @> ARRAY['MODERATION','TOURNAMENT_OPERATIONS'] AND u.status='ACTIVE' AND u.email_verified_at IS NOT NULL AND s.id=sid AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND m.verified_until>at_time)
 AND NOT EXISTS(SELECT 1 FROM tournament.match m JOIN tournament.competition_entry e ON e.tournament_instance_id=m.tournament_instance_id JOIN tournament.tournament_roster_member r ON r.competition_entry_id=e.id WHERE m.id=match_uuid AND r.user_id=actor)
 AND NOT EXISTS(SELECT 1 FROM tournament.match m JOIN operation.operator_assignment a ON a.tournament_instance_id=m.tournament_instance_id WHERE m.id=match_uuid AND a.operator_user_id=actor)
 AND NOT EXISTS(SELECT 1 FROM audit.audit_log WHERE resource_id=match_uuid AND action='HEAD_RESULT_FINAL' AND actor_id=actor)
$$;
ALTER FUNCTION tournament.read_final_result_source(UUID) RENAME TO read_original_final_result_source;
CREATE FUNCTION tournament.read_final_result_source(match_uuid UUID) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE original JSONB; corrected JSONB;
BEGIN
 original:=tournament.read_original_final_result_source(match_uuid);
 SELECT source INTO corrected FROM tournament.result_correction WHERE match_id=match_uuid ORDER BY revision DESC LIMIT 1;
 RETURN COALESCE(corrected,original);
END $$;
CREATE FUNCTION tournament.guard_result_correction_proposal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s JSONB; actual_hash TEXT;
BEGIN
 PERFORM id FROM tournament.tournament_instance WHERE id=(SELECT tournament_instance_id FROM tournament.match WHERE id=NEW.match_id) FOR UPDATE;
 s:=tournament.read_final_result_source(NEW.match_id);actual_hash:=encode(public.digest(s::text,'sha256'),'hex');
 IF s->>'kind' IS DISTINCT FROM 'PLAYED' OR actual_hash IS DISTINCT FROM NEW.expected_source_hash OR NOT tournament.correction_staff(NEW.maker_id,NEW.session_id,NEW.match_id,clock_timestamp()) OR NEW.evidence_hash<>encode(public.digest(NEW.statement,'sha256'),'hex') THEN RAISE EXCEPTION 'Independent current result evidence required' USING ERRCODE='P0038';END IF;
 NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guard_result_correction_proposal BEFORE INSERT ON tournament.result_correction_proposal FOR EACH ROW EXECUTE FUNCTION tournament.guard_result_correction_proposal();
CREATE FUNCTION tournament.guard_result_correction() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p tournament.result_correction_proposal%ROWTYPE;s JSONB; winner UUID; next_uuid UUID; child tournament.match%ROWTYPE; count_n INTEGER; parent_slot TEXT; replacement JSONB;
BEGIN
 SELECT * INTO p FROM tournament.result_correction_proposal WHERE id=NEW.id;
 PERFORM id FROM tournament.tournament_instance WHERE id=(SELECT tournament_instance_id FROM tournament.match WHERE id=p.match_id) FOR UPDATE;
 s:=tournament.read_final_result_source(p.match_id);
 IF p.id IS NULL OR NEW.match_id IS DISTINCT FROM p.match_id OR NEW.prior_source_hash IS DISTINCT FROM p.expected_source_hash OR encode(public.digest(s::text,'sha256'),'hex') IS DISTINCT FROM p.expected_source_hash OR NEW.checker_id=p.maker_id
 OR NOT tournament.correction_staff(p.maker_id,p.session_id,p.match_id,p.created_at) OR NOT tournament.correction_staff(NEW.checker_id,NEW.session_id,p.match_id,clock_timestamp())
 OR EXISTS(SELECT 1 FROM tournament.registration_terms t WHERE t.id=(s->>'terms_id')::uuid AND (t.document->'pricing'->>'expected_gross_v')::numeric<>0)
 THEN RAISE EXCEPTION 'Reviewed correction requires independent source and free financial scope' USING ERRCODE='P0038';END IF;
 SELECT entry_id INTO winner FROM tournament.match_participant WHERE match_id=p.match_id AND slot=CASE WHEN p.score_a>p.score_b THEN 'A' ELSE 'B' END;
 IF winner IS NULL THEN RAISE EXCEPTION 'Original result participants required' USING ERRCODE='P0038';END IF;
 next_uuid:=(s->>'next_match_id')::uuid;parent_slot:=s->>'next_match_slot';
 IF winner IS DISTINCT FROM (s->>'winner_entry_id')::uuid AND next_uuid IS NOT NULL THEN
  SELECT * INTO child FROM tournament.match WHERE id=next_uuid FOR UPDATE;
  IF child.id IS NULL OR child.tournament_instance_id IS DISTINCT FROM (s->>'instance_id')::uuid OR child.round<>(SELECT round+1 FROM tournament.match WHERE id=p.match_id) OR parent_slot IS NULL OR child.started_at IS NOT NULL OR child.custom_room_id IS NOT NULL OR child.custom_room_password IS NOT NULL OR child.host_user_id IS NOT NULL OR child.state NOT IN('PENDING','SCHEDULED') OR EXISTS(SELECT 1 FROM tournament.match_result WHERE match_id=child.id) OR EXISTS(SELECT 1 FROM tournament.match_submission WHERE match_id=child.id) OR EXISTS(SELECT 1 FROM tournament.match_check_in WHERE match_id=child.id)
  OR NOT EXISTS(SELECT 1 FROM tournament.match_participant WHERE match_id=child.id AND slot=parent_slot AND source_type='MATCH_RESULT_WINNER' AND source_match_id=p.match_id AND entry_id=(s->>'winner_entry_id')::uuid)
  OR EXISTS(SELECT 1 FROM tournament.match_participant WHERE match_id=child.id AND slot<>parent_slot AND entry_id=winner)
  THEN RAISE EXCEPTION 'Started dependent requires exceptional review' USING ERRCODE='P0038';END IF;
  UPDATE tournament.match_participant SET entry_id=winner WHERE match_id=child.id AND slot=parent_slot;
 END IF;
 SELECT COALESCE(max(revision),0)+1 INTO NEW.revision FROM tournament.result_correction WHERE match_id=p.match_id;
 SELECT jsonb_agg(e||jsonb_build_object('outcome',CASE WHEN (e->>'entry_id')::uuid=winner THEN 'WIN' ELSE 'LOSS' END) ORDER BY e->>'entry_id') INTO replacement FROM jsonb_array_elements(s->'entries') e;
 NEW.source:=s||jsonb_build_object('source_id',NEW.id,'correction_id',NEW.id,'correction_revision',NEW.revision::text,'winner_entry_id',winner,'score_a',p.score_a,'score_b',p.score_b,'entries',replacement);
 NEW.source_hash:=encode(public.digest(NEW.source::text,'sha256'),'hex');NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guard_result_correction BEFORE INSERT ON tournament.result_correction FOR EACH ROW EXECUTE FUNCTION tournament.guard_result_correction();
CREATE FUNCTION engagement.guard_result_correction_fact() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c tournament.result_correction%ROWTYPE;e JSONB;prior_wins INTEGER;prior_losses INTEGER;
BEGIN
 SELECT * INTO c FROM tournament.result_correction WHERE id=NEW.correction_id;
 SELECT x INTO e FROM jsonb_array_elements(c.source->'entries') x WHERE x->'users' ? NEW.user_id::text;
 SELECT f.wins,f.losses INTO prior_wins,prior_losses FROM engagement.result_correction_fact f WHERE f.match_id=NEW.match_id AND f.user_id=NEW.user_id AND f.revision<NEW.revision ORDER BY f.revision DESC LIMIT 1;
 IF prior_wins IS NULL THEN SELECT wins,losses INTO prior_wins,prior_losses FROM engagement.canonical_result_fact WHERE match_id=NEW.match_id AND user_id=NEW.user_id;END IF;
 IF c.id IS NULL OR e IS NULL OR NEW.match_id<>c.match_id OR NEW.revision<>c.revision OR NEW.source_hash<>c.source_hash OR NEW.prior_source_hash<>c.prior_source_hash OR NEW.wins<>(CASE WHEN e->>'outcome'='WIN' THEN 1 ELSE 0 END) OR NEW.losses<>1-NEW.wins OR NEW.win_delta<>NEW.wins-prior_wins OR NEW.loss_delta<>NEW.losses-prior_losses THEN RAISE EXCEPTION 'Exact reversal/replacement facts required' USING ERRCODE='P0038';END IF;RETURN NEW;
END $$;
CREATE TRIGGER guard_result_correction_fact BEFORE INSERT ON engagement.result_correction_fact FOR EACH ROW EXECUTE FUNCTION engagement.guard_result_correction_fact();
CREATE FUNCTION tournament.check_complete_result_correction() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF (SELECT count(*) FROM engagement.canonical_result_fact WHERE match_id=NEW.match_id)<2 OR (SELECT count(*) FROM engagement.result_correction_fact WHERE correction_id=NEW.id)<>(SELECT count(*) FROM engagement.canonical_result_fact WHERE match_id=NEW.match_id) THEN RAISE EXCEPTION 'Atomic source and complete compensating statistics required' USING ERRCODE='P0038';END IF;RETURN NULL;END $$;
CREATE CONSTRAINT TRIGGER complete_result_correction AFTER INSERT ON tournament.result_correction DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION tournament.check_complete_result_correction();
CREATE VIEW tournament.effective_match_result AS
 SELECT r.id,r.match_id,r.status,COALESCE((c.source->>'winner_entry_id')::uuid,r.winner_entry_id) AS winner_entry_id,
 CASE WHEN c.id IS NULL THEN r.loser_entry_id ELSE (SELECT (e->>'entry_id')::uuid FROM jsonb_array_elements(c.source->'entries') e WHERE e->>'outcome'='LOSS') END AS loser_entry_id,
 COALESCE((c.source->>'score_a')::int,r.score_a) AS score_a,COALESCE((c.source->>'score_b')::int,r.score_b) AS score_b,r.decided_by,r.provisional_at,r.finalized_at,COALESCE(c.revision,0) AS correction_revision
 FROM tournament.match_result r LEFT JOIN LATERAL(SELECT * FROM tournament.result_correction c WHERE c.match_id=r.match_id ORDER BY revision DESC LIMIT 1) c ON true;
CREATE VIEW engagement.effective_canonical_result_fact AS
 SELECT f.match_id,f.user_id,f.entry_id,f.game_id,f.mode_id,COALESCE(c.source_hash,f.source_hash) AS source_hash,f.kind,f.played,COALESCE(c.wins,f.wins) AS wins,COALESCE(c.losses,f.losses) AS losses,f.br_sessions,f.first_places,f.placement,f.occurred_at
 FROM engagement.canonical_result_fact f LEFT JOIN LATERAL(SELECT * FROM engagement.result_correction_fact c WHERE c.match_id=f.match_id AND c.user_id=f.user_id ORDER BY revision DESC LIMIT 1) c ON true;
DO $$ DECLARE name TEXT;BEGIN
 FOREACH name IN ARRAY ARRAY['tournament.result_correction_proposal','tournament.result_correction','engagement.result_correction_fact'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_result_correction BEFORE UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation()',name);
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN GRANT SELECT,INSERT ON tournament.result_correction_proposal,tournament.result_correction,engagement.result_correction_fact TO tournament_runtime;GRANT SELECT ON engagement.effective_canonical_result_fact,tournament.effective_match_result TO tournament_runtime;END IF;
END $$;
