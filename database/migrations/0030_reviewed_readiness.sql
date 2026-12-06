-- CCR-021. No attendance, no-show, money, old policy backfill or automatic delivery.
CREATE TABLE tournament.readiness_window (
 instance_id UUID PRIMARY KEY REFERENCES tournament.tournament_instance(id),
 terms_id UUID NOT NULL REFERENCES tournament.registration_terms(id), policy JSONB NOT NULL,
 opens_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), closes_at TIMESTAMPTZ NOT NULL,
 CHECK(closes_at>opens_at)
);
ALTER TABLE tournament.tournament_roster_member ADD UNIQUE(id,user_id);
CREATE TABLE tournament.readiness_response (
 id UUID PRIMARY KEY, instance_id UUID NOT NULL REFERENCES tournament.readiness_window(instance_id),
 roster_member_id UUID NOT NULL, user_id UUID NOT NULL, revision INTEGER NOT NULL CHECK(revision>0),
 state TEXT NOT NULL CHECK(state IN ('READY_CONFIRMED','ISSUE_REPORTED')),
 issue_reason TEXT CHECK(issue_reason IN ('late','device','network','cannot-attend','other')),
 note TEXT CHECK(length(note)<=512), occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(roster_member_id,user_id) REFERENCES tournament.tournament_roster_member(id,user_id),
 UNIQUE(roster_member_id,revision),
 CHECK((state='READY_CONFIRMED' AND issue_reason IS NULL AND note IS NULL) OR (state='ISSUE_REPORTED' AND issue_reason IS NOT NULL))
);
CREATE TABLE tournament.readiness_deadline_fact (
 roster_member_id UUID PRIMARY KEY REFERENCES tournament.tournament_roster_member(id),
 instance_id UUID NOT NULL REFERENCES tournament.readiness_window(instance_id), occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE notification.readiness_intent (
 id UUID PRIMARY KEY, instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id),
 user_id UUID NOT NULL REFERENCES identity.user_account(id),
 kind TEXT NOT NULL CHECK(kind IN ('READINESS_REQUEST','READINESS_REMINDER')),
 offset_minutes INTEGER NOT NULL CHECK(offset_minutes BETWEEN 0 AND 10080), due_at TIMESTAMPTZ NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(instance_id,user_id,kind,offset_minutes),
 CHECK((kind='READINESS_REQUEST' AND offset_minutes=0) OR (kind='READINESS_REMINDER' AND offset_minutes>0))
);
CREATE FUNCTION tournament.guard_readiness_window() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 PERFORM id FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 NEW.opens_at:=date_trunc('milliseconds',clock_timestamp());
 IF NOT EXISTS(SELECT 1 FROM tournament.registration_terms t JOIN tournament.queue q ON q.id=t.queue_id JOIN tournament.tournament_instance i ON i.id=q.instance_id
  WHERE t.id=NEW.terms_id AND q.instance_id=NEW.instance_id AND t.policy_candidate_id IS NOT NULL AND t.document->'readiness'=NEW.policy
  AND (t.document->'scheduling'->>'starts_at')::timestamptz=NEW.closes_at AND i.status='APPROVED')
 THEN RAISE EXCEPTION 'Reviewed readiness source required'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER guarded_readiness_window BEFORE INSERT ON tournament.readiness_window FOR EACH ROW EXECUTE FUNCTION tournament.guard_readiness_window();
CREATE FUNCTION tournament.guard_readiness_fact() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE w tournament.readiness_window%ROWTYPE; owner_instance UUID; status_text TEXT; last_revision INTEGER;
BEGIN
 PERFORM id FROM identity.user_account WHERE id=NEW.user_id FOR UPDATE;
 SELECT e.tournament_instance_id INTO owner_instance FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE r.id=NEW.roster_member_id AND r.user_id=NEW.user_id AND r.registration_snapshot_id IS NOT NULL;
 SELECT status INTO status_text FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 SELECT * INTO w FROM tournament.readiness_window WHERE instance_id=NEW.instance_id;
 SELECT COALESCE(max(revision),0) INTO last_revision FROM tournament.readiness_response WHERE roster_member_id=NEW.roster_member_id;
 NEW.occurred_at:=clock_timestamp();
 IF owner_instance IS DISTINCT FROM NEW.instance_id OR status_text<>'ROSTER_LOCKED' OR w.instance_id IS NULL OR NEW.occurred_at<w.opens_at OR NEW.occurred_at>=w.closes_at OR NEW.revision<>last_revision+1
 THEN RAISE EXCEPTION 'Readiness membership, window or revision invalid' USING ERRCODE='P0021'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER guarded_readiness_response BEFORE INSERT ON tournament.readiness_response FOR EACH ROW EXECUTE FUNCTION tournament.guard_readiness_fact();
CREATE FUNCTION tournament.guard_readiness_deadline() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE subject UUID; BEGIN
 SELECT r.user_id INTO subject FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE r.id=NEW.roster_member_id AND e.tournament_instance_id=NEW.instance_id AND r.registration_snapshot_id IS NOT NULL;
 IF subject IS NULL THEN RAISE EXCEPTION 'Readiness deadline member mismatch'; END IF;
 PERFORM id FROM identity.user_account WHERE id=subject FOR UPDATE; PERFORM id FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 NEW.occurred_at:=clock_timestamp();
 IF NOT EXISTS(SELECT 1 FROM tournament.readiness_window w JOIN tournament.tournament_instance i ON i.id=w.instance_id WHERE w.instance_id=NEW.instance_id AND w.closes_at<=NEW.occurred_at AND i.status='ROSTER_LOCKED') OR EXISTS(SELECT 1 FROM tournament.readiness_response WHERE roster_member_id=NEW.roster_member_id)
 THEN RAISE EXCEPTION 'Readiness deadline is not a missing response'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER guarded_readiness_deadline BEFORE INSERT ON tournament.readiness_deadline_fact FOR EACH ROW EXECUTE FUNCTION tournament.guard_readiness_deadline();
CREATE FUNCTION notification.guard_readiness_intent() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE w tournament.readiness_window%ROWTYPE; BEGIN
 SELECT * INTO w FROM tournament.readiness_window WHERE instance_id=NEW.instance_id;
 IF w.instance_id IS NULL OR NOT EXISTS(SELECT 1 FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=NEW.instance_id AND r.user_id=NEW.user_id AND r.registration_snapshot_id IS NOT NULL)
 OR (NEW.kind='READINESS_REQUEST' AND NEW.due_at<>w.opens_at)
 OR (NEW.kind='READINESS_REMINDER' AND (NOT (w.policy->'reminder_minutes_before_start' @> jsonb_build_array(NEW.offset_minutes)) OR NEW.due_at<>w.closes_at-NEW.offset_minutes*interval '1 minute' OR NEW.due_at<w.opens_at))
 THEN RAISE EXCEPTION 'Readiness notification source mismatch'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER guarded_readiness_notification BEFORE INSERT ON notification.readiness_intent FOR EACH ROW EXECUTE FUNCTION notification.guard_readiness_intent();
CREATE TRIGGER immutable_readiness_window BEFORE UPDATE OR DELETE ON tournament.readiness_window FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_readiness_response BEFORE UPDATE OR DELETE ON tournament.readiness_response FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_readiness_deadline BEFORE UPDATE OR DELETE ON tournament.readiness_deadline_fact FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_readiness_notification BEFORE UPDATE OR DELETE ON notification.readiness_intent FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
 GRANT USAGE ON SCHEMA notification TO tournament_runtime;
 GRANT SELECT,INSERT ON tournament.readiness_window,tournament.readiness_response,tournament.readiness_deadline_fact,notification.readiness_intent TO tournament_runtime;
END IF; END $$;
