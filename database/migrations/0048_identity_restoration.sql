CREATE TABLE identity.sanction_status_effect (
 sanction_id UUID PRIMARY KEY REFERENCES moderation.sanction(id),user_id UUID NOT NULL REFERENCES identity.user_account(id),previous_status TEXT NOT NULL,applied_status TEXT NOT NULL,
 previous_version BIGINT NOT NULL,applied_version BIGINT NOT NULL CHECK(applied_version=previous_version+1),created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),UNIQUE(user_id,applied_version)
);
CREATE FUNCTION identity.restoration_staff(actor UUID,sid UUID) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM identity.local_staff g JOIN identity.user_account u ON u.id=g.user_id JOIN identity.session s ON s.user_id=u.id JOIN identity.local_staff_session m ON m.session_id=s.id WHERE g.user_id=actor AND g.revoked_at IS NULL AND 'MODERATION'=ANY(g.capabilities) AND u.status='ACTIVE' AND u.email_verified_at IS NOT NULL AND s.id=sid AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND m.verified_until>clock_timestamp())
$$;
CREATE FUNCTION identity.guard_sanction_status_effect() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM moderation.sanction s JOIN identity.user_account u ON u.id=s.subject_user_id WHERE s.id=NEW.sanction_id AND s.subject_user_id=NEW.user_id AND s.state='ACTIVE' AND s.sanction_type IN('ACCOUNT_TEMP_SUSPENSION','ACCOUNT_PERMANENT_BAN') AND u.status=NEW.previous_status AND u.version=NEW.previous_version
 AND NEW.applied_status=CASE WHEN u.status='PERMANENTLY_BANNED' OR s.sanction_type='ACCOUNT_PERMANENT_BAN' THEN 'PERMANENTLY_BANNED' ELSE 'TEMPORARILY_SUSPENDED' END)
 THEN RAISE EXCEPTION 'Current sanction-owned Identity status source required' USING ERRCODE='P0048';END IF;RETURN NEW;
END $$;
CREATE TRIGGER guard_sanction_status_effect BEFORE INSERT ON identity.sanction_status_effect FOR EACH ROW EXECUTE FUNCTION identity.guard_sanction_status_effect();
CREATE TABLE identity.account_restoration_proposal (
 id UUID PRIMARY KEY,appeal_id UUID NOT NULL REFERENCES moderation.appeal(id),user_id UUID NOT NULL REFERENCES identity.user_account(id),source JSONB NOT NULL,source_hash TEXT NOT NULL CHECK(source_hash~'^[a-f0-9]{64}$'),reason TEXT NOT NULL CHECK(length(reason) BETWEEN 1 AND 4096),maker_id UUID NOT NULL REFERENCES identity.user_account(id),session_id UUID NOT NULL REFERENCES identity.session(id),created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE identity.account_restoration (
 proposal_id UUID PRIMARY KEY REFERENCES identity.account_restoration_proposal(id),user_id UUID NOT NULL REFERENCES identity.user_account(id),checker_id UUID NOT NULL REFERENCES identity.user_account(id),session_id UUID NOT NULL REFERENCES identity.session(id),restored_version BIGINT NOT NULL,receipt JSONB NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION identity.account_restoration_source(appeal_uuid UUID) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE a moderation.appeal%ROWTYPE;s moderation.sanction%ROWTYPE;u identity.user_account%ROWTYPE;last_restored BIGINT;effects JSONB;first_status TEXT;last_version BIGINT;broken BOOLEAN;
BEGIN
 SELECT * INTO a FROM moderation.appeal WHERE id=appeal_uuid;SELECT * INTO s FROM moderation.sanction WHERE id=a.sanction_id;
 SELECT * INTO u FROM identity.user_account WHERE id=s.subject_user_id FOR UPDATE;
 IF a.id IS NULL OR s.id IS NULL OR a.status<>'REVOKED' OR s.state<>'REVOKED' OR a.appellant_user_id IS DISTINCT FROM s.subject_user_id OR a.reviewed_by_id IS NULL OR a.reviewed_by_id=s.issued_by_id OR u.status NOT IN('TEMPORARILY_SUSPENDED','PERMANENTLY_BANNED') THEN RAISE EXCEPTION 'Resolved independent appeal required' USING ERRCODE='P0048';END IF;
 IF EXISTS(SELECT 1 FROM moderation.sanction WHERE subject_user_id=u.id AND sanction_type IN('ACCOUNT_TEMP_SUSPENSION','ACCOUNT_PERMANENT_BAN') AND state IN('ACTIVE','APPEALED','UPHELD','REDUCED') AND effective_from<=clock_timestamp() AND (expires_at IS NULL OR expires_at>clock_timestamp())) THEN RAISE EXCEPTION 'Other account restriction remains' USING ERRCODE='P0048';END IF;
 SELECT COALESCE(max(restored_version),0) INTO last_restored FROM identity.account_restoration WHERE user_id=u.id;
 SELECT jsonb_agg(jsonb_build_object('sanction_id',sanction_id,'previous_status',previous_status,'applied_status',applied_status,'previous_version',previous_version::text,'applied_version',applied_version::text) ORDER BY applied_version) INTO effects FROM identity.sanction_status_effect WHERE user_id=u.id AND previous_version>=last_restored;
 IF effects IS NULL OR jsonb_array_length(effects)>128 THEN RAISE EXCEPTION 'Recorded status provenance required' USING ERRCODE='P0048';END IF;
 first_status:=effects->0->>'previous_status';last_version:=(effects->(jsonb_array_length(effects)-1)->>'applied_version')::bigint;
 SELECT EXISTS(SELECT 1 FROM (SELECT previous_version,lag(applied_version) OVER(ORDER BY applied_version) prior FROM identity.sanction_status_effect WHERE user_id=u.id AND previous_version>=last_restored) x WHERE prior IS NOT NULL AND previous_version<>prior) INTO broken;
 IF first_status<>'ACTIVE' OR last_version<>u.version OR broken OR effects->(jsonb_array_length(effects)-1)->>'applied_status' IS DISTINCT FROM u.status THEN RAISE EXCEPTION 'Untracked or independent Identity restriction remains' USING ERRCODE='P0048';END IF;
 RETURN jsonb_build_object('appeal_id',a.id,'sanction_id',s.id,'user_id',u.id,'issuer_id',s.issued_by_id,'reviewer_id',a.reviewed_by_id,'account_status',u.status,'account_version',u.version::text,'effects',effects);
END $$;
CREATE FUNCTION identity.guard_restoration_proposal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE expected JSONB;BEGIN
 expected:=identity.account_restoration_source(NEW.appeal_id);
 IF NEW.user_id IS DISTINCT FROM (expected->>'user_id')::uuid OR NEW.source IS DISTINCT FROM expected OR NOT identity.restoration_staff(NEW.maker_id,NEW.session_id) OR NEW.maker_id IN((expected->>'user_id')::uuid,(expected->>'issuer_id')::uuid) THEN RAISE EXCEPTION 'Independent restoration maker required' USING ERRCODE='P0048';END IF;
 NEW.source_hash:=encode(public.digest(expected::text,'sha256'),'hex');RETURN NEW;
END $$;
CREATE TRIGGER guard_restoration_proposal BEFORE INSERT ON identity.account_restoration_proposal FOR EACH ROW EXECUTE FUNCTION identity.guard_restoration_proposal();
CREATE FUNCTION identity.guard_account_restoration() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p identity.account_restoration_proposal%ROWTYPE;expected JSONB;BEGIN
 SELECT * INTO p FROM identity.account_restoration_proposal WHERE id=NEW.proposal_id;expected:=identity.account_restoration_source(p.appeal_id);
 IF p.id IS NULL OR p.source IS DISTINCT FROM expected OR NEW.user_id IS DISTINCT FROM p.user_id OR NEW.checker_id=p.maker_id OR NEW.checker_id IN((expected->>'user_id')::uuid,(expected->>'issuer_id')::uuid) OR NOT identity.restoration_staff(NEW.checker_id,NEW.session_id) OR NOT identity.restoration_staff(p.maker_id,p.session_id) THEN RAISE EXCEPTION 'Independent current Identity approval required' USING ERRCODE='P0048';END IF;
 UPDATE identity.user_account SET status='ACTIVE',version=version+1 WHERE id=p.user_id RETURNING version INTO NEW.restored_version;
 UPDATE identity.session SET revoked_at=COALESCE(revoked_at,clock_timestamp()) WHERE user_id=p.user_id AND revoked_at IS NULL;
 NEW.receipt:=jsonb_build_object('proposal_id',p.id,'user_id',p.user_id,'status','ACTIVE','restored_version',NEW.restored_version::text);RETURN NEW;
END $$;
CREATE TRIGGER guard_account_restoration BEFORE INSERT ON identity.account_restoration FOR EACH ROW EXECUTE FUNCTION identity.guard_account_restoration();
DO $$ DECLARE name TEXT;BEGIN
 FOREACH name IN ARRAY ARRAY['sanction_status_effect','account_restoration_proposal','account_restoration'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_identity_restoration BEFORE UPDATE OR DELETE ON identity.%I FOR EACH ROW EXECUTE FUNCTION wallet.reject_ledger_mutation()',name);
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN EXECUTE format('GRANT SELECT,INSERT ON identity.%I TO tournament_runtime',name);END IF;
 END LOOP;
END $$;
