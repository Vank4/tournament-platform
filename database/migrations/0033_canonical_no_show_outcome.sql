-- CCR-024. No PUSH success, debt issuance, score fabrication or lifecycle/Wallet completion.
CREATE TABLE tournament.no_show_outcome (
 id UUID PRIMARY KEY, instance_id UUID NOT NULL UNIQUE REFERENCES tournament.tournament_instance(id),
 terms_id UUID NOT NULL REFERENCES tournament.registration_terms(id),
 winner_entry_id UUID NOT NULL REFERENCES tournament.competition_entry(id),
 loser_entry_id UUID NOT NULL REFERENCES tournament.competition_entry(id),
 source JSONB NOT NULL, source_hash TEXT NOT NULL CHECK(source_hash~'^[a-f0-9]{64}$'), receipt JSONB NOT NULL,
 operator_id UUID NOT NULL REFERENCES identity.user_account(id), occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 CHECK(winner_entry_id<>loser_entry_id)
);
CREATE FUNCTION tournament.guard_no_show_outcome() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d JSONB; w tournament.attendance_window%ROWTYPE; status_text TEXT; roster_size INTEGER; missing INTEGER; member RECORD; delivered TIMESTAMPTZ; contacts INTEGER; late_contacts INTEGER;
BEGIN
 SELECT status INTO status_text FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 SELECT t.document INTO d FROM tournament.registration_terms t JOIN tournament.queue q ON q.id=t.queue_id WHERE t.id=NEW.terms_id AND q.instance_id=NEW.instance_id AND t.policy_candidate_id IS NOT NULL;
 SELECT * INTO w FROM tournament.attendance_window WHERE instance_id=NEW.instance_id;
 NEW.occurred_at:=clock_timestamp();roster_size:=(d->'pricing'->>'roster_size')::int;
 IF d IS NULL OR status_text IS DISTINCT FROM 'ROSTER_LOCKED' OR w.terms_id IS DISTINCT FROM NEW.terms_id OR NEW.occurred_at<w.grace_ends_at
 OR d->'no_show_outcome'->>'scope' IS DISTINCT FROM 'TWO_ENTRY_FINAL' OR d->'no_show_outcome'->>'required_players' IS DISTINCT FROM 'FULL_ROSTER'
 OR d->'no_show_review'->'critical_channels' IS DISTINCT FROM '["IN_APP","PUSH"]'::jsonb
 OR (d->'pricing'->>'required_entries')::int<>2 OR roster_size IS NULL OR roster_size NOT BETWEEN 1 AND 10
 OR NOT EXISTS(SELECT 1 FROM tournament.registration_lifecycle_transition WHERE instance_id=NEW.instance_id AND action='FINAL_LOCK' AND terms_snapshot_id=NEW.terms_id AND receipt->>'format'='SINGLE_ELIMINATION')
 OR EXISTS(SELECT 1 FROM tournament.registration_lifecycle_transition WHERE instance_id=NEW.instance_id AND action IN ('FINALIZE','COMPLETE','CANCEL'))
 OR EXISTS(SELECT 1 FROM tournament.match WHERE tournament_instance_id=NEW.instance_id)
 OR (SELECT count(*) FROM tournament.competition_entry WHERE tournament_instance_id=NEW.instance_id)<>2
 OR (SELECT count(*) FROM tournament.competition_entry WHERE tournament_instance_id=NEW.instance_id AND id IN (NEW.winner_entry_id,NEW.loser_entry_id) AND status='QUALIFIED')<>2
 OR NOT EXISTS(SELECT 1 FROM operation.operator_assignment a JOIN operation.operator_profile p ON p.user_id=a.operator_user_id WHERE a.tournament_instance_id=NEW.instance_id AND a.operator_user_id=NEW.operator_id AND a.state='ACTIVE' AND p.status='ACTIVE')
 THEN RAISE EXCEPTION 'Original two-entry outcome source required' USING ERRCODE='P0025'; END IF;
 IF (SELECT count(*) FROM tournament.tournament_roster_member WHERE competition_entry_id=NEW.winner_entry_id)<>roster_size
 OR (SELECT count(*) FROM tournament.tournament_roster_member WHERE competition_entry_id=NEW.loser_entry_id)<>roster_size
 OR (SELECT count(DISTINCT user_id) FROM tournament.tournament_roster_member WHERE competition_entry_id IN (NEW.winner_entry_id,NEW.loser_entry_id))<>2*roster_size
 OR (SELECT count(DISTINCT registration_snapshot_id) FROM tournament.tournament_roster_member WHERE competition_entry_id IN (NEW.winner_entry_id,NEW.loser_entry_id))<>2*roster_size
 OR EXISTS(SELECT 1 FROM tournament.tournament_roster_member r LEFT JOIN tournament.registration_identity_snapshot s ON s.id=r.registration_snapshot_id WHERE r.competition_entry_id IN (NEW.winner_entry_id,NEW.loser_entry_id) AND (s.user_id IS DISTINCT FROM r.user_id OR s.terms_snapshot_id IS DISTINCT FROM NEW.terms_id OR s.uid IS DISTINCT FROM r.game_account_uid OR r.prize_eligible IS NOT TRUE))
 OR EXISTS(SELECT 1 FROM tournament.tournament_roster_member r WHERE r.competition_entry_id=NEW.winner_entry_id AND NOT EXISTS(SELECT 1 FROM tournament.attendance_fact f WHERE f.roster_member_id=r.id AND f.instance_id=NEW.instance_id AND f.occurred_at>=w.opens_at AND f.occurred_at<w.grace_ends_at))
 THEN RAISE EXCEPTION 'Complete canonical roster and present opponent required' USING ERRCODE='P0025'; END IF;
 missing:=0;
 FOR member IN SELECT r.id FROM tournament.tournament_roster_member r WHERE r.competition_entry_id=NEW.loser_entry_id AND NOT EXISTS(SELECT 1 FROM tournament.attendance_fact WHERE roster_member_id=r.id) LOOP
  missing:=missing+1;
  IF NOT EXISTS(SELECT 1 FROM tournament.absence_confirmation c JOIN tournament.absence_review a ON a.id=c.review_id WHERE c.roster_member_id=member.id AND a.roster_member_id=member.id AND a.instance_id=NEW.instance_id AND a.terms_id=NEW.terms_id AND a.classification='PLAYER_FAULT' AND c.checker_id<>a.proposer_id)
  THEN RAISE EXCEPTION 'Confirmed original Player fault required' USING ERRCODE='P0025'; END IF;
  SELECT max(a.occurred_at) INTO delivered FROM notification.critical_intent n JOIN LATERAL (SELECT status,occurred_at FROM notification.critical_delivery_attempt WHERE intent_id=n.id ORDER BY sequence DESC LIMIT 1) a ON true WHERE n.instance_id=NEW.instance_id AND n.roster_member_id=member.id AND a.status='DELIVERED' AND a.occurred_at>=w.closes_at AND a.occurred_at<w.grace_ends_at;
  IF (SELECT count(DISTINCT n.channel) FROM notification.critical_intent n JOIN LATERAL (SELECT status,occurred_at FROM notification.critical_delivery_attempt WHERE intent_id=n.id ORDER BY sequence DESC LIMIT 1) a ON true WHERE n.instance_id=NEW.instance_id AND n.roster_member_id=member.id AND a.status='DELIVERED' AND a.occurred_at>=w.closes_at AND a.occurred_at<w.grace_ends_at)<>2
  THEN RAISE EXCEPTION 'Successful required critical delivery missing' USING ERRCODE='P0025'; END IF;
  SELECT count(*),count(*) FILTER(WHERE occurred_at<delivered OR occurred_at>=w.grace_ends_at OR (previous IS NOT NULL AND occurred_at<previous+(w.policy->>'contact_interval_seconds')::int*interval '1 second')) INTO contacts,late_contacts
   FROM (SELECT occurred_at,lag(occurred_at) OVER(ORDER BY sequence) AS previous FROM tournament.attendance_contact WHERE instance_id=NEW.instance_id AND roster_member_id=member.id) c;
  IF contacts<>3 OR late_contacts<>0 THEN RAISE EXCEPTION 'Original contact evidence missing' USING ERRCODE='P0025'; END IF;
 END LOOP;
 IF missing=0 OR NEW.source->>'instance_id' IS DISTINCT FROM NEW.instance_id::text OR NEW.source->>'terms_id' IS DISTINCT FROM NEW.terms_id::text
 OR NEW.source->'plan'->>'winner_entry_id' IS DISTINCT FROM NEW.winner_entry_id::text OR NEW.source->'plan'->>'loser_entry_id' IS DISTINCT FROM NEW.loser_entry_id::text
 OR NEW.receipt->>'kind' IS DISTINCT FROM 'FINAL_WALKOVER' OR NEW.receipt->>'source_hash' IS DISTINCT FROM NEW.source_hash
 OR NEW.receipt->'played_match' IS DISTINCT FROM 'false'::jsonb OR NEW.receipt->'add_match_win' IS DISTINCT FROM 'false'::jsonb OR NEW.receipt->'add_win_streak' IS DISTINCT FROM 'false'::jsonb OR NEW.receipt->'financial_effects_authorized' IS DISTINCT FROM 'false'::jsonb
 THEN RAISE EXCEPTION 'No played win or financial capability from walkover' USING ERRCODE='P0025'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guarded_no_show_outcome BEFORE INSERT ON tournament.no_show_outcome FOR EACH ROW EXECUTE FUNCTION tournament.guard_no_show_outcome();
CREATE TRIGGER immutable_no_show_outcome BEFORE UPDATE OR DELETE ON tournament.no_show_outcome FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
 GRANT SELECT,INSERT ON tournament.no_show_outcome TO tournament_runtime;
END IF; END $$;
