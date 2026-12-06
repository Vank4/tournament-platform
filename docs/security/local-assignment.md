# Local assignment — quyền staff và eligibility v2.5

Đây là **draft-local CCR-013**, không phải tính năng đã rollout/production-ready. Không có mock KYC cấp quyền. Database `tournament` lâu dài chưa được áp các migration mới trong lượt hardening này.

## Boundary đã triển khai

- Phân công/completion yêu cầu capability Identity `OPERATOR_ASSIGNMENT` và MFA staff riêng còn hạn 15 phút, trên session ACTIVE/verified. Rules Admin hoặc Operator reviewer không mặc nhiên có quyền này.
- Assignment chỉ nhận `tournamentInstanceId`, `operatorUserId` và `Idempotency-Key`; không nhận client claims về tier, verification, policy, score hay source. Staff không tự phân công cho mình.
- Target cần account ACTIVE, current Community/Operator rules, approved application, ACTIVE Operator profile, scoped current qualification chưa hết hạn, reviewed reliability và không có sanction chặn.
- Policy/scope/window phải có thật, bất biến và phù hợp Game/GameMode/rule. Provider chưa cấu hình không đáp ứng verification bắt buộc. Không dùng projection hardcoded `v1` làm eligibility evidence.
- Availability phải phủ busy window. Chặn participant cùng giải, trùng lịch Player/Operator, legacy assignment/roster thiếu commitment; một instance chỉ có một reserved/live primary.
- Completion chỉ từ ACTIVE khi tournament COMPLETED; audit/key/state/reliability fact/commitment release trong cùng transaction. Retry không tạo hiệu ứng trùng, không tự tăng tier/điểm hoặc chi commission.

[OpenAPI draft](../api/proposals/local-assignment-hardening.yaml) · [CCR-013](../api/proposals/CCR-013-assignment-hardening.md) · [Bằng chứng và các gap v2.5](../updates/2026-10-20-assignment-hardening-v2.5.md).

## Kiểm thử an toàn trước

Yêu cầu PostgreSQL 18 native tại đường dẫn trong script, Node dependencies và Redis loopback hoạt động. Không dùng database thật làm fixture.

```powershell
$env:RUN_LOCAL_OPERATOR_INTEGRATION='1'
$env:RUN_LOCAL_SLICES_ROLLOUT_AUDIT='1'
$env:RUN_LOCAL_ASSIGNMENT_INTEGRATION='1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
```

Script tạo cluster riêng cổng **55432**, database `tournament_test`, áp toàn bộ migrations vào cluster này, chạy test và dừng đúng cluster do nó tạo. Artifact được giữ lại trong thư mục temp để kiểm tra. Không đổi kết nối hoặc migrate database `tournament` tại cổng 5432. Nếu cổng bận, xác định tiến trình trước; không kill tiến trình lạ.

Integration có fixture staff/policy/profile/availability rõ ràng **chỉ trong database test**. Ca hợp lệ dùng sandbox policy không yêu cầu verification; không tạo giả provider evidence và không kích hoạt user thực.

## Tool quản lý staff — chỉ dùng sau migration/release được duyệt

**Chưa chạy các lệnh cấp quyền dưới đây lên `tournament` lúc này.** Tool cần migration 0022 đã được duyệt và áp dụng, local Auth được cấu hình an toàn, migration connection loopback và tài khoản có sẵn đã xác minh email/ACTIVE.

```powershell
# Đăng ký MFA staff và đúng capability đã được quyết định cấp
npm.cmd run staff:manage-local -- --capabilities=OPERATOR_ASSIGNMENT

# THAY THẾ toàn bộ capability, không cộng thêm ngầm; xóa mọi proof MFA staff
npm.cmd run staff:manage-local -- --set-capabilities --capabilities=OPERATOR_ASSIGNMENT,TOURNAMENT_OPERATIONS

# Thu hồi toàn bộ staff capability/proof, không ảnh hưởng reviewer/Rules Admin riêng
npm.cmd run staff:manage-local -- --revoke
```

Tool hỏi email tài khoản có sẵn → lý do thay đổi → hiển thị quyền chính xác → yêu cầu gõ `CONFIRM`. Enrollment mới yêu cầu chứng minh TOTP. Không tự tạo user, restore grant đã revoke, cấp reviewer/Rules Admin hoặc activate Operator.

Khi enroll, secret chỉ được ghi trong file riêng `.cache/staff-enrollment-<id>.txt`, không in token/secret vào log. Giữ ACL Windows riêng tư, nhập vào authenticator, xóa file sau khi enroll; không commit/chia sẻ file này. Audit chỉ lưu reason hash và capability set, không lưu lý do tự do/secret.

Sau đó client có session hợp lệ gọi `POST /api/v1/admin/staff/auth/step-up` với `{ "code": "<TOTP hiện tại>" }`. OTP đã dùng không được replay. Đổi quyền, revoke hoặc proof hết hạn yêu cầu kiểm tra lại; proof không chuyển sang session khác.

## Những gì chưa được mở

- Chưa có UI/publisher cho assignment policy/scope/availability, reviewed reliability và activation. CLI này không tạo các dữ kiện đó; thiếu dữ kiện sẽ bị từ chối.
- Chưa triển khai đủ SELF_REGISTERED/AUTO_ASSIGNED, confirm/lock/check-in, cancel/replacement và commission lifecycle trong contract này.
- Create/join TournamentTeam đang fail closed `REGISTRATION_CONTRACT_NOT_READY` (422) trước khi giữ V: cần contract GameAccount selection và Tournament Terms snapshot/acceptance. Không thêm env bypass hoặc chọn đại GameAccount để mở tạm.
- Chưa chứng nhận các admin Event/Reward/Compliance, no-show, evidence, BR và profile/privacy theo v2.5. Xem report trước rollout.
