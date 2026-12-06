-- Read-only migration metadata lets runtime verify schema readiness.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT SELECT ON infra.schema_migrations TO tournament_runtime;
  END IF;
END
$$;
