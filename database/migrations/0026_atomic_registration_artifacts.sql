-- CCR-016 staged artifacts; does not enable HTTP create/join.
ALTER TABLE team.tournament_team ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0);
ALTER TABLE team.tournament_team DROP CONSTRAINT tournament_team_member_count_check;
ALTER TABLE team.tournament_team ADD CHECK(member_count>=0 AND member_count<=max_members);
CREATE UNIQUE INDEX tournament_team_casefold_name ON team.tournament_team(queue_id,lower(name));
ALTER TABLE team.tournament_team_member ADD UNIQUE(id,user_id,queue_id);
ALTER TABLE game.game_account ADD UNIQUE(id,user_id,game_id,server,uid);
ALTER TABLE operation.schedule_commitment ADD UNIQUE(id,user_id);
ALTER TABLE wallet.participation_hold ADD UNIQUE(id,user_id,queue_id);
ALTER TABLE tournament.registration_terms ADD UNIQUE(id,queue_id,terms_hash);
CREATE TABLE tournament.registration_identity_snapshot (
 id UUID PRIMARY KEY, member_id UUID NOT NULL UNIQUE REFERENCES team.tournament_team_member(id),
 user_id UUID NOT NULL REFERENCES identity.user_account(id), queue_id UUID NOT NULL REFERENCES tournament.queue(id),
 terms_snapshot_id UUID NOT NULL REFERENCES tournament.registration_terms(id),
 schedule_commitment_id UUID NOT NULL UNIQUE REFERENCES operation.schedule_commitment(id),
 hold_id UUID UNIQUE REFERENCES wallet.participation_hold(id),
 game_id UUID NOT NULL REFERENCES game.game(id), server TEXT NOT NULL, uid TEXT NOT NULL,
 identity JSONB NOT NULL CHECK(jsonb_typeof(identity)='object'),
 terms_hash TEXT GENERATED ALWAYS AS (identity->>'terms_hash') STORED NOT NULL,
 game_account_id UUID GENERATED ALWAYS AS ((identity->>'game_account_id')::uuid) STORED NOT NULL,
 captured_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(id,user_id,queue_id,game_id,server,uid),
 FOREIGN KEY(member_id,user_id,queue_id) REFERENCES team.tournament_team_member(id,user_id,queue_id),
 FOREIGN KEY(game_account_id,user_id,game_id,server,uid) REFERENCES game.game_account(id,user_id,game_id,server,uid),
 FOREIGN KEY(schedule_commitment_id,user_id) REFERENCES operation.schedule_commitment(id,user_id),
 FOREIGN KEY(hold_id,user_id,queue_id) REFERENCES wallet.participation_hold(id,user_id,queue_id),
 FOREIGN KEY(terms_snapshot_id,queue_id,terms_hash) REFERENCES tournament.registration_terms(id,queue_id,terms_hash),
 CHECK((identity->>'user_id') IS NOT DISTINCT FROM user_id::text AND
       (identity->>'game_id') IS NOT DISTINCT FROM game_id::text AND
       (identity->>'terms_snapshot_id') IS NOT DISTINCT FROM terms_snapshot_id::text AND
       (identity->>'server') IS NOT DISTINCT FROM server AND (identity->>'uid') IS NOT DISTINCT FROM uid)
);
CREATE TRIGGER immutable_registration_identity BEFORE UPDATE OR DELETE ON tournament.registration_identity_snapshot
 FOR EACH ROW EXECUTE FUNCTION tournament.reject_registration_terms_change();
CREATE TABLE team.registration_reservation (
 snapshot_id UUID PRIMARY KEY, user_id UUID NOT NULL, queue_id UUID NOT NULL,
 game_id UUID NOT NULL, server TEXT NOT NULL, uid TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(state IN ('ACTIVE','RELEASED')),
 FOREIGN KEY(snapshot_id,user_id,queue_id,game_id,server,uid)
  REFERENCES tournament.registration_identity_snapshot(id,user_id,queue_id,game_id,server,uid)
);
CREATE UNIQUE INDEX one_active_registration_identity ON team.registration_reservation(queue_id,game_id,server,uid) WHERE state='ACTIVE';
CREATE UNIQUE INDEX one_active_registration_actor ON team.registration_reservation(queue_id,user_id) WHERE state='ACTIVE';
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
 GRANT SELECT,INSERT ON tournament.registration_identity_snapshot,team.registration_reservation TO tournament_runtime;
 GRANT UPDATE(state) ON team.registration_reservation TO tournament_runtime;
END IF; END $$;
