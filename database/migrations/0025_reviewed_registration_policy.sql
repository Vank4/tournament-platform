-- CCR-016: explicit reviewed source; no policy/legal seeds or automatic approvals.
CREATE TABLE tournament.registration_legal_document (
 id UUID PRIMARY KEY, content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 16384),
 content_hash TEXT NOT NULL CHECK(content_hash ~ '^[a-f0-9]{64}$'),
 author_id UUID NOT NULL REFERENCES identity.user_account(id), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE tournament.registration_policy_candidate (
 id UUID PRIMARY KEY, queue_id UUID NOT NULL REFERENCES tournament.queue(id),
 config_revision INTEGER NOT NULL CHECK(config_revision>0),
 legal_document_id UUID NOT NULL REFERENCES tournament.registration_legal_document(id),
 source_document JSONB NOT NULL CHECK(jsonb_typeof(source_document)='object'),
 source_hash TEXT NOT NULL CHECK(source_hash ~ '^[a-f0-9]{64}$'),
 configuration_hash TEXT NOT NULL CHECK(configuration_hash ~ '^[a-f0-9]{64}$'),
 author_id UUID NOT NULL REFERENCES identity.user_account(id), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(queue_id,config_revision)
);
CREATE TABLE tournament.registration_policy_approval (
 candidate_id UUID PRIMARY KEY REFERENCES tournament.registration_policy_candidate(id),
 reviewer_id UUID NOT NULL REFERENCES identity.user_account(id),
 reason TEXT NOT NULL CHECK(length(reason) BETWEEN 1 AND 512), approved_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION tournament.guard_registration_policy_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM tournament.registration_policy_candidate WHERE id=NEW.candidate_id AND author_id=NEW.reviewer_id)
 THEN RAISE EXCEPTION 'Independent registration policy reviewer required'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER independent_registration_policy_review BEFORE INSERT ON tournament.registration_policy_approval
 FOR EACH ROW EXECUTE FUNCTION tournament.guard_registration_policy_review();
CREATE TRIGGER immutable_registration_legal BEFORE UPDATE OR DELETE ON tournament.registration_legal_document
 FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_registration_policy BEFORE UPDATE OR DELETE ON tournament.registration_policy_candidate
 FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_registration_policy_approval BEFORE UPDATE OR DELETE ON tournament.registration_policy_approval
 FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
ALTER TABLE tournament.registration_terms ADD COLUMN policy_candidate_id UUID REFERENCES tournament.registration_policy_candidate(id);
CREATE FUNCTION tournament.guard_reviewed_terms_publication() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF current_user='tournament_runtime' AND NOT EXISTS(
   SELECT 1 FROM tournament.registration_policy_candidate c JOIN tournament.registration_policy_approval a ON a.candidate_id=c.id
   WHERE c.id=NEW.policy_candidate_id AND c.queue_id=NEW.queue_id AND a.reviewer_id<>c.author_id
     AND c.source_document=(NEW.document-'snapshot_id'-'published_at')
 ) THEN RAISE EXCEPTION 'Reviewed policy provenance required for terms publication'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER reviewed_terms_publication BEFORE INSERT ON tournament.registration_terms
 FOR EACH ROW EXECUTE FUNCTION tournament.guard_reviewed_terms_publication();
-- Shared config locks without config UPDATE privileges for the runtime role.
CREATE FUNCTION tournament.lock_registration_configuration(queue_uuid UUID) RETURNS BOOLEAN
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE slot_uuid UUID; template_uuid UUID; pricing_uuid UUID;
BEGIN
 SELECT i.schedule_slot_id INTO slot_uuid FROM tournament.queue q JOIN tournament.tournament_instance i ON i.id=q.instance_id WHERE q.id=queue_uuid;
 SELECT s.template_id,s.pricing_plan_id INTO template_uuid,pricing_uuid FROM tournament.schedule_slot s WHERE s.id=slot_uuid FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM id FROM tournament.tournament_template WHERE id=template_uuid FOR SHARE;
 PERFORM id FROM tournament.pricing_plan WHERE id=pricing_uuid AND template_id=template_uuid FOR SHARE;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION tournament.lock_registration_configuration(UUID) FROM PUBLIC;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
 GRANT SELECT,INSERT ON tournament.registration_legal_document,tournament.registration_policy_candidate,tournament.registration_policy_approval TO tournament_runtime;
 GRANT INSERT ON tournament.registration_terms TO tournament_runtime;
 GRANT EXECUTE ON FUNCTION tournament.lock_registration_configuration(UUID) TO tournament_runtime;
END IF; END $$;
