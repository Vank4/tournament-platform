# Individual attendance & contact — local backend

Baseline v2.5 · [CCR-022](../api/proposals/CCR-022-attendance.md) · [OpenAPI](../api/proposals/local-attendance.json). Experimental local implementation, not production approval. Does not open HTTP create/join or real-money/provider capabilities.

## Original policy, not live Operator input

Admin authors optional `attendance_policy` when creating a registration policy, using the existing FINANCE + TOURNAMENT_OPERATIONS + fresh MFA maker/checker workflow. Independent reviewer approval precedes publication and exact Player acceptance. Fields:

```json
{
  "policy_version": "attendance-v1",
  "opens_at": "2026-11-01T11:30:00.000Z",
  "closes_at": "2026-11-01T12:00:00.000Z",
  "grace_seconds": 180,
  "required_contact_attempts": 3,
  "contact_interval_seconds": 30
}
```

Illustration only, not a production policy/default. Opens >= original final lock; closes <= original starts_at; grace ends <= original player_busy_until. Grace 1..3600 seconds and >= twice contact interval (1..600 seconds). All UTC timestamps canonical ISO. Final-lock copies exact reviewed material into immutable attendance window in the roster transaction. Old terms without attendance remain blocked; never retrofit an accepted policy or extend grace manually.

## HTTP / frontend integration

All routes use `/api/v1`, Bearer session, strict bodies/no query overrides, no-store and actor/IP limits. Mutations require Idempotency-Key. Use the [shared SDK and quickstart](../frontend/quickstart.md); types are generated from the local contract, not hand-written frontend eligibility.

| Route | Authority / behavior |
| --- | --- |
| GET `/tournaments/instances/{id}/attendance` | Only own canonical roster; original policy/window, derived phase, own immutable check-in receipt. Foreign/unknown membership returns 404. |
| POST `/tournaments/instances/{id}/attendance/check-in` | Exactly `{}`; verified ACTIVE self only. No Captain proxy, client actor/time/roster, rule reacceptance or debt payment requirement. |
| GET `/operator/tournaments/instances/{id}/attendance` | Current ACTIVE assigned unsanctioned Operator/profile only. Redacted roster/entry IDs, check-in/contact metadata; no notes/UID/email/user ID. |
| POST `/operator/tournaments/instances/{id}/attendance/contacts` | Current assigned Operator, original grace/spacing/count, private manual evidence; no fault/money/extension input. |

Contact body:

```json
{
  "roster_member_id": "12345678-1234-4234-8234-123456789012",
  "expected_attempts": 0,
  "channel": "IN_APP",
  "outcome": "NO_RESPONSE",
  "evidence_note": "Manual observation relevant to this contact attempt"
}
```

`expected_attempts`: 0..2 CAS; channels IN_APP/PHONE/OTHER; outcomes NO_RESPONSE/REACHED/DELIVERY_FAILED. Evidence is a bounded single-line private note, not an arbitrary URL, attachment, provider verification or proof of actual notification delivery. It remains append-only private storage; no raw note in Audit/outbox/idempotent receipt or board. Evidence review/access API belongs to the upcoming adjudication slice; this board exposes metadata only. Do not enter credentials, tokens or unrelated personal information.

## Clock and concurrency

- Attendance is **tournament-level self check-in**, not Match ready, game-client presence, roster eligibility re-certification or permission to start. Readiness response is irrelevant: NO_RESPONSE/ISSUE can still check in.
- Original opens_at inclusive → closes_at exclusive: ON_TIME. Closes_at inclusive → grace end exclusive: DURING_GRACE. Server/DB timestamps only; SQL insert guards recheck after contention.
- Contact only for still-missing canonical members during grace, max three, spaced by original interval. Reached/failed contact alone is not responsibility. After grace, missing derives GRACE_EXPIRED, never NO_SHOW.
- Sorted Operator + subject Identity locks → instance → current assignment/profile read locks serialize mutations with check-in, account/sanction changes, assignment removal and cancellation. All authorization rechecked before replay. Per-member attendance unique; per-member contact sequence unique. History immutable.
- Check-in fact/contact, redacted Audit/outbox and idempotent receipt share one transaction. Audit/outbox failure leaves no fact/key effect. Same-key replay does not assert present authority or extend time; different-key repeat returns the historical existing check-in without a second event. A cancelled instance accepts no **new** check-in, though an earlier fact remains readable/replayable.
- Existing mutable legacy `checked_in_at` is not populated as a compatibility shortcut; canonical consumers must read the new owner facts. Legacy check-in stays blocked for reviewed instances.

## Verification and rollout limits

Migration `0031_reviewed_attendance.sql` is for isolated test first. Never run test flags against persistent `tournament`; runner provisions a temporary PostgreSQL cluster/database `tournament_test` on 55432 and stops it in `finally`:

```powershell
$env:RUN_LOCAL_REVIEWED_REGISTRATION = '1'
& scripts/test-isolated-postgres.ps1
```

Uses local Redis and real authenticated runtime sessions. Integration fixtures create test-only policy/assignments, not production eligibility grants. Tests cover source review/snapshot, initialization rollback, self-only/check-in retry, Audit/outbox rollback, grace, Readiness independence, private evidence, CAS/interval/count, contact vs check-in concurrency, removed Operator, terminal states and old policy gate.

No automatic scheduler, critical-alert delivery, provider-verified contact, Match check-in, no-show/fault adjudication, forfeit/walkover, additional penalty/debt/refund settlement or registration rollout is certified here. **Next:** original-policy notification evidence and explicit PLAYER_FAULT / EXCUSED / SYSTEM_FAULT / GAME_PROVIDER_FAULT / UNRESOLVED decision guards; only then no-show settlement with exactly-once proof.
