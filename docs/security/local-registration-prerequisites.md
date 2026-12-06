# Registration prerequisites — local slice CCR-015

> Snapshot của lượt persistence CCR-015. Cập nhật hiện hành: [CCR-016 reviewed publication + transaction kernel](local-reviewed-registration.md). 0025 đã thêm publisher/provenance guard; 0026 thêm atomic artifacts/withdrawal. Các mục “chưa có publisher/ports” bên dưới mô tả thời điểm lượt cũ, không phải trạng thái mới nhất. HTTP create/join vẫn khóa.

Trạng thái 21/10/2026: đã có **storage + đọc/chấp nhận điều khoản + owner ports Game/Operations**. Chưa hoàn tất luồng đăng ký; **không rollout**. Contract: [CCR-015](../api/proposals/CCR-015-registration-prerequisites.md), [OpenAPI draft-local](../api/proposals/local-registration.json).

## Đã triển khai

- Migration additive `0024_registration_terms_acceptance.sql`: bảng `tournament.registration_terms` và `registration_terms_acceptance`, không ghi đè bảng legacy. Snapshot/acceptance không UPDATE/DELETE, FK ràng buộc chính xác queue/snapshot/version/hash; unique actor/queue/snapshot giữ lần chấp nhận đầu tiên.
- Runtime chỉ đọc publication và INSERT các cột acceptance được phép; không có quyền tự xuất bản hoặc cung cấp `accepted_at`. Thời gian acceptance do PostgreSQL tạo. Không seed policy, legal text, user, GameAccount hoặc tiền.
- GET `/api/v1/tournaments/queues/{queueId}/terms`: verified ACTIVE session; kiểm tra toàn bộ document, pricing/no-show/window, frame id/version, hash, queue/instance/slot và thời điểm publication. Không fallback sang `queue_terms_snapshot` cũ thiếu thông tin.
- POST `/api/v1/queues/{queueId}/terms/acceptances`: verified ACTIVE session và nội quy global hiện hành; strict `{terms_snapshot_id, terms_hash}`, bắt buộc `Idempotency-Key`. Actor lấy từ session, không nhận `user_id` hoặc timestamp. Khóa instance rồi queue; acceptance mới chỉ trước final lock và khi queue/instance còn cho phép. Repeat cùng snapshot giữ receipt/timestamp cũ, không thêm Audit; đổi payload cùng key trả 409. Recheck authority cả khi replay.
- Acceptance, Audit và idempotency receipt cùng transaction. Không tạo membership/hold/commitment/event. HTTP có `no-store`, IP + actor rate limit, envelope/meta; query/field không hỗ trợ bị từ chối.
- `OwnedRegistrationGameAccount`: port Game khóa enabled catalog/mode, kiểm tra current server identifier policy, ownership, scope và expected revision; chỉ trả private allow-listed facts cho application. Account hiện vẫn `UNVERIFIED`, không giả lập provider evidence. Chính sách identifier mới chưa khớp account/scope thì deny, không tự sửa danh tính cũ.
- `PlayerScheduleCommitmentPort`: port Operations dùng chung bảng/exclusion `[from,until)` với Operator; chỉ reserve/release Player trong transaction caller. Release phải khớp id/user/instance/kind, repeat không có effect. Port này **không tự chứng nhận eligibility**, không có HTTP reserve tùy ý.

## Điều kiện vận hành

Chưa chạy migration mới vào database `tournament`. Readiness local yêu cầu 0024; môi trường thiếu migration chưa sẵn sàng chạy code mới.

Hiện chưa có reviewed source publisher nên database sử dụng thật **không có canonical terms mới để đọc/chấp nhận**; missing/incomplete trả `TERMS_SNAPSHOT_CONFLICT`. Không copy fixture test hoặc dữ liệu legacy vào bảng mới để làm API “chạy được”. Admin publication `/admin/compliance/queue-terms` vẫn khóa `CANONICAL_SOURCE_REQUIRED`.

## Kiểm chứng tách biệt

Full `npm test`: **202 Node tests** (175 API, 15 contract, 5 migration runner, 5 Worker, 2 Realtime), không skip. Typecheck toàn workspace và API build đạt; các lỗi UI ghi nhận ở lượt contract trước không còn tái hiện, lượt này không sửa UI. Contract lint chỉ còn 3 example-server warnings đã có.

Trên PostgreSQL 18 cổng **55432**, database **`tournament_test`** riêng: Foundation/Operator đạt; rollout audit **21/21**, assignment **28/28**, CCR-014 admin/provider **15/15** subcases regression đạt; CCR-015 mới **16/16** subcases đạt (TAP 17 tính parent). Có real HTTP/session/Redis, concurrent acceptance, key conflict, DB immutability/permissions/clock, Audit rollback, legacy/hash/scope/future/closed denial, Game ownership/revision, Player–Operator overlap/adjacency, concurrent Player reserve và transaction rollback. Test content là dữ liệu tổng hợp trong database tạm, không phải legal approval hay provider integration.

Chạy từ root bằng PowerShell khi Redis local đã sẵn sàng:

```powershell
$env:RUN_LOCAL_REGISTRATION_PREREQUISITES = '1'
$env:RUN_LOCAL_PRIVILEGED_ADMIN_INTEGRATION = '1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
```

Script tự tạo và dừng cluster PostgreSQL tạm; không sử dụng database `tournament` cổng 5432. Không chạy trực tiếp integration script với URL database thật.

## Việc tiếp theo trước khi mở đăng ký

1. Reviewed versioned policy/config/legal-source workflow và Tournament-owned canonical publisher; phải kiểm tra cả FINANCE + TOURNAMENT_OPERATIONS + MFA. Không có publisher endpoint nhận arbitrary fee/window/legal defaults.
2. Immutable registration identity history và active UID reservation; public Team/Wallet/restriction ports, legacy workload reconciliation.
3. Nối create/join trong cùng transaction: tất cả ACTIVE members, exact accepted terms, selected identity, slot/capacity, Player commitment và sandbox hold. Port effects đã kiểm thử riêng chưa thay thế bằng chứng admission end-to-end.
4. Withdraw/cancel/final-lock/completion giữ và release snapshot/reservation/hold/commitment nhất quán; không bắt user accept lại nội quy mới để lấy lại khoản giữ hợp lệ.
5. Real PostgreSQL admission happy/negative/race/rollback/recovery tests và review contract rồi mới gỡ gate. Eligibility preview chưa triển khai; không dùng preview/client facts để cấp quyền.

`REGISTRATION_CONTRACT_NOT_READY` vẫn chặn create/join; không có env bypass. Tiền thật/provider và rollout v2.5 vẫn là gate riêng.
