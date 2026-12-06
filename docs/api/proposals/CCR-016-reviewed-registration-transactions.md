# CCR-016 — Reviewed policy publication and staged registration transactions

Status: draft-local, System/Backend v2.5; extends CCR-015. No production approval, persistent migration, provider or admission gate change.

## Policy review contract

New local admin operations (Bearer, verified ACTIVE staff, fresh MFA, strict body/query, Idempotency-Key, no-store, Audit):

- GET `/admin/tournaments/registration-policies/{id}`: same two capabilities/fresh MFA, full private material + receipt/status for real review; no approval mutation. [Machine-readable local contract](local-reviewed-registration.yaml).

- POST `/admin/tournaments/registration-policies`: FINANCE + TOURNAMENT_OPERATIONS. Body `{queue_id, legal_document_id, legal_content, game_mode_rule_version, server, required_verification, verification_policy_version, pricing_policy_version, scheduling, no_show, rules}`. `scheduling` has `policy_version,duration_mode,player_busy_from,player_busy_until`; `no_show` has `policy_version,disclosure,refund_content,appeal_content,excused_system_game_fault_content,unpaid_restriction_content`; `rules` has `{rule_type,version,content_hash}`. Source values are reviewed policy authoring, not Player claims. Server derives pricing/capacity, identifiers, opens/lock/start and penalty amounts from locked owner configuration. Never fetch arbitrary URLs. Revision allocated under queue lock. Immutable candidate receipt `{id,queue_id,config_revision,source_hash}`.
- POST `/admin/tournaments/registration-policies/{id}/approve`: same two capabilities/MFA, **different reviewer from author**. Body `{source_hash,reason}`. Recheck current canonical configuration and reviewed material before inserting immutable approval. Receipt `{id,queue_id,config_revision,source_hash,approved:true}`. Self-approval is forbidden. This records an explicit staff review, not external legal/provider certification.
- POST `/admin/compliance/queue-terms`: CCR-015 strict `{queue_id,expected_config_revision,legal_document_id,legal_content_hash}`; both capabilities/MFA/key. Latest candidate must be approved; recheck locked configuration/Game source and immutable legal content hash. Build complete document, validate/hash and INSERT once with policy provenance + Audit. Same material returns original snapshot, different material conflicts. No publication after final lock or registration/commitments; no overwrite.

HTTP 400 malformed input; 401/403 authority/MFA/self-review; 404 unknown resource; 409 revision/hash/config/material/key conflict; 422 missing reviewed source/closed registration. Body/meta/error envelopes follow existing local conventions. Append-only candidates/approvals/legal documents; no seeds, no approval through a boolean sent by Player. New API remains draft-local, not published business OpenAPI.

## Staged admission/recovery

Canonical application commands are internal until CCR-015 exit gates pass. HTTP create/join remains **REGISTRATION_CONTRACT_NOT_READY**, with no environment/test bypass. Real-session application tests may call those commands directly; this does not open HTTP admission.

Owner ports share one caller transaction: Identity sorted actor/member locks and current global rules; Tournament instance -> queue/config -> deterministic Team lock/recheck member set; Game owner scope/current account or immutable existing identity; Operations Player commitment; Wallet exact sandbox hold/release; immutable identity snapshot and active UID reservation; receipt/Audit/outbox. No cross-owner SQL in orchestration. DB exclusion and uniqueness remain final race guards. Member-set change/deadlock rolls back; caller retries the whole authorized command within a bounded limit. Old unknown workload denies.

First registration captures account/revision, terms, schedule and optional hold reference. Later IGN/revision changes do not rewrite or invalidate historical identity by themselves; disabled game/identifier/provider policy still requires validation. All current ACTIVE teammates must remain eligible and have matching immutable registration/acceptance/hold/commitment facts before READY. No default GameAccount, fake provider or inferred approval.

Withdrawal is ownership/session-bound and before canonical final lock, independent of new rule acceptance/current GameAccount. Release Wallet hold, active UID reservation and Player commitment atomically with membership, captain/capacity/readiness updates, Audit and idempotency. Legacy membership missing canonical refs fails closed for explicit support reconciliation, never guesses amounts or invents snapshots. No early-elimination release. Banned/revoked session recovery remains a separate audited staff workflow.

Fee 0 produces no journal/hold. Fee >0 moves AVAILABLE -> HELD via Wallet-owned balanced journal. Release reverses HELD -> AVAILABLE once. Receipt/audit/events exclude password/UID/IGN/legal text. Password is hashed separately and included in command fingerprint only; never stored in generic receipt.

Final-lock/cancellation/completion, unpaid-obligation canonical integration, FILL_FIRST publication, event registry approval and full HTTP admission rollout remain explicit exit gates; staging the transaction kernel must not silently enable them.

## Implementation evidence — 21/10/2026

Additive migrations 0025/0026, reviewed admin source/publication API, canonical application transaction kernel and HTTP withdrawal are implemented. Legacy cross-owner withdrawal and Compliance-owned publisher stub were removed; HTTP create/join gate is unchanged. Snapshot composite FKs bind exact owner/member/account/terms/commitment/hold; runtime publication trigger requires independent approved provenance. No persistent migration or staff/policy/provider seed.

204 default Node tests pass; workspace typecheck/API build/lint pass. Isolated PG18/HTTP/Redis: CCR-016 **25/25 subcases** (26 TAP incl parent); Foundation/Operator, audit21/21, assignment28/28, CCR-01415/15 and CCR-01516/16 regressions pass. Application create/join tests use real session/DB/Redis with no provider/eligibility bypass but are not HTTP rollout certification. [Commands, scope and remaining gates](../../security/local-reviewed-registration.md).
