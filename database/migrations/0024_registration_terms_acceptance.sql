-- CCR-015 additive storage. No policy/legal defaults or legacy backfill.
-- Runtime has no INSERT permission on publication: reviewed owner-source publisher
-- is a separate pending slice. Direct API input can never become published terms.
CREATE TABLE tournament.registration_terms (
 id UUID PRIMARY KEY,
 queue_id UUID NOT NULL UNIQUE REFERENCES tournament.queue(id),
 version TEXT NOT NULL CHECK(length(version) BETWEEN 1 AND 128),
 terms_hash TEXT NOT NULL CHECK(terms_hash ~ '^[a-f0-9]{64}$'),
 document JSONB NOT NULL CHECK(jsonb_typeof(document)='object' AND octet_length(document::text)<=131072),
 published_at TIMESTAMPTZ NOT NULL,
 UNIQUE(id,queue_id,version,terms_hash),
 CHECK((document->>'snapshot_id') IS NOT DISTINCT FROM id::text AND
       (document->>'queue_id') IS NOT DISTINCT FROM queue_id::text AND
       (document->>'version') IS NOT DISTINCT FROM version),
 CHECK(document ?& ARRAY['snapshot_id','queue_id','version','published_at','game','pricing','scheduling','no_show','rules','legal_content','config_revision','legal_document_id','legal_content_hash'])
);
CREATE TABLE tournament.registration_terms_acceptance (
 id UUID PRIMARY KEY,
 user_id UUID NOT NULL REFERENCES identity.user_account(id),
 queue_id UUID NOT NULL,
 terms_snapshot_id UUID NOT NULL,
 terms_version TEXT NOT NULL,
 terms_hash TEXT NOT NULL,
 accepted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(terms_snapshot_id,queue_id,terms_version,terms_hash)
   REFERENCES tournament.registration_terms(id,queue_id,version,terms_hash),
 UNIQUE(user_id,queue_id,terms_snapshot_id)
);
CREATE FUNCTION tournament.reject_registration_terms_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Registration terms and acceptances are immutable'; END $$;
CREATE TRIGGER immutable_registration_terms BEFORE UPDATE OR DELETE ON tournament.registration_terms
 FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TRIGGER immutable_registration_terms_acceptance BEFORE UPDATE OR DELETE ON tournament.registration_terms_acceptance
 FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
 GRANT SELECT ON tournament.registration_terms TO tournament_runtime;
 GRANT SELECT ON tournament.registration_terms_acceptance TO tournament_runtime;
 GRANT INSERT(id,user_id,queue_id,terms_snapshot_id,terms_version,terms_hash)
   ON tournament.registration_terms_acceptance TO tournament_runtime;
END IF; END $$;
