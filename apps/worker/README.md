# Worker

Worker xử lý tác vụ ngoài HTTP transaction: outbox delivery, registration deadlines, provisional-result finalization, integration retries, payout và reconciliation.

- `src/consumers/`: idempotent event consumers.
- `src/jobs/`: retryable background jobs.
- `src/schedulers/`: server-authoritative deadlines.
- `src/shared/`: worker bootstrap và cross-cutting infrastructure.

Job phải gọi application command/port và không sửa trực tiếp Wallet, Result hoặc Tournament state.

CCR-017 provides a tested trusted application command `RegistrationLifecycle.processDueAsSystem()` in the API owner module, processing each instance atomically with database deadlines. It is **not yet registered as an automatic job in this worker**. Legacy roster-copy/refund evaluation must not be used for canonical registration artifacts. Scheduler/transport integration and resource-authorized consumers remain a separate gate; see [local lifecycle](../../docs/security/local-registration-lifecycle.md).

OutboxRunner provides idle wait, bounded exponential backoff, in-memory counters and shutdown drain. OutboxLifecycleService starts only when OUTBOX_DISPATCHER is provided. Without a real transport it warns and stays disabled; no record is acknowledged by a placeholder. A transport must acknowledge durable delivery, use bounded timeouts and preserve event_id for consumer deduplication.

CCR-033/034/037 provides an explicit local runner `npm run run:local-reviewed-jobs -- --once` or `--watch`, hosted with API application services, separate from this worker's automatic startup. It discovers original-policy deadlines and invokes final-lock/readiness/absence notification commands, FINAL effects and provider delivery/receipt handlers with durable leases/fencing/retry. It refuses the persistent database and cannot pay money, auto-decide no-show or manufacture provider proof. Broader consumers and production worker registration remain pending. See [local result consumer](../../docs/security/local-reviewed-results.md).

