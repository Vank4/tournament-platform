# CCR-034 — local durable result consumer

Status: draft/local implementation. No public business API, new event, provider activation or financial authority.

The explicit local runner processes the existing `FINAL_RESULT_EFFECTS` command through `FinalResultEffectsService`, and notification jobs through `ProviderDeliveryService`. Workers claim only command types for which they have a handler. Unsupported work stays pending for its owner rather than becoming falsely blocked or consuming retry attempts.

The existing durable queue retains database leases, fencing, bounded retry and dead-letter states. A crash after business commit but before acknowledgement replays the source-bound idempotent application command. No direct canonical table mutation occurs in the runner. Missing PUSH configuration remains a genuine blocked notification job.

`npm run run:local-reviewed-jobs -- --once` or `--watch` requires development/test mode, local Auth and an explicit loopback `*_test` database using `tournament_runtime`. Watch polls every second and stops on Ctrl+C. CCR-037 subsequently adds bounded owner-source deadline discovery/commands to this runner. It still does not enable registration admission, financial payouts or automatic no-show decisions. Production scheduling and operational rollout remain pending.
