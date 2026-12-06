# Assignment hardening và đối chiếu code với v2.5 — 20/10/2026

> Snapshot lịch sử. Các P0 admin/provider được xử lý thêm ngày 21/10: [CCR-014 và bằng chứng](../api/proposals/CCR-014-privileged-admin-provider-boundary.md). Các luồng thiếu nguồn chuẩn/provider được khóa, không phải đã hoàn thiện; xem [tiến độ hiện hành](../backend-progress.md).

## Kết luận và phạm vi

Đã hoàn thiện phần **local authorization/eligibility cho admin assignment và completion** của CCR-013, kèm kiểm thử hợp lệ, bị từ chối, concurrency và rollback. Không đồng nghĩa hoàn thiện toàn bộ Operator lifecycle hoặc backend v2.5. **Chưa rollout vào database `tournament`**; không bật verification provider, tài chính thật hoặc cấp quyền user thực.

Nguồn: [System v2.5 §10, §28–35](../Tournament_Platform_System_Specification_v2.5.md), [Backend v2.5 §13, §24, §34–35, §46–48](../Dev_Backend_Work_Package_v2.5.md), [ghi chú baseline](2026-10-20-v2.5-baseline.md). Thay đổi contract vẫn [draft-local CCR-013](../api/proposals/CCR-013-assignment-hardening.md), chưa thay thế OpenAPI/Event Registry đã publish.

## Những điểm đã đóng trong slice local

- Identity staff capability riêng + MFA session-bound, không kế thừa Rules Admin/reviewer, không self-assignment hoặc nhận client role/verification claims.
- Account/rules/application/profile/qualification/reliability/verification/sanction/availability/busy-window/participation guards được kiểm tra trước tạo assignment.
- Public owner ports thay cross-domain SQL trong assignment; legacy roster/assignment không có commitment bị từ chối để đối soát, không suy rằng user rảnh.
- One reserved/live primary, unified schedule exclusion, sorted identity locks và instance lock; idempotency cùng transaction với effects.
- Replay vẫn kiểm tra staff/session; replay assignment trả original receipt, không chạy lại eligibility mutation hoặc tạo bản phân công mới.
- Completion yêu cầu ACTIVE + tournament COMPLETED; một reliability fact, audit, revision và release commitment; audit lỗi rollback cả state/key/effects.
- Hardcoded legacy reputation `v1` không đủ làm assignment evidence. Legacy review recalculation chỉ cập nhật projection `v1`, không ghi đè reviewed snapshot của policy khác. Reviewed evaluator/publication còn là release gate.
- Tool enroll/replace/revoke staff tương tác, confirm/TOTP, xóa proof khi thay quyền/revoke, không restore grant đã thu hồi hoặc seed user/configuration.
- Create/join registration thiếu explicit GameAccount/terms contract **bị khóa trước giữ V** bằng `REGISTRATION_CONTRACT_NOT_READY`. Đây là fail-closed gate, không phải hoàn thiện đăng ký.

Code chính: [assignment service](../../apps/api/src/modules/operation/infrastructure/local-assignment-service.ts), [Identity staff](../../apps/api/src/modules/identity/infrastructure/local-staff-access.ts), [Tournament query port](../../apps/api/src/modules/tournament/application/operator-tournament-port.ts), [registration gate](../../apps/api/src/modules/tournament/application/registration-prerequisites.ts), [staff CLI](../../scripts/manage-local-staff.mts), [OpenAPI draft](../api/proposals/local-assignment-hardening.yaml).

## Bằng chứng kiểm thử

Các kết quả dưới đây thuộc lượt hardening này; không dùng số liệu lịch sử làm kết quả mới:

| Kiểm tra | Kết quả/phạm vi |
| --- | --- |
| `npm test` toàn workspace | 136 Node tests: 112 API, 12 contracts, 5 migration runner, 5 Worker, 2 Realtime; không skip |
| Typecheck toàn workspace + API build | Đạt |
| OpenAPI lint | Đạt; 3 warning example server ở bootstrap/INT cũ, không có lint error |
| Foundation PostgreSQL integration | Đạt; áp toàn bộ migration repository, runtime privileges/concurrency/rollback/outbox/dedup |
| Operator onboarding/qualification PG/HTTP | Đạt, gồm CLI reviewer và fail-closed verification; không thay provider thật |
| Audit slices 0014–0020 | 21/21 subcases đạt, thay cho kết quả 19 lỗi tại audit lịch sử |
| Assignment PG/HTTP + staff CLI | 28/28 subcases đạt; Node tính thêm parent nên TAP báo 29 tests |

Hai bộ audit/assignment có case âm và dương riêng. Audit cũ đạt vì Player bị chặn **không đủ** chứng minh eligibility; suite assignment mới chạy với staff thật, MFA thật, database/runtime role thật và Redis thật trong môi trường local.

Các ca mới gồm profile suspension/revocation, account ban/restriction/email, current rules, qualification missing/expired/new-policy/wrong-rule, unconfigured verification, sanction, tier/score/policy, availability, participation, legacy schedule, same-key/different-payload, concurrent primary/overlap, completion/audit rollback, stale MFA/revoke và CLI confirmation/replace/revoke. Các fixture cấp quyền/ACTIVE chỉ tồn tại trong `*_test`; không được dùng làm activation workflow thật.

Môi trường: PostgreSQL 18 cluster temp riêng cổng 55432, database `tournament_test`; Redis loopback được khởi động từ Compose riêng service redis. Docker Desktop được khởi động để chạy Redis; không chạy PostgreSQL Compose. Cluster test được dừng trong `finally`, artifact temp giữ lại. Không chạy Mailpit/email E2E, Flutter/UI, load, remote CI hoặc production provider tests trong lượt này.

Lượt đầu gặp Redis chưa chạy và sandbox Windows không khởi động được native PostgreSQL; sau khi khởi động Redis và chạy cluster test với quyền phù hợp, đã chạy lại các gate. Một fixture nội quy mới thiếu content gây 500 trong vòng bổ sung; đã sửa fixture và chạy lại, không hạ assertion để coi lỗi là thành công.

Lệnh tái hiện: [hướng dẫn local assignment](../security/local-assignment.md). Script opt-in không tự chạy khi chỉ dùng `npm test`.

## Đối chiếu chức năng với baseline mới

Đây là review code/contract tập trung và kiểm thử các slice nêu trên, **không phải full security certification**. “Có code” không đồng nghĩa đạt contract/end-to-end.

| Phạm vi v2.5 | Quan sát trong code hiện có | Đánh giá và việc còn lại |
| --- | --- | --- |
| Identity/Auth/Rules/GameAccount | Các local service, ownership, version/rule guards và các suite đã có | Có nền tảng local; không chứng nhận production Auth hoặc profile đầy đủ |
| Assignment | Staff/MFA + scoped eligibility + concurrency/completion đã kiểm chứng | Đạt slice local mô tả ở trên; activation/policy publishing/availability/reliability evaluator và full lifecycle còn thiếu |
| Registration/Terms | Create/join trước đây giữ V dù thiếu prerequisite; đã thêm blocking gate | Chưa dùng được happy path thật; cần explicit GameAccount và immutable QueueTerms acceptance/snapshot |
| Lock/readiness | Window service tạo roster rồi ROSTER_LOCKED; chưa có readiness model/command/notification intent tương ứng | Chưa đáp ứng §8.4; thêm self-response, reminder, attention, idempotent lock events |
| No-show/forfeit | `finalizeCheckInAndGenerateBracket` vẫn bulk DQ entry chưa check-in, chưa đủ deadline/contact/responsibility guards | Lệch §9.5; không dùng làm no-show adjudication v2.5; cần workflow guarded thay vì bulk DQ |
| Match Companion/evidence | Có Match Room/result/dispute groundwork; chưa có EvidenceCapture/Companion/session/private structured thread trong schema/service tương ứng | Cần contract/session/upload/complete/thread, immutable metadata, private media và platform fallback |
| Result/BR | Có result/bracket code; chưa có complete BR placement draft/revision contract | Chưa được chứng nhận v2.5; cần FINAL-only effects, walkover statistics, complete 1..N và correction tests |
| Penalty/restriction | Chưa có PenaltyObligation/CompetitionRestriction/no-show settlement schema/service tương ứng | Chưa triển khai; chốt partial collection/revenue recognition, balanced ledger, refund/appeal/payment/restriction-clear |
| Profile/Privacy | Local `/users/me` chỉ trả account summary; chưa có UserProfile/privacy/handle composition contract đầy đủ | Cần own/public allow-list, privacy/block guards, handle race/version, public module composition, prestige entitlement |
| Season/Event/Prestige | Có implementation cục bộ; nhiều command quản trị Event/SeasonalReward chỉ dùng session | Còn P0 authorization trước mở thêm feature; test business algorithm không chứng minh quyền quản trị |
| Compliance/Payment | Có groundwork nhưng nhiều admin service chỉ dùng session, payout ghi COMPLETED chưa qua provider thật | Không production-ready; phải tách simulation/adapter thật và chặn mở khi thiếu bằng chứng/provider |
| Worker/Realtime | Bootstrap và smoke/unit tests có sẵn | Chưa chứng minh transport/worker end-to-end cho event mới, finality/deadlines/reconnect |

## Các blocker ưu tiên tiếp theo

1. **P0 — Admin authority ngoài assignment:** EventEngine create/publish/activate/end và SeasonalReward estimate/grant còn dùng `withSessionActor`; Compliance gate/publisher/terms/tax/payout cũng vậy. Cần capability + MFA + resource guards, strict DTO và negative HTTP/PG tests; không xem prefix `/admin` là authorization. Bằng chứng: [EventEngine](../../apps/api/src/modules/engagement/infrastructure/event-engine.service.ts), [SeasonalReward](../../apps/api/src/modules/engagement/infrastructure/seasonal-reward.service.ts), [Compliance](../../apps/api/src/modules/compliance/infrastructure/compliance.service.ts), [Tax](../../apps/api/src/modules/compliance/infrastructure/tax-assessment.service.ts).
2. **P0 — Mock/simulation lẫn đường payout:** [PaymentProviderService.executePayout](../../apps/api/src/modules/compliance/infrastructure/payment-provider.service.ts) sinh provider transaction ID và ghi COMPLETED nội bộ; [webhook controller](../../apps/api/src/modules/compliance/presentation/compliance.controller.ts) có fallback test secret, serialize body thay raw provider payload. Đây không phải provider integration thật. Phải fail closed khi chưa chọn/configure provider, không cấp entitlement hoặc đổi capability bằng dữ liệu giả.
3. **P0 — Chưa mở registration/activation:** giữ gate; chốt CCR cho prerequisites, shared schedule commitment và reviewed policy/activation/reliability publication. Không bỏ gate để demo UI.
4. **P1 — Live operations v2.5:** readiness → actual check-in/contact → no-show/walkover; sau đó Companion/result/BR và finance obligations; không tự suy amount/event names khi nguồn còn mâu thuẫn.
5. **P1 — Profile/privacy:** làm vertical slice own/public với security/contract tests và invalidation trước mở social/profile rộng.

Không sửa toàn bộ các module còn lệch trong lượt assignment này. Không cho phép rollout chỉ vì hai suite audit/assignment đạt; các P0 còn lại và migration/release review vẫn là blocker. [Audit cũ](2026-10-15-assignment-rollout-audit.md) được giữ nguyên để truy vết, không xóa bằng chứng.
