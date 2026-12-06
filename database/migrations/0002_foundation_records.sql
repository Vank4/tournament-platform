-- Infrastructure records only; no Wallet/Result state belongs here.
CREATE TABLE infra.outbox_event (
  event_id UUID PRIMARY KEY,
  event_type TEXT NOT NULL,
  event_version INTEGER NOT NULL CHECK (event_version > 0),
  aggregate_type TEXT NOT NULL,
  aggregate_id UUID NOT NULL,
  aggregate_version BIGINT NOT NULL CHECK (aggregate_version > 0),
  correlation_id UUID NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  payload JSONB NOT NULL,
  published_at TIMESTAMPTZ
);
CREATE INDEX outbox_pending ON infra.outbox_event (occurred_at, event_id) WHERE published_at IS NULL;
CREATE TABLE infra.processed_event (
  consumer TEXT NOT NULL,
  event_id UUID NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer, event_id)
);
CREATE TABLE infra.idempotency_record (
  actor_id UUID NOT NULL,
  command TEXT NOT NULL,
  key TEXT NOT NULL CHECK (length(key) BETWEEN 1 AND 128),
  request_hash TEXT NOT NULL,
  response_status INTEGER CHECK (response_status BETWEEN 100 AND 599),
  response_body JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_id, command, key),
  CHECK ((response_status IS NULL) = (response_body IS NULL))
);
CREATE TABLE audit.audit_log (
  id UUID PRIMARY KEY,
  actor_id UUID,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id UUID NOT NULL,
  correlation_id UUID NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB NOT NULL
);
-- No UPDATE/DELETE privileges on immutable audit records.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT USAGE ON SCHEMA infra, audit TO tournament_runtime;
    GRANT SELECT, INSERT ON infra.outbox_event, infra.idempotency_record TO tournament_runtime;
    GRANT UPDATE (published_at) ON infra.outbox_event TO tournament_runtime;
    GRANT UPDATE (response_status, response_body) ON infra.idempotency_record TO tournament_runtime;
    GRANT SELECT, INSERT ON infra.processed_event, audit.audit_log TO tournament_runtime;
  END IF;
END
$$;
