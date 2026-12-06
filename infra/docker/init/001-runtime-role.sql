-- Local-only credentials. Production roles/secrets are provisioned separately.
-- Runs only when Docker initializes a NEW PostgreSQL data volume.
CREATE ROLE tournament_runtime LOGIN PASSWORD 'local-runtime-only'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT CONNECT ON DATABASE tournament TO tournament_runtime;
