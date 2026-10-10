# Worker

Worker xử lý tác vụ ngoài HTTP transaction: outbox delivery, registration deadlines, provisional-result finalization, integration retries, payout và reconciliation.

- `src/consumers/`: idempotent event consumers.
- `src/jobs/`: retryable background jobs.
- `src/schedulers/`: server-authoritative deadlines.
- `src/shared/`: worker bootstrap và cross-cutting infrastructure.

Job phải gọi application command/port và không sửa trực tiếp Wallet, Result hoặc Tournament state.

