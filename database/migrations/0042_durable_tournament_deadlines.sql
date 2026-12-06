-- CCR-037: only owner-source dates and original reminder offsets.
ALTER TABLE infra.command_job DROP CONSTRAINT command_job_command_check,DROP CONSTRAINT command_job_detail_check;
ALTER TABLE infra.command_job ADD CHECK(command IN('SEND_NOTIFICATION','PROCESS_NOTIFICATION_RECEIPT','FINAL_RESULT_EFFECTS','FINAL_LOCK_DEADLINE','READINESS_DEADLINE','ABSENCE_DEADLINE'));
ALTER TABLE infra.command_job ADD CHECK(detail IN('','CRITICAL_CHECKIN','WALKOVER_DECISION','CLOSE') OR detail~'^REMINDER:[1-9][0-9]{0,4}$');
CREATE OR REPLACE FUNCTION infra.guard_command_job() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE due TIMESTAMPTZ; offset_n INTEGER;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF (NEW.id,NEW.command,NEW.scope_id,NEW.detail,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.command,OLD.scope_id,OLD.detail,OLD.created_at) OR NEW.attempts<OLD.attempts THEN RAISE EXCEPTION 'Command identity and attempts are immutable';END IF;RETURN NEW;
 END IF;
 IF NEW.command='FINAL_LOCK_DEADLINE' THEN
  SELECT s.final_lock_at INTO due FROM tournament.tournament_instance i JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id JOIN tournament.queue q ON q.instance_id=i.id JOIN tournament.registration_terms t ON t.queue_id=q.id WHERE i.id=NEW.scope_id AND t.policy_candidate_id IS NOT NULL AND i.status IN('OPEN','CAPACITY_FILLED','PENDING_ADMIN_APPROVAL','APPROVED');
  IF NEW.detail<>'' OR due IS NULL THEN RAISE EXCEPTION 'Original reviewed registration deadline required';END IF;
 ELSIF NEW.command='READINESS_DEADLINE' THEN
  SELECT w.closes_at INTO due FROM tournament.readiness_window w JOIN tournament.tournament_instance i ON i.id=w.instance_id WHERE w.instance_id=NEW.scope_id AND i.status='ROSTER_LOCKED';
  IF NEW.detail LIKE 'REMINDER:%' THEN
   offset_n:=substring(NEW.detail FROM 10)::int;
   IF NOT EXISTS(SELECT 1 FROM tournament.readiness_window w CROSS JOIN LATERAL jsonb_array_elements_text(w.policy->'reminder_minutes_before_start') v WHERE w.instance_id=NEW.scope_id AND v::int=offset_n AND w.closes_at-offset_n*interval '1 minute'>=w.opens_at) THEN RAISE EXCEPTION 'Original readiness reminder required';END IF;
   due:=due-offset_n*interval '1 minute';
  ELSIF NEW.detail<>'CLOSE' THEN RAISE EXCEPTION 'Original readiness stage required';END IF;
  IF due IS NULL THEN RAISE EXCEPTION 'Original readiness window required';END IF;
 ELSIF NEW.command='ABSENCE_DEADLINE' THEN
  SELECT w.closes_at INTO due FROM tournament.attendance_window w JOIN tournament.tournament_instance i ON i.id=w.instance_id JOIN tournament.registration_terms t ON t.id=w.terms_id WHERE w.instance_id=NEW.scope_id AND i.status='ROSTER_LOCKED' AND t.document ? 'no_show_review';
  IF NEW.detail<>'' OR due IS NULL THEN RAISE EXCEPTION 'Original attendance window required';END IF;
 ELSE
  IF (NEW.command='PROCESS_NOTIFICATION_RECEIPT' AND (NEW.detail<>'' OR NOT EXISTS(SELECT 1 FROM notification.callback_inbox WHERE id=NEW.scope_id)))
  OR (NEW.command='SEND_NOTIFICATION' AND ((NEW.detail='CRITICAL_CHECKIN' AND NOT EXISTS(SELECT 1 FROM notification.critical_intent WHERE id=NEW.scope_id AND channel='PUSH')) OR (NEW.detail='WALKOVER_DECISION' AND NOT EXISTS(SELECT 1 FROM notification.decision_notice_request WHERE id=NEW.scope_id)) OR NEW.detail NOT IN('CRITICAL_CHECKIN','WALKOVER_DECISION')))
  OR (NEW.command='FINAL_RESULT_EFFECTS' AND (NEW.detail<>'' OR NOT EXISTS(SELECT 1 FROM tournament.match WHERE id=NEW.scope_id))) THEN RAISE EXCEPTION 'Original command scope required';END IF;
  due:=clock_timestamp();
 END IF;
 NEW.state:='PENDING';NEW.attempts:=0;NEW.lease_id:=NULL;NEW.lease_until:=NULL;NEW.created_at:=clock_timestamp();NEW.due_at:=due;RETURN NEW;
END $$;
