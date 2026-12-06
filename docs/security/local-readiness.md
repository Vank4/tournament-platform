# Readiness sau roster lock — CCR-021 local

Ngày 24/10/2026; System v2.5 §8.4 / Backend §11.3. [CCR](../api/proposals/CCR-021-readiness.md) · [OpenAPI](../api/proposals/local-readiness.json) · [Events](../events/proposals/readiness.yaml). Đây là **bước 1**, không phải hoàn tất check-in/no-show/finance.

## Nguồn policy và khởi tạo

Admin author gửi optional `readiness_policy` khi tạo registration policy, qua FINANCE + TOURNAMENT_OPERATIONS + fresh MFA và reviewer độc lập như CCR-016:

```json
{"policy_version":"reviewed-readiness-v1","reminder_minutes_before_start":[120,60]}
```

Đây là ví dụ cấu hình, không phải default được tự bật. Offset là số phút trước thời điểm bắt đầu gốc, thứ tự giảm dần, duy nhất, 1..10080, tối đa 8. Có thể chọn mảng rỗng. Policy được snapshot thành `QueueTermsDocument.readiness` **trước khi Player accept**. Không sửa terms/acceptance đã công bố hoặc tự backfill policy cho giải cũ.

Final-lock tạo cửa sổ bất biến từ thời điểm khóa thành công đến `scheduling.starts_at` gốc và một NotificationIntent cho mỗi roster member, trong cùng transaction roster/Audit/outbox. Nếu NotificationIntent/outbox thất bại, toàn bộ final-lock rollback; retry không tạo thêm roster/window/intent. Giải cũ thiếu material vẫn lock theo contract cũ nhưng API Readiness trả `READINESS_POLICY_REQUIRED`, không tự kích hoạt bằng các legacy request-only rows.

## API cá nhân

Base `/api/v1`, authenticated verified session, no-store, strict DTO/query, IP/actor limits:

- GET `/tournaments/instances/{id}/readiness`: chỉ tình trạng/cửa sổ/revision và issue details của chính roster member. Missing/foreign membership cùng 404.
- POST `/tournaments/instances/{id}/readiness/responses`: `Idempotency-Key`, body dưới đây; actor lấy từ session. Không nhận user/roster ID để Captain xác nhận thay.

```json
{"state":"READY_CONFIRMED","expected_revision":0}
```

```json
{"state":"ISSUE_REPORTED","expected_revision":1,"issue_reason":"network","note":"Ghi chú riêng, không đưa vào log"}
```

Issue reasons: `late`, `device`, `network`, `cannot-attend`, `other`. Note optional, một dòng, NFC, tối đa 512 ký tự. READY không nhận issue fields. Sau deadline/terminal state không ghi phản hồi mới; stale revision 409, closed window 422. Các request khác key cùng revision chỉ một request thành công. Cùng key/payload replay trả receipt gốc sau khi recheck session/account/membership; receipt không là attendance authority. Exact repeated current state/value là no-op, không thêm event.

Response history append-only; raw note chỉ lưu/read riêng trong Tournament. Generic receipt/Audit/outbox/notification không chứa note, UID/IGN, email, legal content hay credential. Response mutation đòi account verified ACTIVE; không thêm debt/new-rule gate vào tác vụ cảnh báo này. Nó **không** cấp lại eligibility thi đấu.

## Reminder và attention

Trusted application command `ReadinessService.evaluateDue(instanceId, correlationId)` dùng DB time, sorted Identity locks rồi instance lock. Chưa có HTTP bypass hoặc scheduler tự chạy. Command:

1. Chỉ xử lý đúng reviewed window khi instance còn ROSTER_LOCKED.
2. Tạo reminder intent cho PENDING/ISSUE theo offset đến hạn, coalesce các mốc cũ thành mốc gần nhất; không nhắc READY, không backfill mốc trước khi window mở.
3. Sau deadline, member không có response được ghi immutable NO_RESPONSE fact một lần; ISSUE/READY không bị đổi thành NO_RESPONSE.
4. Retry/concurrency không tạo thêm intent/fact. Audit/outbox failure rollback toàn bộ tác vụ.

GET `/operator/tournaments/instances/{id}/readiness-attention` cần ACTIVE assigned Operator + ACTIVE profile/account, áp Operator sanction guard qua public module port. Trả roster/entry IDs, trạng thái và issue reason codes; **không trả ghi chú riêng hoặc Game identity**. Player/Operator không được phân công, assignment removed/cancelled không được đọc. Đây không phải quyền adjudication/no-show.

NotificationIntent là yêu cầu gửi, **không phải thông báo push/email đã giao**. Chưa bật transport/scheduler/consumer. Consumer tương lai phải kiểm tra resource/user authorization, trạng thái hủy/đã phản hồi và idempotency trước delivery; không gửi tràn các intent cũ sau khi giải hủy.

## Ranh giới attendance/no-show

`NO_RESPONSE != NO_SHOW`; readiness không ghi `checked_in_at`, không tự mở CHECK_IN/IN_PROGRESS, không DQ, tạo match/result/WALKOVER, trừ tiền hoặc sinh PenaltyObligation. Legacy tournament-level check-in/finalize từ chối reviewed canonical instances trước mutation, tránh dùng đường cũ làm bằng chứng attendance.

**Bước tiếp:** contract và snapshot policy check-in/grace/contact gốc; check-in cá nhân + contact log của assigned Operator; explicit responsibility adjudication. Chỉ sau bằng chứng actual check-in/contact và PLAYER_FAULT mới xét no-show financial settlement theo policy. Missing/UNRESOLVED/SYSTEM_FAULT không tự phát sinh phạt.

## Kiểm thử an toàn

Migration **0030 chỉ trên database test tạm**, không chạy vào `tournament`. Redis local trước, rồi:

```powershell
$env:RUN_LOCAL_REVIEWED_REGISTRATION='1'
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
npm.cmd test
npm.cmd run typecheck
npm.cmd run build --workspace @tournament/api
```

Runner tạo/dừng PostgreSQL test 55432 trong `finally`. Fixtures source/roster/Operator assignment chỉ dành cho isolated tests, không cấp quyền/tạo policy thật. Các kiểm thử bao gồm policy/version, owner/privacy, CAS/replay, rollback, reminders/deadline dedup, cancellation concurrency, old terms và legacy check-in guard. Kết quả mới nhất tại [backend progress](../backend-progress.md). HTTP create/join, no-show liability creation, provider/tiền thật và production rollout vẫn khóa.
