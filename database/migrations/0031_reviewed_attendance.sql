-- CCR-022: immutable tournament attendance/contact facts, no no-show or financial effects.
CREATE TABLE tournament.attendance_window (
 instance_id UUID PRIMARY KEY REFERENCES tournament.tournament_instance(id),
 terms_id UUID NOT NULL REFERENCES tournament.registration_terms(id), policy JSONB NOT NULL,
 opens_at TIMESTAMPTZ NOT NULL, closes_at TIMESTAMPTZ NOT NULL, grace_ends_at TIMESTAMPTZ NOT NULL,
 CHECK(opens_at<closes_at AND closes_at<grace_ends_at)
);
CREATE TABLE tournament.attendance_fact (
 id UUID PRIMARY KEY, instance_id UUID NOT NULL REFERENCES tournament.attendance_window(instance_id),
 roster_member_id UUID NOT NULL UNIQUE, user_id UUID NOT NULL,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(roster_member_id,user_id) REFERENCES tournament.tournament_roster_member(id,user_id)
);
CREATE TABLE tournament.attendance_contact (
 id UUID PRIMARY KEY, instance_id UUID NOT NULL REFERENCES tournament.attendance_window(instance_id),
 roster_member_id UUID NOT NULL REFERENCES tournament.tournament_roster_member(id),
 operator_user_id UUID NOT NULL REFERENCES identity.user_account(id),
 sequence INTEGER NOT NULL CHECK(sequence BETWEEN 1 AND 3),
 channel TEXT NOT NULL CHECK(channel IN ('IN_APP','PHONE','OTHER')),
 outcome TEXT NOT NULL CHECK(outcome IN ('NO_RESPONSE','REACHED','DELIVERY_FAILED')),
 evidence_note TEXT NOT NULL CHECK(length(evidence_note) BETWEEN 1 AND 1024),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), UNIQUE(roster_member_id,sequence)
);
CREATE FUNCTION tournament.guard_attendance_window() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 PERFORM id FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM tournament.registration_terms t JOIN tournament.queue q ON q.id=t.queue_id JOIN tournament.tournament_instance i ON i.id=q.instance_id
  WHERE t.id=NEW.terms_id AND q.instance_id=NEW.instance_id AND t.policy_candidate_id IS NOT NULL AND t.document->'attendance'=NEW.policy AND i.status='APPROVED'
  AND (NEW.policy->>'opens_at')::timestamptz=NEW.opens_at AND (NEW.policy->>'closes_at')::timestamptz=NEW.closes_at
  AND NEW.grace_ends_at=NEW.closes_at+(NEW.policy->>'grace_seconds')::int*interval '1 second'
  AND NEW.opens_at>=(t.document->'scheduling'->>'final_lock_at')::timestamptz
  AND NEW.closes_at<=(t.document->'scheduling'->>'starts_at')::timestamptz
  AND NEW.grace_ends_at<=(t.document->'scheduling'->>'player_busy_until')::timestamptz
  AND (NEW.policy->>'required_contact_attempts')::int=3
  AND (NEW.policy->>'contact_interval_seconds')::int BETWEEN 1 AND 600
  AND (NEW.policy->>'grace_seconds')::int BETWEEN 1 AND 3600
  AND (NEW.policy->>'grace_seconds')::int>=2*(NEW.policy->>'contact_interval_seconds')::int)
 THEN RAISE EXCEPTION 'Reviewed attendance source required'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER guarded_attendance_window BEFORE INSERT ON tournament.attendance_window FOR EACH ROW EXECUTE FUNCTION tournament.guard_attendance_window();
CREATE FUNCTION tournament.guard_attendance_fact() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE w tournament.attendance_window%ROWTYPE; owner_instance UUID; status_text TEXT;
BEGIN
 PERFORM id FROM identity.user_account WHERE id=NEW.user_id FOR UPDATE;
 SELECT e.tournament_instance_id INTO owner_instance FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE r.id=NEW.roster_member_id AND r.user_id=NEW.user_id AND r.registration_snapshot_id IS NOT NULL;
 SELECT status INTO status_text FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 SELECT * INTO w FROM tournament.attendance_window WHERE instance_id=NEW.instance_id;
 NEW.occurred_at:=clock_timestamp();
 IF owner_instance IS DISTINCT FROM NEW.instance_id OR status_text<>'ROSTER_LOCKED' OR w.instance_id IS NULL OR NEW.occurred_at<w.opens_at OR NEW.occurred_at>=w.grace_ends_at
 THEN RAISE EXCEPTION 'Attendance membership or window invalid' USING ERRCODE='P0022'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER guarded_attendance_fact BEFORE INSERT ON tournament.attendance_fact FOR EACH ROW EXECUTE FUNCTION tournament.guard_attendance_fact();
CREATE FUNCTION tournament.guard_attendance_contact() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE w tournament.attendance_window%ROWTYPE; subject UUID; status_text TEXT; last_sequence INTEGER; last_at TIMESTAMPTZ;
BEGIN
 SELECT r.user_id INTO subject FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE r.id=NEW.roster_member_id AND e.tournament_instance_id=NEW.instance_id AND r.registration_snapshot_id IS NOT NULL;
 IF subject IS NULL THEN RAISE EXCEPTION 'Contact roster mismatch' USING ERRCODE='P0023'; END IF;
 PERFORM id FROM identity.user_account WHERE id=subject FOR UPDATE;
 SELECT status INTO status_text FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 SELECT * INTO w FROM tournament.attendance_window WHERE instance_id=NEW.instance_id;
 SELECT COALESCE(max(sequence),0),max(occurred_at) INTO last_sequence,last_at FROM tournament.attendance_contact WHERE roster_member_id=NEW.roster_member_id;
 NEW.occurred_at:=clock_timestamp();
 IF status_text<>'ROSTER_LOCKED' OR w.instance_id IS NULL OR NEW.occurred_at<w.closes_at OR NEW.occurred_at>=w.grace_ends_at
 OR EXISTS(SELECT 1 FROM tournament.attendance_fact WHERE roster_member_id=NEW.roster_member_id)
 OR NEW.sequence<>last_sequence+1 OR NEW.sequence>(w.policy->>'required_contact_attempts')::int
 OR (last_at IS NOT NULL AND NEW.occurred_at<last_at+(w.policy->>'contact_interval_seconds')::int*interval '1 second')
 THEN RAISE EXCEPTION 'Contact timing or sequence invalid' USING ERRCODE='P0023'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER guarded_attendance_contact BEFORE INSERT ON tournament.attendance_contact FOR EACH ROW EXECUTE FUNCTION tournament.guard_attendance_contact();
CREATE TRIGGER immutable_attendance_window BEFORE UPDATE OR DELETE ON tournament.attendance_window FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_attendance_fact BEFORE UPDATE OR DELETE ON tournament.attendance_fact FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_attendance_contact BEFORE UPDATE OR DELETE ON tournament.attendance_contact FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
 GRANT SELECT,INSERT ON tournament.attendance_window,tournament.attendance_fact,tournament.attendance_contact TO tournament_runtime;
END IF; END $$;
