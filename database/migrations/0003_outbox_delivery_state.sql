ALTER TABLE infra.outbox_event
  ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  ADD COLUMN next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN dead_lettered_at TIMESTAMPTZ,
  ADD COLUMN last_error_code TEXT;
CREATE INDEX outbox_due ON infra.outbox_event (next_attempt_at, occurred_at, event_id)
  WHERE published_at IS NULL AND dead_lettered_at IS NULL;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT UPDATE (attempts, next_attempt_at, dead_lettered_at, last_error_code)
      ON infra.outbox_event TO tournament_runtime;
  END IF;
END
$$;
