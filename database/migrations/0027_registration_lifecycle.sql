-- CCR-017; no policy/defaults, backfill, approval or admission enablement.
ALTER TABLE tournament.tournament_instance ADD COLUMN lifecycle_revision BIGINT NOT NULL DEFAULT 0 CHECK(lifecycle_revision>=0);
CREATE TABLE tournament.registration_lifecycle_transition (
 instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id),
 action TEXT NOT NULL CHECK(action IN ('APPROVE','FINAL_LOCK','CANCEL','FINALIZE','COMPLETE')),
 terms_snapshot_id UUID REFERENCES tournament.registration_terms(id),
 source_hash TEXT NOT NULL CHECK(source_hash ~ '^[a-f0-9]{64}$'),
 receipt JSONB NOT NULL CHECK(jsonb_typeof(receipt)='object'),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(instance_id,action,source_hash)
);
CREATE UNIQUE INDEX one_terminal_lifecycle_action ON tournament.registration_lifecycle_transition(instance_id,action) WHERE action<>'APPROVE';
CREATE TRIGGER immutable_registration_lifecycle BEFORE UPDATE OR DELETE ON tournament.registration_lifecycle_transition
 FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TABLE tournament.registration_fill_first (
 parent_instance_id UUID PRIMARY KEY REFERENCES tournament.tournament_instance(id),
 child_instance_id UUID NOT NULL UNIQUE REFERENCES tournament.tournament_instance(id),
 child_queue_id UUID NOT NULL UNIQUE REFERENCES tournament.queue(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), CHECK(parent_instance_id<>child_instance_id)
);
CREATE TRIGGER immutable_registration_fill_first BEFORE UPDATE OR DELETE ON tournament.registration_fill_first
 FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE UNIQUE INDEX one_forming_instance_per_slot ON tournament.tournament_instance(schedule_slot_id) WHERE status='OPEN';
ALTER TABLE tournament.registration_identity_snapshot ADD UNIQUE(id,user_id,uid);
ALTER TABLE tournament.tournament_roster_member ADD COLUMN registration_snapshot_id UUID,
 ADD FOREIGN KEY(registration_snapshot_id,user_id,game_account_uid) REFERENCES tournament.registration_identity_snapshot(id,user_id,uid);
CREATE UNIQUE INDEX one_roster_per_registration ON tournament.tournament_roster_member(registration_snapshot_id) WHERE registration_snapshot_id IS NOT NULL;
CREATE FUNCTION tournament.guard_roster_registration_reference() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.registration_snapshot_id IS DISTINCT FROM OLD.registration_snapshot_id
 THEN RAISE EXCEPTION 'Roster registration reference is immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_roster_registration_reference BEFORE UPDATE ON tournament.tournament_roster_member
 FOR EACH ROW EXECUTE FUNCTION tournament.guard_roster_registration_reference();
CREATE TABLE tournament.registration_readiness_request (
 roster_member_id UUID PRIMARY KEY REFERENCES tournament.tournament_roster_member(id),
 requested_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TRIGGER immutable_readiness_request BEFORE UPDATE OR DELETE ON tournament.registration_readiness_request
 FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
-- FINAL is already used by canonical result code; legacy COMPLETED alone is never proof.
ALTER TABLE tournament.match DROP CONSTRAINT match_state_check;
ALTER TABLE tournament.match ADD CHECK(state IN ('PENDING','SCHEDULED','READY','IN_PROGRESS','COMPLETED','DISPUTED','CANCELLED','FINAL'));
CREATE FUNCTION tournament.guard_finalized_competition() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE instance_uuid UUID; match_uuid UUID;
BEGIN
 IF TG_TABLE_NAME IN ('match','competition_entry') THEN
   IF TG_OP='UPDATE' AND NEW.tournament_instance_id<>OLD.tournament_instance_id THEN RAISE EXCEPTION 'Match ownership is immutable'; END IF;
   IF TG_OP='DELETE' THEN instance_uuid:=OLD.tournament_instance_id; ELSE instance_uuid:=NEW.tournament_instance_id; END IF;
 ELSIF TG_TABLE_NAME='tournament_roster_member' THEN
   IF TG_OP='UPDATE' AND NEW.competition_entry_id<>OLD.competition_entry_id THEN RAISE EXCEPTION 'Roster ownership is immutable'; END IF;
   IF TG_OP='DELETE' THEN SELECT tournament_instance_id INTO instance_uuid FROM tournament.competition_entry WHERE id=OLD.competition_entry_id;
   ELSE SELECT tournament_instance_id INTO instance_uuid FROM tournament.competition_entry WHERE id=NEW.competition_entry_id; END IF;
 ELSE
   IF TG_OP='UPDATE' AND NEW.match_id<>OLD.match_id THEN RAISE EXCEPTION 'Competition fact ownership is immutable'; END IF;
   IF TG_OP='DELETE' THEN match_uuid:=OLD.match_id; ELSE match_uuid:=NEW.match_id; END IF;
   SELECT tournament_instance_id INTO instance_uuid FROM tournament.match WHERE id=match_uuid;
 END IF;
 IF EXISTS(SELECT 1 FROM tournament.queue q JOIN tournament.registration_terms t ON t.queue_id=q.id WHERE q.instance_id=instance_uuid AND t.policy_candidate_id IS NOT NULL) THEN
   PERFORM id FROM tournament.tournament_instance WHERE id=instance_uuid FOR UPDATE;
   IF EXISTS(SELECT 1 FROM tournament.registration_lifecycle_transition WHERE instance_id=instance_uuid AND action IN ('FINALIZE','CANCEL','COMPLETE'))
   THEN RAISE EXCEPTION 'Finalized competition is immutable'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER freeze_finalized_match BEFORE INSERT OR UPDATE OR DELETE ON tournament.match FOR EACH ROW EXECUTE FUNCTION tournament.guard_finalized_competition();
CREATE TRIGGER freeze_finalized_result BEFORE INSERT OR UPDATE OR DELETE ON tournament.match_result FOR EACH ROW EXECUTE FUNCTION tournament.guard_finalized_competition();
CREATE TRIGGER freeze_finalized_participant BEFORE INSERT OR UPDATE OR DELETE ON tournament.match_participant FOR EACH ROW EXECUTE FUNCTION tournament.guard_finalized_competition();
CREATE TRIGGER freeze_finalized_dispute BEFORE INSERT OR UPDATE OR DELETE ON tournament.match_dispute FOR EACH ROW EXECUTE FUNCTION tournament.guard_finalized_competition();
CREATE TRIGGER freeze_finalized_entry BEFORE INSERT OR UPDATE OR DELETE ON tournament.competition_entry FOR EACH ROW EXECUTE FUNCTION tournament.guard_finalized_competition();
CREATE TRIGGER freeze_finalized_roster BEFORE INSERT OR UPDATE OR DELETE ON tournament.tournament_roster_member FOR EACH ROW EXECUTE FUNCTION tournament.guard_finalized_competition();
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
 GRANT SELECT,INSERT ON tournament.registration_lifecycle_transition,tournament.registration_fill_first,tournament.registration_readiness_request TO tournament_runtime;
END IF; END $$;
