# Assignment eligibility và rollout gate 0014–0020

Ngày kiểm chứng: **15/10/2026**. Kết luận: **KHÔNG ROLLOUT**.

Phạm vi lượt này là rà soát và kiểm thử, không sửa nghiệp vụ/contract hoặc cấp thêm quyền để làm xanh kết quả. Đã bổ sung bộ regression gate opt-in chạy HTTP thật, PostgreSQL thật với runtime role và Redis cục bộ. Mọi account, lobby, ví và business record của audit chỉ là fixture trong database `_test` tách biệt. Không thử UI, không dùng KYC mock để kích hoạt capability, không thay đổi database đang dùng.

## Kết quả thực thi

- 21 tình huống: **2 đạt, 19 không đạt**. TAP còn ghi một parent test không đạt nên tổng Node hiển thị 22 tests, pass 2/fail 20; không tính parent thành tình huống nghiệp vụ thứ 22.
- Hai control đạt: request assignment chưa đăng nhập trả 401; non-roster ready match trả 403. Do đó token/session hoạt động nhưng chưa chứng minh staff/resource authorization hoặc eligibility đầy đủ.
- Foundation integration/migrations đạt trên database tạm. Các suite Auth/Rules, GameAccount, Wallet và Operator qualification/reviewer trước audit cũng đạt khi chạy lại. Typecheck/contract lint và 11 contract tests đạt. Kết quả xanh của các suite cũ **không thay thế** rollout gate mới đang đỏ.
- Chạy lại `npm test` cuối lượt: **128 Node tests đạt** (105 API, 11 contracts, 5 migrations, 5 Worker, 2 Realtime). Đây là suite mặc định, không chạy audit opt-in. Không cộng 21 ca audit đỏ vào số xanh hoặc che chúng bằng kết quả unit tests.
- Cluster audit được dừng trong `finally`; artifacts tạm giữ lại để kiểm tra. Test không log token, credential phòng, password hoặc payload riêng; diagnostics chỉ ghi mã lỗi database đã lọc.
- Kiểm tra chỉ đọc `tournament` xác nhận history vẫn 0001..0011 + 0013. Không áp dụng 0014..0020, không cấp staff/Operator, không seed dữ liệu vào database này.

## Findings chặn rollout — đã tái hiện

### P0 — assignment bỏ qua authorization và eligibility

Nguồn: [OperatorReviewService.assignOperator](../../apps/api/src/modules/operation/infrastructure/operator-review.service.ts#L39).

| Điều kiện cần | Kết quả PostgreSQL/HTTP thật |
| --- | --- |
| Staff có đúng assignment capability/MFA/resource scope | Player thường gọi endpoint `/admin/operators/assignments` nhận **201** |
| OperatorProfile hợp lệ, application/qualification/current Operator rules | Candidate chưa có profile/qualification vẫn được tạo assignment **201** |
| Profile SUSPENDED không được giao giải | Vẫn **201** |
| Target account PERMANENTLY_BANNED không được giao giải | Vẫn **201** |
| Target email chưa verified không được giao giải | Vẫn **201** |
| Actor RESTRICTED không được thực hiện mutation nhạy cảm | Vẫn **201** |
| Không chồng lịch giải đang ACTIVE | Operator đang ACTIVE ở instance có cùng `starts_at` vẫn được offer instance khác **201** |
| Một primary Operator ACTIVE mỗi instance | Hai hàng khác Operator, cùng instance, cùng state **ACTIVE** đều insert được; constraint UNIQUE hiện chỉ là `(instance_id, operator_user_id)` |

`withSessionActor` xác thực người gọi nhưng không thay thế staff authorization, current rules, target-account checks hoặc unified schedule engine. Pure function `assignmentEligibility` đã có unit test nhưng **chưa được gọi** trong luồng assignment này. Hiện chưa có đầy đủ policy/window/schedule/verification facts được nối từ owner thật; không được suy luận đủ điều kiện từ session hoặc từ `operatorUserId` client gửi lên.

Test overlap là tình huống cơ bản cùng thời điểm bắt đầu, chưa phải coverage đầy đủ cho buffer, availability, PLAYER_TOURNAMENT/OPERATOR_TOURNAMENT commitments hoặc deadlock races. Chưa có tích hợp đủ dữ liệu để chứng nhận các phần đó.

### P0 — hoàn tất assignment không kiểm tra quyền/state và phát sinh effect lặp

Nguồn: [completeOperatorAssignment](../../apps/api/src/modules/operation/infrastructure/operator-review.service.ts#L70).

- Người không thuộc assignment hoàn tất assignment **OFFERED** khi tournament còn **OPEN**, nhận **200**.
- Gọi complete hai lần cùng key sinh **2** `ASSIGNMENT_COMPLETED` reliability events. Không có idempotency/state gate cho effect này.
- Cần ràng buộc quyền/scoped actor, trạng thái assignment/tournament và effect uniqueness; không tự chuyển từ OFFERED sang COMPLETED. Không xem success HTTP của lệnh complete là bằng chứng đủ điều kiện commission.

### P0 — chiếm quyền host/phòng đấu

Nguồn: [updateRoomCredentials](../../apps/api/src/modules/tournament/infrastructure/tournament-match.service.ts#L716).

Outsider không phải host, participant hoặc assigned Operator vẫn PATCH room và nhận **200**. Code lấy `host_user_id` nhưng không so sánh quyền trước UPDATE, sau đó đặt caller làm host. Cần scoped ownership/assignment guard trước mutation, idempotency/revision, bảo vệ credential và audit không chứa bí mật.

### P0/P1 — các endpoint admin không có staff authorization thực

- Player phê duyệt instance CAPACITY_FILLED nhận **200**: [approveInstance](../../apps/api/src/modules/tournament/infrastructure/tournament-window.service.ts#L383).
- Player tạo administrative Season nhận **201**: [createSeason](../../apps/api/src/modules/engagement/infrastructure/season.service.ts#L35). Gate này kiểm tra create; chưa chứng nhận mọi transition Season.
- Finance capture và Moderation đọc/tạo case trả **500**, **không phải 403**. Source cũng chỉ dùng session, không có capability/MFA. Không kết luận hiện đã rò rỉ moderation data hoặc thực hiện payout qua các request này: chúng đang hỏng tại database trước khi thành công. Không sửa bằng cách chỉ nới GRANT; phải thêm authorization và boundary đúng trước.

### P1 — snapshot và append-only history có thể bị ghi lại

- Runtime UPDATE được `game_account_uid` trong roster snapshot của instance **ROSTER_LOCKED**: [0015](../../database/migrations/0015_competition_entry_and_scheduling.sql).
- Runtime UPDATE được `delta` trong `competitive_stat_transaction`, dù bảng được mô tả append-only: [0020](../../database/migrations/0020_season_and_competitive_statistics.sql).
- Cần immutable identity/history constraints và column grants đủ hẹp, tách các field check-in/projection được phép sửa; cần reversal/compensation thay vì rewrite lịch sử.

## Lỗi SQL/schema đã xác nhận riêng

| Slice/đường chạy | Quan sát | Chẩn đoán/giới hạn |
| --- | --- | --- |
| 0014 funded create-team thiếu GameAccount/Tournament Terms | 500, driver **42501**, thay vì domain rejection 422 | Query queue `FOR UPDATE` trải qua cả config tables có grants read-only. Chưa thể chứng nhận paid happy path hoặc prerequisite guard; cần khóa qua public owners đúng quyền, không mở UPDATE config hàng loạt |
| 0015 roster snapshot | Runtime UPDATE thành công | Không có invariant bất biến đủ mạnh; không chỉ là lỗi HTTP |
| 0016 match ready | Non-roster 403, control đạt | Chỉ kiểm chứng negative boundary này; chưa chứng nhận finalize/bracket engine/state transitions hoặc mọi format |
| 0017 room read cho chính host | 500, driver **42703** | Query dùng `u.display_name`, không khớp schema Identity hiện hành; còn vi phạm module boundary khi Tournament query trực tiếp Identity |
| 0018 capture-revenue | 500, driver **0A000**, thay vì staff denial 403 | `LEFT JOIN queue ... FOR UPDATE` không giới hạn lock targets, bao gồm nullable side. Chưa có capture/settlement happy-path proof từ gate này |
| 0019 moderation read/list | 500, driver **42501** | Thiếu schema usage phù hợp trong migration hiện hành; cùng lúc thiếu staff authorization ở application. Không nới grants trước khi chặn truy cập trái quyền |
| 0020 Season/stat history | Tạo Season trái quyền 201; sửa log thành công | Cần staff scope và append-only enforcement; single-active-season UNIQUE không giải quyết hai lỗi này |

## Vấn đề phát hiện từ source, chưa chứng nhận bằng happy path

- [Capture revenue](../../apps/api/src/modules/tournament/infrastructure/tournament-settlement.service.ts#L180) có fallback khi không có holds: lấy expected gross và ghi clearing debit/credit tự cân bằng. Đây không phải bằng chứng đã thu phí. Đường HTTP đang vấp SQL trước đoạn này; không mô tả là đã tái hiện payout/credit gian lận. Phải loại bỏ fallback fixture khỏi xử lý thật trước khi mở capture.
- [Reputation rebuild](../../apps/api/src/modules/operation/infrastructure/operator-review.service.ts#L263) hard-code weight/threshold và policy `v1`, không dùng policy có version của baseline. Nó cập nhật reputation snapshot/tier, **không phải** một workflow activation OperatorProfile được duyệt. Không nối tier này thẳng thành quyền assignment/trust promotion.
- Finance, Moderation, Tournament và Season còn truy vấn bảng module khác trực tiếp. Cần public interfaces cho Identity/Game/Wallet/Moderation facts và authorized command boundaries; việc schema tạo thành công không chứng minh module integration đúng.

## Chạy lại gate

```powershell
# Từ repository root, Redis cục bộ sẵn sàng
$env:RUN_LOCAL_SLICES_ROLLOUT_AUDIT='1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
```

Runner dùng PostgreSQL tạm loopback port 55432, applies migrations vào `tournament_test`, chạy Foundation rồi audit. Có thể bật thêm các cờ integration Auth/Game/Wallet/Operator như hướng dẫn cũ. Gate sẽ **exit nonzero** khi invariants chưa đạt và vẫn dừng cluster. `npm test` thông thường chưa chạy gate opt-in này; không được dùng riêng kết quả npm test để duyệt rollout. Test không tự chấp nhận HTTP 2xx trái quyền hay 500 thành kết quả đạt.

File test: [local-slices-rollout-audit.test.mjs](../../scripts/local-slices-rollout-audit.test.mjs). Không chạy fixture against `tournament`: guard yêu cầu loopback và tên database kết thúc `_test`.

## Thứ tự sửa trước rollout

1. Chốt CCR cho assignment/privileged commands: dedicated capabilities + MFA, strict DTO/idempotency/revision, resource scope. Không dùng RULES_ADMIN/reviewer/policy-manager như quyền tổng.
2. Nối eligibility từ public owners: account/current rules/sanctions, approved activation/profile, verification evidence, scoped current qualification, immutable assignment policy và busy window, availability + unified player/operator commitments. Thiếu facts/provider/policy phải chặn; Admin không bypass hard constraints.
3. DB one-active-primary và no-overlap constraints/serialization, sorted locks; completion state machine + unique effect/idempotency. Viết cả positive test với actor được cấp quyền đúng và race test, không chỉ các negative probes hiện tại.
4. Chặn room host takeover, admin Tournament/Season/Moderation/Finance bypass; sửa SQL/schema/boundary dưới authorization đúng. Khóa immutable roster/stat logs; xử lý commission/reputation theo policy được duyệt.
5. Bổ sung happy-path đầy đủ apply→qualify→eligible assignment→confirm/check-in→complete→actual participant review→fund capture/settlement và failure/rollback/race cho mỗi slice. Gate mới và các suite cũ phải cùng xanh, sau đó mới quyết định rollout. Load/privacy/production provider checks vẫn riêng.

**Chưa sửa các luồng nghiệp vụ trên và chưa rollout.** Các regression tests/báo cáo là đầu ra của lượt review theo yêu cầu; findings vẫn mở, không phải tuyên bố toàn bộ v2.3 đã hoàn tất.
