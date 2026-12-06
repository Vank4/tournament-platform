-- CCR-023: real private inbox, explicit failed unconfigured PUSH, independent review.
-- No forfeit/result/ledger/obligation creation authority or persistent rollout.
CREATE TABLE notification.critical_intent (
 id UUID PRIMARY KEY, instance_id UUID NOT NULL REFERENCES tournament.attendance_window(instance_id),
 roster_member_id UUID NOT NULL, user_id UUID NOT NULL,
 channel TEXT NOT NULL CHECK(channel IN ('IN_APP','PUSH')), kind TEXT NOT NULL CHECK(kind='CRITICAL_CHECKIN'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(roster_member_id,user_id) REFERENCES tournament.tournament_roster_member(id,user_id), UNIQUE(instance_id,roster_member_id,channel)
);
CREATE TABLE notification.critical_inbox (
 intent_id UUID PRIMARY KEY REFERENCES notification.critical_intent(id),
 delivered_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE notification.critical_delivery_attempt (
 id UUID PRIMARY KEY, intent_id UUID NOT NULL REFERENCES notification.critical_intent(id),
 sequence INTEGER NOT NULL CHECK(sequence>0), status TEXT NOT NULL CHECK(status IN ('DELIVERED','FAILED')),
 failure_code TEXT CHECK(failure_code IN ('PUSH_NOT_CONFIGURED','EXPIRED')),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), UNIQUE(intent_id,sequence),
 CHECK((status='DELIVERED' AND failure_code IS NULL) OR (status='FAILED' AND failure_code IS NOT NULL))
);
CREATE TABLE tournament.absence_review (
 id UUID PRIMARY KEY, instance_id UUID NOT NULL REFERENCES tournament.attendance_window(instance_id),
 roster_member_id UUID NOT NULL REFERENCES tournament.tournament_roster_member(id),
 proposer_id UUID NOT NULL REFERENCES identity.user_account(id), terms_id UUID NOT NULL REFERENCES tournament.registration_terms(id),
 classification TEXT NOT NULL CHECK(classification IN ('PLAYER_FAULT','EXCUSED','SYSTEM_FAULT','GAME_PROVIDER_FAULT','UNRESOLVED')),
 rationale TEXT NOT NULL CHECK(length(rationale) BETWEEN 1 AND 1024),
 evidence JSONB NOT NULL, evidence_hash TEXT NOT NULL CHECK(evidence_hash~'^[a-f0-9]{64}$'),
 proposed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE tournament.absence_confirmation (
 review_id UUID PRIMARY KEY REFERENCES tournament.absence_review(id),
 roster_member_id UUID NOT NULL UNIQUE REFERENCES tournament.tournament_roster_member(id),
 checker_id UUID NOT NULL REFERENCES identity.user_account(id), confirmed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION notification.guard_critical_intent() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE w tournament.attendance_window%ROWTYPE; status_text TEXT; BEGIN
 PERFORM id FROM identity.user_account WHERE id=NEW.user_id FOR UPDATE;
 SELECT status INTO status_text FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 SELECT * INTO w FROM tournament.attendance_window WHERE instance_id=NEW.instance_id;
 NEW.created_at:=clock_timestamp();
 IF status_text<>'ROSTER_LOCKED' OR w.instance_id IS NULL OR NEW.created_at<w.closes_at OR NEW.created_at>=w.grace_ends_at
 OR NOT EXISTS(SELECT 1 FROM tournament.registration_terms WHERE id=w.terms_id AND document ? 'no_show_review')
 OR NOT EXISTS(SELECT 1 FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE r.id=NEW.roster_member_id AND r.user_id=NEW.user_id AND r.registration_snapshot_id IS NOT NULL AND e.tournament_instance_id=NEW.instance_id)
 OR EXISTS(SELECT 1 FROM tournament.attendance_fact WHERE roster_member_id=NEW.roster_member_id)
 THEN RAISE EXCEPTION 'Critical notification source/window invalid' USING ERRCODE='P0024'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER guarded_critical_intent BEFORE INSERT ON notification.critical_intent FOR EACH ROW EXECUTE FUNCTION notification.guard_critical_intent();
CREATE FUNCTION notification.guard_critical_inbox() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 NEW.delivered_at:=clock_timestamp();
 IF NOT EXISTS(SELECT 1 FROM notification.critical_intent n JOIN tournament.attendance_window w ON w.instance_id=n.instance_id JOIN tournament.tournament_instance i ON i.id=w.instance_id WHERE n.id=NEW.intent_id AND n.channel='IN_APP' AND i.status='ROSTER_LOCKED' AND NEW.delivered_at>=w.closes_at AND NEW.delivered_at<w.grace_ends_at)
 THEN RAISE EXCEPTION 'Actual private inbox window required' USING ERRCODE='P0024'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER guarded_critical_inbox BEFORE INSERT ON notification.critical_inbox FOR EACH ROW EXECUTE FUNCTION notification.guard_critical_inbox();
CREATE FUNCTION notification.guard_critical_delivery() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n notification.critical_intent%ROWTYPE; next_sequence INTEGER; BEGIN
 SELECT * INTO n FROM notification.critical_intent WHERE id=NEW.intent_id;
 -- Append-only intent has no UPDATE grant; serialize on the existing owning instance lock.
 PERFORM id FROM tournament.tournament_instance WHERE id=n.instance_id FOR UPDATE;
 SELECT COALESCE(max(sequence),0)+1 INTO next_sequence FROM notification.critical_delivery_attempt WHERE intent_id=NEW.intent_id;
 NEW.occurred_at:=clock_timestamp();
 IF NEW.sequence<>next_sequence OR (NEW.status='DELIVERED' AND (n.channel<>'IN_APP' OR NOT EXISTS(SELECT 1 FROM notification.critical_inbox WHERE intent_id=n.id)))
 OR (NEW.failure_code='PUSH_NOT_CONFIGURED' AND n.channel<>'PUSH')
 THEN RAISE EXCEPTION 'Unverified delivery cannot become success' USING ERRCODE='P0024'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER guarded_critical_delivery BEFORE INSERT ON notification.critical_delivery_attempt FOR EACH ROW EXECUTE FUNCTION notification.guard_critical_delivery();
CREATE FUNCTION tournament.guard_absence_review() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE w tournament.attendance_window%ROWTYPE; status_text TEXT; BEGIN
 SELECT status INTO status_text FROM tournament.tournament_instance WHERE id=NEW.instance_id FOR UPDATE;
 SELECT * INTO w FROM tournament.attendance_window WHERE instance_id=NEW.instance_id;
 NEW.proposed_at:=clock_timestamp();
 IF status_text<>'ROSTER_LOCKED' OR w.terms_id IS DISTINCT FROM NEW.terms_id OR NEW.proposed_at<w.grace_ends_at
 OR NOT EXISTS(SELECT 1 FROM tournament.registration_terms WHERE id=NEW.terms_id AND document ? 'no_show_review')
 OR NOT EXISTS(SELECT 1 FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE r.id=NEW.roster_member_id AND r.registration_snapshot_id IS NOT NULL AND e.tournament_instance_id=NEW.instance_id)
 OR EXISTS(SELECT 1 FROM tournament.attendance_fact WHERE roster_member_id=NEW.roster_member_id)
 THEN RAISE EXCEPTION 'Absence review source/window invalid' USING ERRCODE='P0024'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER guarded_absence_review BEFORE INSERT ON tournament.absence_review FOR EACH ROW EXECUTE FUNCTION tournament.guard_absence_review();
CREATE FUNCTION tournament.guard_absence_confirmation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r tournament.absence_review%ROWTYPE; BEGIN
 SELECT * INTO r FROM tournament.absence_review WHERE id=NEW.review_id;
 PERFORM id FROM tournament.tournament_instance WHERE id=r.instance_id AND status='ROSTER_LOCKED' FOR UPDATE;
 IF NOT FOUND OR r.roster_member_id IS DISTINCT FROM NEW.roster_member_id OR r.proposer_id=NEW.checker_id
 OR EXISTS(SELECT 1 FROM tournament.attendance_fact WHERE roster_member_id=r.roster_member_id)
 OR EXISTS(SELECT 1 FROM tournament.tournament_roster_member m JOIN tournament.competition_entry e ON e.id=m.competition_entry_id WHERE m.user_id=NEW.checker_id AND e.tournament_instance_id=r.instance_id)
 -- PUSH success is deliberately impossible until a reviewed real transport integration exists.
 OR (r.classification='PLAYER_FAULT' AND NOT EXISTS(SELECT 1 FROM notification.critical_intent n JOIN notification.critical_delivery_attempt d ON d.intent_id=n.id WHERE n.instance_id=r.instance_id AND n.roster_member_id=r.roster_member_id AND n.channel='PUSH' AND d.status='DELIVERED'))
 THEN RAISE EXCEPTION 'Independent absence evidence required' USING ERRCODE='P0024'; END IF;
 NEW.confirmed_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guarded_absence_confirmation BEFORE INSERT ON tournament.absence_confirmation FOR EACH ROW EXECUTE FUNCTION tournament.guard_absence_confirmation();
CREATE TRIGGER immutable_critical_intent BEFORE UPDATE OR DELETE ON notification.critical_intent FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_critical_inbox BEFORE UPDATE OR DELETE ON notification.critical_inbox FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_critical_delivery BEFORE UPDATE OR DELETE ON notification.critical_delivery_attempt FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_absence_review BEFORE UPDATE OR DELETE ON tournament.absence_review FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_absence_confirmation BEFORE UPDATE OR DELETE ON tournament.absence_confirmation FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE INDEX critical_intent_owner ON notification.critical_intent(user_id,id);
CREATE INDEX absence_review_instance ON tournament.absence_review(instance_id,id);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
 GRANT SELECT,INSERT ON notification.critical_intent,notification.critical_inbox,notification.critical_delivery_attempt,tournament.absence_review,tournament.absence_confirmation TO tournament_runtime;
END IF; END $$;
