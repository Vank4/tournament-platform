-- CCR-044: ranking history and frozen seasons are not editable projections.
CREATE TRIGGER immutable_legacy_ranking_snapshot BEFORE UPDATE OR DELETE ON engagement.leaderboard_snapshot
FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation();
CREATE FUNCTION engagement.guard_frozen_ranking() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE season_uuid UUID; state_text TEXT;
BEGIN
 IF TG_TABLE_NAME='leaderboard_definition' THEN
  season_uuid:=CASE WHEN TG_OP='DELETE' THEN OLD.season_id ELSE NEW.season_id END;
  IF TG_OP='UPDATE' AND NEW.season_id IS DISTINCT FROM OLD.season_id THEN RAISE EXCEPTION 'Ranking season is immutable';END IF;
 ELSE SELECT season_id INTO season_uuid FROM engagement.leaderboard_definition WHERE id=CASE WHEN TG_OP='DELETE' THEN OLD.leaderboard_id ELSE NEW.leaderboard_id END;
  IF TG_OP='UPDATE' AND NEW.leaderboard_id IS DISTINCT FROM OLD.leaderboard_id THEN RAISE EXCEPTION 'Ranking owner is immutable';END IF;
 END IF;
 SELECT status INTO state_text FROM engagement.season WHERE id=season_uuid FOR UPDATE;
 IF state_text IS NULL OR (TG_TABLE_NAME='leaderboard_definition' AND state_text NOT IN('DRAFT','SCHEDULED')) OR (TG_TABLE_NAME='leaderboard_entry' AND state_text NOT IN('DRAFT','ACTIVE','CLOSING')) THEN RAISE EXCEPTION 'Season ranking is frozen';END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;RETURN NEW;
END $$;
CREATE TRIGGER guard_frozen_definition BEFORE INSERT OR UPDATE OR DELETE ON engagement.leaderboard_definition FOR EACH ROW EXECUTE FUNCTION engagement.guard_frozen_ranking();
CREATE TRIGGER guard_frozen_entry BEFORE INSERT OR UPDATE OR DELETE ON engagement.leaderboard_entry FOR EACH ROW EXECUTE FUNCTION engagement.guard_frozen_ranking();
