# Reviewed registration — CCR-016 local implementation

> Hiện hành 24/10/2026: [CCR-019](local-participation-restrictions.md) đã nối nợ/scoped sanctions, historical membership guard và sandbox repayment. Migration mới nhất 0029 chỉ trên database tạm. Các ghi chú unpaid restriction “chưa triển khai” bên dưới là lịch sử; canonical no-show liability producer và HTTP create/join vẫn khóa.

> Mới nhất CCR-018: [sandbox paid settlement](local-sandbox-settlement.md). Authoring có optional settlement policy; fixed prize table được snapshot từ canonical config trước registration, không retrofit vào terms đã được accept. Migration mới nhất 0028, chỉ kiểm thử trên database tạm.

> Bổ sung hiện hành 22/10/2026: [CCR-017 lifecycle](local-registration-lifecycle.md) đã nối final-lock/cancellation/FILL_FIRST và free completion; paid completion vẫn chặn, scheduler/consumers/live operations chưa hoàn thiện. Số test và danh sách bước tiếp bên dưới là snapshot CCR-016 ngày 21/10, không ghi đè tiến độ mới. HTTP create/join vẫn khóa.

Trạng thái 21/10/2026: đã triển khai **reviewed publisher + transaction kernel đăng ký/giữ phí/rút lui**. HTTP create/join vẫn khóa `REGISTRATION_CONTRACT_NOT_READY`, không có env/test switch để mở gate. Không rollout và không migrate database `tournament`.

[Contract CCR-016](../api/proposals/CCR-016-reviewed-registration-transactions.md) · [OpenAPI draft](../api/proposals/local-reviewed-registration.yaml) · [Contract nền CCR-015](../api/proposals/CCR-015-registration-prerequisites.md).

## 1. Policy → review → publication

Migration **0025** bổ sung immutable legal document, policy candidate, independent approval và provenance của publication. Không seed nội dung pháp lý, policy, account hoặc quyền staff. Đây là staff review rõ ràng, không phải chứng nhận pháp lý/provider bên ngoài.

Tất cả API admin dưới đây cần **FINANCE + TOURNAMENT_OPERATIONS**, verified ACTIVE account và fresh session MFA. `Idempotency-Key` bắt buộc cho mutation; query/field ngoài contract bị từ chối. HTTP no-store, IP/actor rate limit, Audit và idempotency cùng transaction.

| API `/api/v1` | Xử lý |
| --- | --- |
| POST `/admin/tournaments/registration-policies` | Chụp locked Template/Pricing/Schedule/Game sources; server tính giá/capacity/no-show amounts. Admin nhập nội dung policy/legal và busy-window có version; không tự approve. |
| GET `/admin/tournaments/registration-policies/{id}` | Reviewer đọc đầy đủ source material, revision/hash và trạng thái trước khi quyết định. |
| POST `/admin/tournaments/registration-policies/{id}/approve` | Reviewer **khác người lập**, exact source hash, lý do; kiểm tra lại cấu hình hiện hành. Approval bất biến. |
| POST `/admin/compliance/queue-terms` | Tournament-owned publisher nhận source references theo CCR-015; latest candidate phải được duyệt. Kiểm tra configuration/legal hash, deadline và không có lịch sử membership/commitment/hold trước first publication. |

Publisher không nhận arbitrary fee/prize/window/legal text ở lệnh publish, không fetch URL và không tự tạo legal defaults. Cùng nguồn trả snapshot cũ; đổi material/revision bị conflict, không overwrite. Thay đổi sau khi đã có cam kết cần cancel/replacement/new Queue, không reprice âm thầm.

Runtime có INSERT publication sau 0025, nhưng DB trigger bắt buộc approved independent provenance và document material khớp candidate; không thể dùng legacy/null provenance qua runtime để xuất bản. Canonical admission còn recheck nguồn/config/legal/hash. Config đã đổi sau duyệt thì deny, không tự approve lại. Các fixture owner-only cũ trong `*_test` không đủ provenance để đăng ký.

## 2. Transaction kernel đã nối

`CanonicalRegistrationTransactions` cung cấp **application commands nội bộ có session thực**, chưa nối vào HTTP create/join. Không deserialize client facts thành eligibility, không dùng mock/provider flag để cấp quyền.

- Identity khóa actor/tất cả teammate IDs theo thứ tự; recheck ACTIVE, email, current Community/Player rules và sanctions. Member set đổi giữa discovery/lock thì rollback và retry có giới hạn.
- Instance → queue/config → Team locks → Game owner account/scope/current policy. Actor chọn explicit account/revision; teammate dùng immutable captured identity, không bị rewrite/invalidate chỉ vì đổi IGN/revision.
- Exact independently reviewed terms + acceptance; DB clock/window recheck trước và sau effects. Queue capacity phải claim đúng một AVAILABLE slot; roster đầy chỉ READY sau khi các member hiện hành được kiểm tra.
- Operations dùng shared `[from,until)` exclusion cho Player/Operator; legacy membership/roster/assignment thiếu canonical facts deny, không suy là rảnh. Không tự release vì bị loại sớm.
- Wallet public port kiểm tra AVAILABLE và post balanced sandbox journal. Phí 0 không cần ví và không tạo hold/journal 0. Phí >0 giữ đúng số trong immutable terms, không số từ client.
- Migration **0026** lưu immutable identity history, active UID/user reservation và exact composite ownership FKs cho member/account/terms/commitment/hold. Unique casefold name, actor/UID và DB exclusion bảo vệ race. Reservation RELEASED giữ nguyên snapshot lịch sử.
- Membership, slot/counters, snapshot, reservation, commitment, hold/ledger, readiness, Audit, proposed outbox và canonical receipt cùng transaction. Lỗi Audit/outbox/ledger rollback toàn bộ.
- Request fingerprint có keyed HMAC bao gồm password/selection/terms; receipt/Audit/events không chứa password, UID, IGN hay provider payload. Event names theo CCR-015, **chưa publish business event registry/transport**.

## 3. Rút lui và recovery

HTTP POST `/api/v1/teams/{id}/leave` đã chuyển sang canonical withdrawal; legacy cross-owner Wallet SQL algorithm đã gỡ. Body rỗng và key; actor/amount/hold ID không lấy từ client.

Verified, non-banned valid session + ownership vẫn bắt buộc. Không bắt ACTIVE/new rules/new GameAccount để hoàn khoản giữ hợp lệ. Trước lock: release đúng hold gốc, Player commitment, UID reservation; cập nhật membership/captain/capacity/readiness và receipt/Audit atomic. Replay không hoàn tiền lần hai. Đổi pricing hoặc disable Game sau đăng ký không làm mất quyền refund gốc; final lock vẫn kiểm tra theo DB clock và actual slot, không tin scheduler phase bị trễ.

Legacy member thiếu canonical snapshot/refs trả `ROSTER_VALIDATION_REQUIRED`, cần audited support reconciliation; không đoán fee hoặc dựng snapshot từ current profile. Banned/revoked session recovery cần workflow staff riêng, không auth bypass.

## 4. Kiểm thử và vận hành

- Full `npm test`: **204 Node tests** (175 API, 17 contracts, 5 migration runner, 5 Worker, 2 Realtime), không skip. Workspace typecheck/API build và OpenAPI lint đạt; chỉ 3 example-server warnings đã có.
- Isolated PostgreSQL 18/HTTP/Redis: Foundation, Operator, rollout audit **21/21**, assignment **28/28**, CCR-014 **15/15**, CCR-015 **16/16** regression đạt.
- CCR-016 mới **25/25 subcases** (TAP 26 tính parent): independent review/MFA/strict payload/config drift; concurrent publication/replay/Audit rollback; owned account/acceptance/provider/funds; atomic paid/free registration; member/slot/schedule races; password fingerprint; outbox rollback; legacy/orphan hold denial; immutable ownership/history; original-fee withdrawal/captain/replay/rollback/deadline; no sensitive generic records; HTTP create/join vẫn deny.

```powershell
$env:RUN_LOCAL_REVIEWED_REGISTRATION = '1'
$env:RUN_LOCAL_REGISTRATION_PREREQUISITES = '1'
$env:RUN_LOCAL_PRIVILEGED_ADMIN_INTEGRATION = '1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
```

Chỉ database **`tournament_test`**, PostgreSQL tạm cổng **55432**, Redis local; script tự dừng PostgreSQL sau test. Không chạy trực tiếp với URL database thật. Không gửi email/provider hay cấp quyền staff thật. Migrations mới chưa áp dụng vào `tournament`; readiness local yêu cầu tới 0026. Trước migration thật cần đối soát legacy/casefold-name duplicates và member counters; không tự xóa/đổi tên/backfill dữ liệu để ép migration qua.

## 5. Gate còn lại trước rollout

1. Canonical final-lock roster refs, cancellation/completion/release lifecycle và FILL_FIRST mỗi Queue có reviewed snapshot riêng; worker legacy chưa đủ cho artifacts mới.
2. Canonical unpaid-obligation/restriction source và concurrency protocol với sanctions; hiện kernel chỉ đọc current sanctions, **không chứng nhận đầy đủ eligibility v2.5**.
3. Approved OpenAPI/events/co-review, resource-authorized consumer/transport, HTTP create/join wiring và full lifecycle HTTP/race/recovery certification. Hiện tests paid/free create/join gọi application commands với session thực, **không phải HTTP admission đã mở**.
4. Admin UI integration, eligibility preview và audited banned/revoked/legacy recovery workflow; chưa triển khai trong slice này.

Giữ `REGISTRATION_CONTRACT_NOT_READY` cho HTTP create/join đến khi các gate trên hoàn tất; provider/real money vẫn OFF riêng biệt.
