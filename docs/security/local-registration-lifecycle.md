# Registration lifecycle — CCR-017 local

> Hiện hành 24/10/2026: [CCR-019](local-participation-restrictions.md) bổ sung final-lock guard: nợ phát sinh sau membership không retroactively loại người chơi, nhưng current sanctions/rules/account vẫn áp dụng. Đã kiểm thử snapshot chronology; không tạo no-show/penalty từ readiness.

> Bổ sung hiện hành CCR-018: [paid sandbox settlement](local-sandbox-settlement.md) đã cung cấp financial-finality producer cho phạm vi full-roster Single Elimination có reviewed prize table. Các giới hạn “chỉ free completion / paid producer chưa có” bên dưới là snapshot CCR-017; paid terms cũ thiếu material vẫn khóa. Create/join và production rollout không đổi.

Trạng thái **22/10/2026**: đã nối backend final-lock, cancellation, competitive finalization, free completion và FILL_FIRST vào artifacts CCR-015/016. **HTTP create/join vẫn khóa**, chưa rollout; migration **0027 chưa áp dụng vào database `tournament`**. Đây không phải chứng nhận toàn bộ vòng đời vận hành v2.5.

[Contract](../api/proposals/CCR-017-registration-lifecycle.md) · [OpenAPI draft](../api/proposals/local-registration-lifecycle.json) · [Event proposal](../events/proposals/registration-lifecycle.yaml) · [Reviewed registration](local-reviewed-registration.md).

## Luồng đã nối

| Lệnh POST `/api/v1/admin/tournaments/…` | Điều kiện và hiệu ứng |
| --- | --- |
| `instances/{id}/approve` | `{}`; exact reviewed source, đủ READY; approval có revision/Audit/outbox. Không tự mở trận. |
| `instances/{id}/final-lock` | `{}`; database clock đã tới actual/original deadline, instance APPROVED, exact capacity và toàn bộ thành viên còn eligible. Chụp competition entries/roster với UID và ref identity snapshot bất biến; khóa Team/slot, tạo readiness requests. Không capture phí hoặc suy diễn attendance. |
| `instances/{id}/cancel` | `{reason}`; chưa bắt đầu/capture/finalize. Hoàn đúng khoản giữ theo terms gốc; giải phóng Player schedule/UID, đóng Team/queue; Operations hủy assignment và giải phóng lịch của mình. Không tạo no-show/reliability penalty. |
| `instances/{id}/finalize` | `{}`; IN_PROGRESS, roster có nguồn chuẩn, toàn bộ bracket hỗ trợ có result FINAL, dispute windows đã đóng, không tranh chấp mở. Chốt immutable result-set hash và event; chưa phải financial settlement. |
| `instances/{id}/complete` | `{}`; finalization khớp và Wallet xác nhận financial finality. Hiện **chỉ giải 0 phí/0 phân bổ** hoàn tất được; giải có phí trả `FINANCIAL_FINALITY_REQUIRED`, giữ nguyên holds/lịch. |
| `instances/{id}/spawn-next` | `{}`; parent đầy trước hard close, một child/link bất biến, chỉ một instance OPEN trong slot. Child **không kế thừa legal review, terms hay acceptance**. Staff cần lập/duyệt/xuất bản riêng. |
| `evaluate-windows` | `{}`; tối đa 64 due instances, mỗi instance một transaction; trả receipt hoặc mã lỗi riêng. Không nhận thời gian từ client, không tự bỏ qua Admin approval. |

Mọi lệnh yêu cầu session verified ACTIVE, capability **TOURNAMENT_OPERATIONS**, fresh MFA, `Idempotency-Key`, strict body/query, IP/actor rate limit và no-store. `finalize`/`complete` còn yêu cầu **FINANCE**. Không nhận actor/fee/hold/capacity/provider proof từ client. Replay phải qua authorization hiện hành; receipt là kết quả lịch sử, không phải trạng thái admission hiện tại.

Final-lock snapshot lấy UID/IGN từ registration identity snapshot, không ghi đè bằng profile vừa chỉnh sửa. Member bị khóa/thiếu rule/current eligibility không được lock; cancellation không đòi current Game/config/rules để hoàn khoản giữ gốc. Legacy thiếu snapshot, orphan/captured hold, workload không có nguồn chuẩn đều fail closed, không tự sửa dữ liệu hoặc đoán mức hoàn.

## Transaction, finality và giới hạn

Discover bounded roster/operator IDs → sorted Identity locks → instance/queue → deterministic Team locks và recheck membership → config/clock shared locks → owner ports. UUID-sorted Wallet account locks cho nhiều người. Retry discovery/deadlock có giới hạn. Roster/readiness, holds/ledger, commitments/reservations, counters, immutable transition, Audit, outbox và receipt commit/rollback cùng transaction.

FILL_FIRST tạo child trong chính transaction cuối cùng làm parent đầy. Unique OPEN theo slot và slot advisory lock ngăn child trùng. Khi parent đã có child rồi có người rút, parent vào CONSOLIDATION/PENDING_ADMIN_APPROVAL, không mở thêm instance OPEN; phải đủ đội và được duyệt lại. Child chưa publish thì không admissible; kể cả đã publish, HTTP create/join toàn hệ thống vẫn khóa. `spawn-next` replay theo cùng key giữ receipt lịch sử; key khác đọc cùng child và trạng thái publication hiện hành.

Finality hiện chỉ hỗ trợ **SINGLE_ELIMINATION, capacity lũy thừa 2, từ 2 tới 128**, không bye/BR/Swiss. Kiểm tra toàn bộ cây đấu kết nối, không cycle, hai feeder hợp lệ, winner thực sự tiến vào nhánh sau, leaf entries không trùng/thiếu, participants A/B và score/result hợp lệ. Hash bao gồm kết quả/điểm/participants/finalized time qua digest từng match. Legacy match `COMPLETED` không thay result `FINAL`.

Sau FINALIZE, DB guards khóa cùng instance và cấm sửa/thêm/xóa match/result/participants/disputes/entries/roster. Correction/reversal sau chốt cần workflow append-only riêng. Completion chỉ giải phóng schedule/UID ở terminal, không giải phóng sớm vì bị loại. Operations completion/reliability vẫn do lệnh Operations được ủy quyền quản lý, không được lifecycle tự chế tạo.

Legacy Window evaluator copy roster/hoàn tiền trực tiếp đã được thay bằng canonical lifecycle; không còn client Date/system-auth fallback. Legacy spawn entry point bị chặn. Legacy fee capture/settlement và auto-no-show check-in bị chặn đối với queue có reviewed provenance, dưới instance lock để tránh race với publication. **Chưa có luồng start/bracket/readiness end-to-end mới**; test finality sử dụng fixture owner-only cho match execution, không chứng nhận nhánh legacy đó đã an toàn.

`RegistrationLifecycle.processDueAsSystem()` là trusted internal command được kiểm thử riêng; **chưa tự đăng ký scheduler trong app worker**. Không expose method này qua HTTP khi thiếu auth. Worker transport/business consumers, readiness phản hồi/reminders, phase-consolidation scheduler và finance consumer còn chờ contract/co-review; outbox không được placeholder acknowledge. Email/provider/real money không được bật.

## Kiểm chứng và vận hành

- `npm test`: **207 Node tests** (177 API, 18 contracts, 5 migration runner, 5 Worker, 2 Realtime), không skip; workspace typecheck/API build đạt. Contract lint đạt, còn 3 example-server warnings đã có.
- Isolated PostgreSQL 18: Foundation/Operator và regression rollout audit **21/21**, assignment **28/28**, CCR-014 **15/15**, CCR-015 **16/16** đạt với 0027.
- CCR-016/017 combined suite: **33/33 subcases** (TAP 34 tính parent); trong đó 8 subcases lifecycle mới và 25 registration/recovery regression. Có thêm unit tests kiểm tra graph/finality/financial gates; đây không thay thế end-to-end match execution/paid settlement chưa triển khai.

Chạy Redis local trước, sau đó chỉ dùng PostgreSQL tạm **55432 / `tournament_test`**:

```powershell
$env:RUN_LOCAL_REVIEWED_REGISTRATION = '1'
$env:RUN_LOCAL_REGISTRATION_PREREQUISITES = '1'
$env:RUN_LOCAL_PRIVILEGED_ADMIN_INTEGRATION = '1'
$env:RUN_LOCAL_ASSIGNMENT_INTEGRATION = '1'
$env:RUN_LOCAL_SLICES_ROLLOUT_AUDIT = '1'
$env:RUN_LOCAL_OPERATOR_INTEGRATION = '1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
```

Suite reviewed registration hiện bao gồm CCR-016/017: review/MFA/source drift, atomic registration/hold/withdraw và lifecycle; HTTP/Redis/session thực, hard deadline dùng database clock, không sửa deadline sau khi duyệt để giả lập final-lock. Có races/replay, rollback Audit/outbox, immutable roster/result history, disputed/provisional results, paid completion deny, orphan/captured hold deny, original-price cancellation và Operations schedule cancellation không phạt.

Chỉ fixture `*_test` tạo staff/sandbox funds/match facts để kiểm tra; không cấp quyền thật, không fake provider verification. Script dừng cluster sau test, giữ temporary artifacts để kiểm tra. Không chạy migration thật hoặc tự cleanup dữ liệu cũ. Readiness local yêu cầu tới **0027**; database chưa nâng cấp có thể báo not-ready là đúng. Trước migration thật phải đối soát duplicate OPEN instances theo slot, bên cạnh các preflight 0025/0026.

## Bước tiếp trước xét mở gate

1. Reviewed Wallet financial-finality producer/settlement reconciliation, không lấy cờ SETTLED legacy làm bằng chứng; real-money vẫn khóa riêng.
2. Canonical unpaid obligations/restriction + sanction concurrency protocol.
3. Readiness/attendance/start/bracket đúng v2.5, không tự no-show/DQ; scheduler và resource-authorized event consumers.
4. Co-review API/events, hỗ trợ legacy/revoked-session recovery và HTTP create/join end-to-end certification trước mọi quyết định rollout.
