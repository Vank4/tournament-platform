CREATE OR REPLACE FUNCTION tournament.guard_result_correction() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p tournament.result_correction_proposal%ROWTYPE;s JSONB; winner UUID; next_uuid UUID; child tournament.match%ROWTYPE; count_n INTEGER; parent_slot TEXT; replacement JSONB;
BEGIN
 SELECT * INTO p FROM tournament.result_correction_proposal WHERE id=NEW.id;
 PERFORM id FROM tournament.tournament_instance WHERE id=(SELECT tournament_instance_id FROM tournament.match WHERE id=p.match_id) FOR UPDATE;
 s:=tournament.read_final_result_source(p.match_id);
 IF p.id IS NULL OR NEW.match_id IS DISTINCT FROM p.match_id OR NEW.prior_source_hash IS DISTINCT FROM p.expected_source_hash OR encode(public.digest(s::text,'sha256'),'hex') IS DISTINCT FROM p.expected_source_hash OR NEW.checker_id=p.maker_id
 OR NOT tournament.correction_staff(p.maker_id,p.session_id,p.match_id,p.created_at) OR NOT tournament.correction_staff(NEW.checker_id,NEW.session_id,p.match_id,clock_timestamp())
 OR (EXISTS(SELECT 1 FROM tournament.registration_terms t WHERE t.id=(s->>'terms_id')::uuid AND (t.document->'pricing'->>'expected_gross_v')::numeric<>0) AND NOT EXISTS(SELECT 1 FROM wallet.paid_correction_execution x WHERE x.proposal_id=NEW.id AND x.executor_id=NEW.checker_id AND x.session_id=NEW.session_id))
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
