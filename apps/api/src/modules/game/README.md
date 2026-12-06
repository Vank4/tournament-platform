# Local GameAccount slice — CCR-009

Scope: VSL-01 UID ownership, not full game configuration/verification or VSL-02. [Draft contract](../../../../../docs/api/proposals/CCR-009-local-game-accounts.md), [OpenAPI](../../../../../docs/api/proposals/local-game-accounts.yaml).

- Domain validates bounded UID primitives and normalized IGN. Application commands depend only on repository/effects/Clock/Id ports, no framework or vendor SDK.
- Infrastructure uses Identity public session/active/rules boundary; no direct Identity table query. Idempotency/audit/account write reuse one transaction. Database unique tuple `(game_id,server,uid)` and immutable identity enforce no account takeover, even with racing actors.
- Mutation receipt excludes UID/IGN; authenticated list contains private current details for the actor only. Generic records never contain those private fields. New key + existing UID conflicts; exact key replay returns original receipt after rechecking status/current rules.
- Migration 0009 seeds nothing. Runtime cannot change catalog/policy/owner/UID or delete accounts. A narrow search-path-hardened definer function locks catalog without granting runtime config UPDATE; policy insert locks the same parent so current-policy lookup is serialized with configuration changes.
- Every account remains UNVERIFIED. Real provider/manual verification, game-specific ownership limits, game/mode catalog Admin APIs, immutable tournament snapshots and fake wallet remain pending. No unapproved business event is activated.
