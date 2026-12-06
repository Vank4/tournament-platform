# Backoffice query integration — 29/10/2026

[CCR-030](../api/proposals/CCR-030-backoffice-query-gaps.md) implements the **ten GET routes** in the eight handover groups. These are local experimental APIs backed by PostgreSQL. Frontend wiring remains the frontend developer's responsibility. All paths below are relative to `http://127.0.0.1:3000/api/v1`.

| Group | GET route | Authorization |
| --- | --- | --- |
| 01 | `/admin/tournaments/instances` | TOURNAMENT_OPERATIONS + staff MFA |
| 02 | `/admin/finance/ledger-entries` | FINANCE + staff MFA |
| 03 | `/admin/operators` | OPERATOR_ASSIGNMENT + staff MFA |
| 04 | `/admin/dashboard/overview-metrics` | TOURNAMENT_OPERATIONS + FINANCE + MODERATION + staff MFA |
| 05 | `/operator/me/overview-kpis` | Verified active account, active Operator profile, no blocking Operator sanction |
| 05 | `/operator/me/attention-queue` | Same; data limited to current ACTIVE assignments |
| 06 | `/tournaments/instances/{id}/checkin-status` | Current ACTIVE assigned Operator; original attendance policy required |
| 07 | `/operator/me/assignments` | Verified active Operator; token subject only |
| 07 | `/operator/open-shifts` | Verified active Operator; candidates only, no eligibility grant |
| 08 | `/tournaments/matches/{id}/br-placements` | Current active assigned Operator or TOURNAMENT_OPERATIONS staff MFA |

## Requests and response handling

Use the shared generated SDK; it adds `/api/v1` and the Bearer header. Do not supply `user_id`, role, capability, server time or a substitute Operator ID. Lists support `page` (default 1, max 100000) and `limit` (default 20; ledger 50; max 100). Non-list queries reject all query parameters. Empty lists are successful real responses, not a reason to replace them with demo data.

```typescript
import {createTournamentClient} from '@tournament/api-contracts';

const api = createTournamentClient({
  baseUrl: 'http://127.0.0.1:3000/api/v1',
  getAccessToken: () => accessToken,
});
const result = await api.GET('/admin/tournaments/instances', {
  params: {query: {status: 'PENDING_ADMIN_APPROVAL', page: 1, limit: 20}},
});
if (result.error) {
  // Render the canonical error; do not show a mock success.
} else {
  const {items, total, page, limit} = result.data.data;
}
```

Responses use `{success, data, meta}`. Lists return `data.items`, `total` (decimal string), `page`, `limit`. These are live paginated views, not snapshot exports. All private responses are `Cache-Control: no-store`. A removed assignment, suspended profile, expired session/MFA or revoked staff grant is rechecked on the next request. Rate limiting returns 429; retain the last valid view and back off instead of retrying rapidly.

## Important differences from the illustrative handover

- **Instances:** canonical status is `PENDING_ADMIN_APPROVAL`; `READY_FOR_APPROVAL` is accepted as a filter alias, never emitted. `status=ALL` returns all canonical statuses. `game`, `gameModeId`, `slotTime`, `rosterLockDeadline`, `capacityTeams`, `readyTeams`, `formingTeams`, `operators[]` and `totalEscrowHeld` come from their owning modules. No default 100% Operator reliability.
- **Ledger:** exact committed journals, ordered debit/credit lines, account IDs/buckets and decimal-string amounts. `referenceType` filters actual `ledger_transaction.purpose`, e.g. `TOURNAMENT_CAPTURE` or `TOURNAMENT_SETTLEMENT`. `businessReference` and `requestHash` are original stored journal fields; requestHash is not a blockchain transaction hash. No synthetic transaction status, description or tournament attribution.
- **Operator directory:** canonical tiers are PROBATION/QUALIFIED/TRUSTED. Ratings count PUBLISHED reviews only. Certifications identify game/mode; they are not a fresh eligibility promise. Unmeasured reliability is null. No email, payout address, KYC document or MFA secret.
- **Dashboard:** activePlayers counts distinct roster users in APPROVED/ROSTER_LOCKED/IN_PROGRESS instances, not online presence. Game allocation counts active instances and truncates percentages to two decimals. Historical engagement and SLA arrays are empty with explicit `unavailableMetrics`; frontend should show “Chưa có dữ liệu đo”.
- **Operator KPI:** `activeShiftsToday` counts ACTIVE assigned instances starting today in Asia/Ho_Chi_Minh. Commission aggregates distinguish LEGACY, REVIEWED_SETTLEMENT and EXCEPTION_SETTLEMENT, and paid versus unpaid source states. `remunerationTrend` now contains seven Vietnam dates × three labelled sources, with decimal-string paid V amounts from actual payment facts. Zero means no recorded payment that day. It does not represent a VND payout. SLA stays null/unavailable.
- **Check-in:** `teams[]` groups captured members with name, UID, role, `isCheckedIn` and nullable `checkinTime`. `items[]` retains attendance phase/contact timestamps, excluding private contact notes. Only immutable individual attendance facts count; team-level legacy check-in/readiness is not evidence of attendance. `no_show_authorized` stays false.
- **Open shifts:** only APPROVED instances with an assignment scope and no reserved assignment. Bounded candidate scan returns 503 if more than 1000 candidates require a future indexed discovery projection. `eligibilityVerified=false`, `canAccept=false`; accepting a shift remains a separate authoritative mutation.
- **BR:** response is a union. Legacy matches retain null breakdown, `scoringReady=false`, `canSubmit=false`. New matches with an approved original `battle_royale` policy expose scored revisions and capabilities; draft, submit, independent review and FINAL now have separate commands in CCR-031. Branch on `scoringReady`; never invent kills or policy defaults. [Result integration and local consumer](../security/local-reviewed-results.md).

## Local commands

```powershell
npm.cmd run api:generate
npm.cmd run api:check
npm.cmd run api:docs
npm.cmd run dev:api
```

Run long-lived commands in separate terminals. Swagger is at `http://127.0.0.1:3300`; it is read-only. The handover's `codegen:contracts` and `build:contracts` scripts do not exist. This slice adds no migration and does not migrate the persistent `tournament` database or open registration/PUSH/payout gates.

Validation: 315 Node tests, generated-contract drift/lint, workspace typecheck and API build passed. Real PostgreSQL 18 disposable integration passed Foundation and all 95 reviewed-registration subcases, including the new queries, capability/MFA checks, revoked assignments, decimal journal reconciliation and individual check-in board. This is local verification, not production rollout approval.
