# CCR-037 — Source-derived durable tournament deadlines

Draft/local. Extend the existing durable queue with FINAL_LOCK_DEADLINE, READINESS_DEADLINE and ABSENCE_DEADLINE. Only original reviewed registration terms and immutable owner windows determine due time and reminder offsets; SQL guards rederive them. No caller deadline, automatic staff approval, ready-as-attendance, PLAYER_FAULT or penalty decision. No new HTTP route or public business event.

Bounded source discovery adds missing due jobs. Identity/instance locks and existing idempotent owner application commands perform effects. A crash before queue acknowledgement replays safely. Cancelled/completed source is skipped or a terminal no-op; expired grace does not authorize no-show. No provider creates successful PUSH merely because a job ran.

The explicit local test runner discovers due sources and dispatches these commands alongside the existing result/notification consumers. Queue leases, retry, fencing and dead-letter behavior are unchanged. Production worker deployment, external push and operational migration/backup remain separate rollout gates.
