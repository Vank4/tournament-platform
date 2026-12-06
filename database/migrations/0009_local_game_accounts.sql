-- No game/publisher/identifier policy or account seed. Catalog must be reviewed.
CREATE TABLE game.game (
  id UUID PRIMARY KEY,
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9_]{1,64}$'),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 128),
  enabled BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE game.server_identifier_policy (
  game_id UUID NOT NULL REFERENCES game.game(id),
  server TEXT NOT NULL CHECK (server ~ '^[A-Za-z0-9_-]{1,64}$'),
  policy_version TEXT NOT NULL CHECK (length(policy_version) BETWEEN 1 AND 128),
  identifier_kind TEXT NOT NULL CHECK (identifier_kind IN ('DECIMAL','ASCII_TOKEN')),
  effective_from TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (game_id,server,policy_version),
  UNIQUE (game_id,server,effective_from)
);
CREATE FUNCTION game.reject_identifier_policy_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Identifier policies are immutable'; END $$;
CREATE TRIGGER immutable_identifier_policy BEFORE UPDATE OR DELETE ON game.server_identifier_policy
  FOR EACH ROW EXECUTE FUNCTION game.reject_identifier_policy_change();
-- Narrow definer function locks catalog without granting runtime config UPDATE.
CREATE FUNCTION game.lock_enabled_game(game_uuid UUID) RETURNS BOOLEAN
  LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT COALESCE((SELECT enabled FROM game.game WHERE id=game_uuid FOR SHARE),false)
$$;
REVOKE ALL ON FUNCTION game.lock_enabled_game(UUID) FROM PUBLIC;
CREATE FUNCTION game.lock_policy_catalog() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM id FROM game.game WHERE id=NEW.game_id FOR UPDATE;
  RETURN NEW;
END $$;
CREATE TRIGGER lock_policy_catalog BEFORE INSERT ON game.server_identifier_policy
  FOR EACH ROW EXECUTE FUNCTION game.lock_policy_catalog();
CREATE TABLE game.game_account (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES identity.user_account(id),
  game_id UUID NOT NULL,
  server TEXT NOT NULL,
  uid TEXT NOT NULL CHECK (uid ~ '^[A-Za-z0-9_-]{1,128}$'),
  ign TEXT NOT NULL CHECK (length(ign) BETWEEN 1 AND 64 AND octet_length(ign)<=256 AND ign=normalize(ign,NFC) AND ign=btrim(ign) AND ign !~ '[[:cntrl:]]'),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision>0),
  identifier_policy_version TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  UNIQUE (game_id,server,uid),
  FOREIGN KEY (game_id,server,identifier_policy_version)
    REFERENCES game.server_identifier_policy(game_id,server,policy_version)
);
CREATE INDEX game_account_owner_idx ON game.game_account(user_id,created_at,id);
CREATE FUNCTION game.guard_game_account_identity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE policy_kind TEXT;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF (NEW.id,NEW.user_id,NEW.game_id,NEW.server,NEW.uid,NEW.identifier_policy_version,NEW.created_at)
      IS DISTINCT FROM (OLD.id,OLD.user_id,OLD.game_id,OLD.server,OLD.uid,OLD.identifier_policy_version,OLD.created_at)
      THEN RAISE EXCEPTION 'Game account ownership and identity are immutable'; END IF;
    IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Invalid game account revision'; END IF;
  ELSE
    SELECT identifier_kind INTO policy_kind FROM game.server_identifier_policy
      WHERE game_id=NEW.game_id AND server=NEW.server AND policy_version=NEW.identifier_policy_version;
    IF policy_kind IS NULL OR (policy_kind='DECIMAL' AND NEW.uid !~ '^[0-9]{1,32}$')
      OR (policy_kind='ASCII_TOKEN' AND NEW.uid !~ '^[A-Za-z0-9_-]{1,128}$')
      THEN RAISE EXCEPTION 'Invalid game identity for identifier policy'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_game_account_identity BEFORE INSERT OR UPDATE ON game.game_account
  FOR EACH ROW EXECUTE FUNCTION game.guard_game_account_identity();
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
    GRANT USAGE ON SCHEMA game TO tournament_runtime;
    GRANT SELECT ON game.game,game.server_identifier_policy,game.game_account TO tournament_runtime;
    GRANT EXECUTE ON FUNCTION game.lock_enabled_game(UUID) TO tournament_runtime;
    GRANT INSERT ON game.game_account TO tournament_runtime;
    GRANT UPDATE (ign,revision,updated_at) ON game.game_account TO tournament_runtime;
  END IF;
END $$;
