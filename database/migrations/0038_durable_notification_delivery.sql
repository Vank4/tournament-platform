-- CCR-029. No provider/key seed. Accepted callbacks/jobs are not delivery authority by themselves.
CREATE TABLE notification.provider_binding (
 provider TEXT NOT NULL CHECK(provider~'^[a-z][a-z0-9_-]{0,63}$'), key_id TEXT NOT NULL, enabled BOOLEAN NOT NULL DEFAULT false, PRIMARY KEY(provider,key_id)
);
CREATE TABLE notification.provider_key_revocation(provider TEXT NOT NULL,key_id TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(provider,key_id),FOREIGN KEY(provider,key_id) REFERENCES notification.provider_binding(provider,key_id));
CREATE TABLE notification.callback_inbox (
 id UUID PRIMARY KEY, provider TEXT NOT NULL, event_id TEXT NOT NULL CHECK(length(event_id) BETWEEN 1 AND 256),
 key_id TEXT NOT NULL, message_ref TEXT NOT NULL CHECK(length(message_ref) BETWEEN 1 AND 256), status TEXT NOT NULL CHECK(status IN('ACCEPTED','DELIVERED','FAILED')),
 body_hash TEXT NOT NULL CHECK(body_hash~'^[a-f0-9]{64}$'), received_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), UNIQUE(provider,event_id), FOREIGN KEY(provider,key_id) REFERENCES notification.provider_binding(provider,key_id)
);
CREATE TABLE notification.callback_processed (
 receipt_id UUID PRIMARY KEY REFERENCES notification.callback_inbox(id), processed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE notification.decision_notice_request (
 id UUID PRIMARY KEY, outcome_id UUID NOT NULL REFERENCES tournament.no_show_outcome(id), user_id UUID NOT NULL REFERENCES identity.user_account(id), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), UNIQUE(outcome_id,user_id)
);
CREATE TABLE notification.provider_send_attempt (
 id UUID PRIMARY KEY, provider TEXT NOT NULL, key_id TEXT NOT NULL, message_ref TEXT NOT NULL,
 intent_kind TEXT NOT NULL CHECK(intent_kind IN('CRITICAL_CHECKIN','WALKOVER_DECISION')), intent_id UUID NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), UNIQUE(provider,message_ref), FOREIGN KEY(provider,key_id) REFERENCES notification.provider_binding(provider,key_id)
);
CREATE TABLE notification.decision_delivery (
 request_id UUID PRIMARY KEY REFERENCES notification.decision_notice_request(id), receipt_id UUID NOT NULL UNIQUE REFERENCES notification.callback_inbox(id)
);
ALTER TABLE notification.critical_delivery_attempt ADD COLUMN receipt_id UUID UNIQUE REFERENCES notification.callback_inbox(id);
ALTER TABLE notification.critical_delivery_attempt DROP CONSTRAINT critical_delivery_attempt_failure_code_check;
ALTER TABLE notification.critical_delivery_attempt ADD CONSTRAINT critical_delivery_attempt_failure_code_check CHECK(failure_code IN('PUSH_NOT_CONFIGURED','EXPIRED','PUSH_DELIVERY_FAILED'));
CREATE TABLE infra.command_job (
 id UUID PRIMARY KEY, command TEXT NOT NULL CHECK(command IN('SEND_NOTIFICATION','PROCESS_NOTIFICATION_RECEIPT','FINAL_RESULT_EFFECTS')),
 scope_id UUID NOT NULL, detail TEXT NOT NULL DEFAULT '' CHECK(detail IN('','CRITICAL_CHECKIN','WALKOVER_DECISION')),
 state TEXT NOT NULL DEFAULT 'PENDING' CHECK(state IN('PENDING','LEASED','DONE','BLOCKED','DEAD')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0), due_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 lease_id UUID, lease_until TIMESTAMPTZ, last_error_code TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), UNIQUE(command,scope_id,detail),
 CHECK((state='LEASED')=(lease_id IS NOT NULL AND lease_until IS NOT NULL))
);
CREATE INDEX command_job_due ON infra.command_job(due_at,id) WHERE state IN('PENDING','LEASED');
CREATE FUNCTION infra.guard_command_job() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='UPDATE' THEN
  IF (NEW.id,NEW.command,NEW.scope_id,NEW.detail,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.command,OLD.scope_id,OLD.detail,OLD.created_at) OR NEW.attempts<OLD.attempts THEN RAISE EXCEPTION 'Command identity and attempts are immutable';END IF;RETURN NEW;
 END IF;
 IF (NEW.command='PROCESS_NOTIFICATION_RECEIPT' AND NOT EXISTS(SELECT 1 FROM notification.callback_inbox WHERE id=NEW.scope_id)) OR (NEW.command='SEND_NOTIFICATION' AND ((NEW.detail='CRITICAL_CHECKIN' AND NOT EXISTS(SELECT 1 FROM notification.critical_intent WHERE id=NEW.scope_id AND channel='PUSH')) OR (NEW.detail='WALKOVER_DECISION' AND NOT EXISTS(SELECT 1 FROM notification.decision_notice_request WHERE id=NEW.scope_id)) OR NEW.detail='')) OR (NEW.command='FINAL_RESULT_EFFECTS' AND NOT EXISTS(SELECT 1 FROM tournament.match WHERE id=NEW.scope_id)) THEN RAISE EXCEPTION 'Original command scope required';END IF;
 NEW.state:='PENDING';NEW.attempts:=0;NEW.lease_id:=NULL;NEW.lease_until:=NULL;NEW.created_at:=clock_timestamp();NEW.due_at:=NEW.created_at;RETURN NEW;
END $$;
CREATE TRIGGER guarded_command_job BEFORE INSERT OR UPDATE ON infra.command_job FOR EACH ROW EXECUTE FUNCTION infra.guard_command_job();
CREATE FUNCTION notification.guard_delivery_ingress() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM notification.provider_binding b WHERE b.provider=NEW.provider AND b.key_id=NEW.key_id AND b.enabled AND NOT EXISTS(SELECT 1 FROM notification.provider_key_revocation x WHERE x.provider=b.provider AND x.key_id=b.key_id)) THEN RAISE EXCEPTION 'Configured signed provider required' USING ERRCODE='P0030';END IF;NEW.received_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER guarded_callback_ingress BEFORE INSERT ON notification.callback_inbox FOR EACH ROW EXECUTE FUNCTION notification.guard_delivery_ingress();
CREATE FUNCTION notification.guard_decision_request() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM tournament.no_show_outcome o CROSS JOIN LATERAL jsonb_array_elements(o.source->'entries') e CROSS JOIN LATERAL jsonb_array_elements(e->'members') m WHERE o.id=NEW.outcome_id AND m->>'user_id'=NEW.user_id::text) THEN RAISE EXCEPTION 'Original decision recipient required' USING ERRCODE='P0030';END IF;NEW.created_at:=clock_timestamp();RETURN NEW;END $$;
CREATE TRIGGER guarded_decision_request BEFORE INSERT ON notification.decision_notice_request FOR EACH ROW EXECUTE FUNCTION notification.guard_decision_request();
CREATE FUNCTION notification.guard_send_attempt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM notification.provider_binding b WHERE b.provider=NEW.provider AND b.key_id=NEW.key_id AND b.enabled AND NOT EXISTS(SELECT 1 FROM notification.provider_key_revocation x WHERE x.provider=b.provider AND x.key_id=b.key_id))
 OR (NEW.intent_kind='CRITICAL_CHECKIN' AND NOT EXISTS(SELECT 1 FROM notification.critical_intent WHERE id=NEW.intent_id AND channel='PUSH'))
 OR (NEW.intent_kind='WALKOVER_DECISION' AND NOT EXISTS(SELECT 1 FROM notification.decision_notice_request WHERE id=NEW.intent_id)) THEN RAISE EXCEPTION 'Configured provider and original send intent required' USING ERRCODE='P0030';END IF;NEW.created_at:=clock_timestamp();RETURN NEW;END $$;
CREATE TRIGGER guarded_send_attempt BEFORE INSERT ON notification.provider_send_attempt FOR EACH ROW EXECUTE FUNCTION notification.guard_send_attempt();
CREATE OR REPLACE FUNCTION notification.guard_critical_delivery() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n notification.critical_intent%ROWTYPE; next_sequence INTEGER; r notification.callback_inbox%ROWTYPE;
BEGIN
 SELECT * INTO n FROM notification.critical_intent WHERE id=NEW.intent_id;PERFORM id FROM tournament.tournament_instance WHERE id=n.instance_id FOR UPDATE;
 SELECT COALESCE(max(sequence),0)+1 INTO next_sequence FROM notification.critical_delivery_attempt WHERE intent_id=NEW.intent_id;
 NEW.occurred_at:=clock_timestamp();
 IF NEW.receipt_id IS NOT NULL THEN
  SELECT * INTO r FROM notification.callback_inbox WHERE id=NEW.receipt_id;
  IF n.channel<>'PUSH' OR r.status IS DISTINCT FROM NEW.status OR NEW.status NOT IN('DELIVERED','FAILED') OR NOT EXISTS(SELECT 1 FROM notification.provider_send_attempt s JOIN notification.provider_binding b ON b.provider=s.provider AND b.enabled AND b.key_id=r.key_id WHERE s.provider=r.provider AND s.message_ref=r.message_ref AND s.intent_kind='CRITICAL_CHECKIN' AND s.intent_id=n.id AND NOT EXISTS(SELECT 1 FROM notification.provider_key_revocation x WHERE x.provider=b.provider AND x.key_id=b.key_id)) THEN RAISE EXCEPTION 'Verified bound delivery receipt required' USING ERRCODE='P0030';END IF;
  NEW.occurred_at:=r.received_at;
 END IF;
 IF EXISTS(SELECT 1 FROM notification.critical_delivery_attempt WHERE intent_id=n.id AND status='DELIVERED') THEN RAISE EXCEPTION 'Delivered notification is terminal' USING ERRCODE='P0030';END IF;
 IF NEW.sequence<>next_sequence OR (NEW.status='DELIVERED' AND ((n.channel='IN_APP' AND NOT EXISTS(SELECT 1 FROM notification.critical_inbox WHERE intent_id=n.id)) OR (n.channel='PUSH' AND NEW.receipt_id IS NULL))) OR (NEW.failure_code='PUSH_NOT_CONFIGURED' AND n.channel<>'PUSH') THEN RAISE EXCEPTION 'Unverified delivery cannot become success' USING ERRCODE='P0024';END IF;RETURN NEW;
END $$;
CREATE FUNCTION notification.process_callback(receipt_uuid UUID) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE r notification.callback_inbox%ROWTYPE; s notification.provider_send_attempt%ROWTYPE; n notification.decision_notice_request%ROWTYPE; o tournament.no_show_outcome%ROWTYPE; seq INTEGER; users JSONB; proof TEXT; delivered TIMESTAMPTZ;
BEGIN
 SELECT * INTO r FROM notification.callback_inbox WHERE id=receipt_uuid FOR UPDATE;
 IF r.id IS NULL OR NOT EXISTS(SELECT 1 FROM notification.provider_binding b WHERE b.provider=r.provider AND b.key_id=r.key_id AND b.enabled AND NOT EXISTS(SELECT 1 FROM notification.provider_key_revocation x WHERE x.provider=b.provider AND x.key_id=b.key_id)) THEN RAISE EXCEPTION 'Configured verified receipt required' USING ERRCODE='P0030';END IF;
 IF EXISTS(SELECT 1 FROM notification.callback_processed WHERE receipt_id=r.id) THEN RETURN;END IF;
 SELECT * INTO s FROM notification.provider_send_attempt WHERE provider=r.provider AND message_ref=r.message_ref;
 IF s.id IS NULL THEN RAISE EXCEPTION 'Send reference not yet committed' USING ERRCODE='P0031';END IF;
 IF s.intent_kind='CRITICAL_CHECKIN' THEN
  PERFORM i.id FROM tournament.tournament_instance i JOIN notification.critical_intent x ON x.instance_id=i.id WHERE x.id=s.intent_id FOR UPDATE OF i;
  IF r.status IN('DELIVERED','FAILED') AND NOT EXISTS(SELECT 1 FROM notification.critical_delivery_attempt WHERE intent_id=s.intent_id AND status='DELIVERED') THEN
   SELECT COALESCE(max(sequence),0)+1 INTO seq FROM notification.critical_delivery_attempt WHERE intent_id=s.intent_id;
   INSERT INTO notification.critical_delivery_attempt(id,intent_id,sequence,status,failure_code,receipt_id) VALUES(gen_random_uuid(),s.intent_id,seq,r.status,CASE WHEN r.status='FAILED' THEN 'PUSH_DELIVERY_FAILED' END,r.id);
  END IF;
 ELSIF s.intent_kind='WALKOVER_DECISION' AND r.status='DELIVERED' THEN
  SELECT * INTO n FROM notification.decision_notice_request WHERE id=s.intent_id;SELECT * INTO o FROM tournament.no_show_outcome WHERE id=n.outcome_id;
  PERFORM id FROM tournament.tournament_instance WHERE id=o.instance_id FOR UPDATE;
  IF r.received_at<o.occurred_at THEN RAISE EXCEPTION 'Decision delivery predates decision' USING ERRCODE='P0030';END IF;
  INSERT INTO notification.decision_delivery(request_id,receipt_id) VALUES(n.id,r.id) ON CONFLICT DO NOTHING;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(o.source->'entries') e CROSS JOIN LATERAL jsonb_array_elements(e->'members') m WHERE NOT EXISTS(SELECT 1 FROM notification.decision_notice_request q JOIN notification.decision_delivery d ON d.request_id=q.id WHERE q.outcome_id=o.id AND q.user_id=(m->>'user_id')::uuid)) THEN
   SELECT jsonb_agg(u ORDER BY u) INTO users FROM (SELECT (m->>'user_id')::uuid::text u FROM jsonb_array_elements(o.source->'entries') e CROSS JOIN LATERAL jsonb_array_elements(e->'members') m) a;
   SELECT max(c.received_at),encode(public.digest(string_agg(c.body_hash,':' ORDER BY q.user_id),'sha256'),'hex') INTO delivered,proof FROM notification.decision_notice_request q JOIN notification.decision_delivery d ON d.request_id=q.id JOIN notification.callback_inbox c ON c.id=d.receipt_id WHERE q.outcome_id=o.id;
   INSERT INTO notification.walkover_notice_proof(id,outcome_id,delivered_at,covered_users,provider_reference,evidence_hash) VALUES(gen_random_uuid(),o.id,delivered,users,'aggregate:'||o.id::text,proof) ON CONFLICT(outcome_id) DO NOTHING;
  END IF;
 END IF;
 INSERT INTO notification.callback_processed(receipt_id) VALUES(r.id);
END $$;
REVOKE ALL ON FUNCTION notification.process_callback(UUID) FROM PUBLIC;
DO $$ DECLARE t TEXT;BEGIN
 FOREACH t IN ARRAY ARRAY['provider_binding','provider_key_revocation','callback_inbox','callback_processed','decision_notice_request','provider_send_attempt','decision_delivery'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_notification_record BEFORE UPDATE OR DELETE ON notification.%I FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation()',t);
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
  GRANT SELECT ON notification.provider_binding,notification.provider_key_revocation,notification.callback_inbox,notification.callback_processed,notification.decision_notice_request,notification.provider_send_attempt,notification.decision_delivery TO tournament_runtime;
  GRANT INSERT ON notification.callback_inbox,notification.decision_notice_request,notification.provider_send_attempt TO tournament_runtime;
  GRANT SELECT,INSERT,UPDATE ON infra.command_job TO tournament_runtime;
  GRANT EXECUTE ON FUNCTION notification.process_callback(UUID) TO tournament_runtime;
 END IF;
END $$;
