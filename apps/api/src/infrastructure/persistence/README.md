# Foundation persistence adapter

FoundationStore is instantiated with a dedicated runtime pg Pool. Application handlers pass the same transaction through module public ports to appendOutbox/appendAudit. No generic HTTP SetState/SetBalance endpoint is provided.

executeOnce scopes by authenticated actor + command + key. The caller computes a deterministic SHA-256 hash of the validated canonical command, including resource/version. Unique insert plus row lock serialize concurrent same-key requests. Work, outbox, audit and canonical successful public response commit together; failed work rolls back the reservation. Do not use this for token/credential responses or persist raw request bodies.

consumeOnce inserts ProcessedEvent in the same transaction as the application effect. Effects must be PostgreSQL transactional; provider/network calls require downstream outbox and provider idempotency.

dispatchOne selects one committed event with FOR UPDATE SKIP LOCKED, awaits publisher acknowledgement, then records published_at. It provides at-least-once delivery, not exactly-once transport. Publishers must have bounded timeouts and deduplicate by event_id. Worker loop/backoff/counters exist, but real transport wiring and external metrics export remain pending; the adapter is not currently registered with HTTP business commands.

As of Backend v2.2, failed delivery commits attempts, next_attempt_at and a sanitized failure code before throwing to the loop. Default maxAttempts=5, exponential 1s base capped at 300s. At threshold, dead_lettered_at is set and the row is no longer claimed. Payload stays immutable. Attention/requeue and batch processing are not implemented; Production retry policy requires review. Crash before metadata commit can redeliver, so consumer deduplication remains mandatory.

No automatic retry of ambiguous COMMIT is attempted; retry with the same idempotency key. Consumer names must be stable/versioned. Metadata/payload/response must be allowlisted by the caller: generic infrastructure cannot establish authorization or safely classify arbitrary data as non-sensitive.
