# Operator qualification và quản lý policy/reviewer

Baseline v2.3 · CCR-012 · chỉ môi trường phát triển cục bộ. Chưa chọn nhà cung cấp xác minh danh tính/tuổi/payout; không gọi dịch vụ trả phí, không nhận cờ `verified` từ client và không dùng mock để cấp quyền thật.

## Những phần đã triển khai

| Chức năng | API dưới `/api/v1` | Điều kiện |
| --- | --- | --- |
| Đọc/tạo mode | `GET /games/{id}/modes`, `POST /admin/games/{id}/modes` | Game đã được cấu hình và bật; tạo mode cần policy manager + MFA |
| Đọc/xuất bản onboarding policy | `GET/POST /admin/operator/policies` | Policy manager + MFA; version bất biến, SANDBOX, thời điểm từ database |
| Đọc/xuất bản qualification policy | `GET/POST /admin/operator/qualification-policies` | Policy manager + MFA; đúng Game/GameMode/rule version; ngưỡng và expiry cấu hình |
| Ghi assessment | `POST /admin/operator/applications/{id}/qualification-attempts` | Assessor + MFA; ứng viên APPROVED, ACTIVE, email verified, nội quy hiện hành; không tự chấm mình |
| Xem qualification riêng | `GET /operator/me/qualifications` | Lấy chủ thể từ session; không đọc dữ liệu người khác |

Mọi API trả envelope, `Cache-Control: no-store`, giới hạn tốc độ và từ chối query/body fields không khai báo. Mutation cần `Idempotency-Key`. Các danh sách giới hạn 100; pagination đầy đủ còn là contract gate.

### Qualification không phải một cờ cấp quyền chung

Assessment do nhân sự được cấp quyền ghi lại dưới nguồn `STAFF_ASSESSMENT`, không phải endpoint cho ứng viên gửi điểm. Body gồm `game_id`, `mode_id`, `rule_version`, `score_bp`, `reason`. Điểm nguyên trong 0..10000; passed, policy version, assessed time và expiry do backend tính. Đây là luồng chấm thủ công, chưa phải exam engine hoặc publisher certification.

Policy qualification gồm version, Game/GameMode/rule version, `passing_score`, `expiry_days` (null hoặc 1..3650), reason. Không có ngưỡng mặc định ngầm. Policy mới không ghi đè policy cũ; qualification theo policy cũ được hiển thị không còn effective. Expired qualification hoặc catalog bị tắt cũng không effective. Không tự chuyển qualification giữa game/mode. Attempt bất biến, projection mỗi user/game/mode trỏ vào attempt đạt chuẩn; failed attempt không tự xóa qualification trước đó.

Qualification đạt **không** tạo ACTIVE profile, trust tier, assignment hoặc quyền payout. `can_receive_assignments` vẫn false trong các API CCR-012; activation và assignment phải được nối qua eligibility đầy đủ riêng, không suy luận quyền từ `passed`/`effective`.

### Catalog và migration

Migration `0013_operator_qualification_governance.sql` tạo GameMode dùng chung, metadata `operator_mode_rule` bất biến, policy/attempt/projection qualification và hai cờ quyền nhân sự mặc định false. Không seed catalog, policy, qualification hoặc reviewer. Migration Tournament `0014` trong workspace dùng tiếp catalog này; không sửa/rewrite migration đã áp dụng. Không bắt buộc số migration liên tiếp; 0012 hiện không có trong bộ hiện hành.

Runtime không thể mint grant, đổi quyền nhân sự, sửa policy/attempt hoặc kích hoạt OperatorProfile. Game scope được kiểm tra qua public boundary do Game sở hữu, với catalog locks; Operations không truy vấn bảng Game trực tiếp. Mutation, receipt idempotency, qualification projection và Audit cùng transaction. Audit chỉ lưu reason hash; reason riêng nằm trong assessment, không đưa vào log chung.

## Quản lý reviewer cục bộ — không cần sửa SQL

Chạy từ thư mục gốc trong terminal riêng. Công cụ dùng migration connection cục bộ, yêu cầu tài khoản đã tồn tại; không tự đăng ký hoặc tự nâng quyền. Không chạy các lệnh này như một phần migrations/startup/seed.

```powershell
# Chỉ quyền duyệt application; không quản lý policy hoặc chấm qualification
npm.cmd run operator:reviewer-local

# Đăng ký reviewer mới, có thêm quyền quản lý policy
npm.cmd run operator:reviewer-local -- --policy-manager

# Đăng ký reviewer mới, có thêm quyền assessor
npm.cmd run operator:reviewer-local -- --assessor

# Thay TOÀN BỘ cờ quyền tùy chọn của reviewer hiện tại; chỉ giữ assessor
npm.cmd run operator:reviewer-local -- --set-permissions --assessor

# Bỏ cả hai cờ quyền tùy chọn, vẫn giữ quyền review application
npm.cmd run operator:reviewer-local -- --set-permissions

# Thu hồi reviewer và toàn bộ reviewer session proofs
npm.cmd run operator:reviewer-local -- --revoke
```

1. Nhập email tài khoản cần quản lý và lý do không chứa dữ liệu nhạy cảm.
2. Kiểm tra tóm tắt quyền hiển thị; chỉ nhập `CONFIRM` khi đúng người/đúng quyền. Hủy thì không ghi dữ liệu.
3. Khi enroll mới, mở riêng file `.cache/operator-reviewer-enrollment-<uuid>.txt` được chỉ ra. Thêm vào ứng dụng authenticator, nhập mã 6 số để chứng minh đã enroll. Không gửi file/mã cho người khác; xóa file sau khi enroll. Trên Windows, file kế thừa ACL workspace, cần giữ thư mục riêng tư.
4. Chờ mã mới rồi gọi `POST /admin/operator/auth/step-up`; proof MFA chỉ có hiệu lực 15 phút trong session đó. Permission change sẽ xóa tất cả proofs, buộc step-up lại.

`--set-permissions` thay toàn bộ optional flags, không cộng dồn ngầm; có thể kết hợp cả `--policy-manager --assessor` nếu chủ đích cấp cả hai. Không overwrite secret khi enroll trùng. Reviewer đã revoked không được phục hồi bằng đổi flags. Production enrollment/recovery/RBAC và giao diện quản lý reviewer vẫn cần workflow riêng. `admin:bootstrap-local` chỉ cấp Rules Admin, không thay cho reviewer/assessor/policy manager.

## Verification khi chưa có nhà cung cấp

`IdentityVerificationPort` chỉ mô tả bằng chứng tối thiểu: đúng chủ thể, policy version, provider, opaque reference, flags và thời hạn. Adapter chưa cấu hình trả null. Bộ kiểm tra từ chối thiếu bằng chứng, sai chủ thể/policy, hết hạn hoặc thiếu flag bắt buộc. Đây là **cổng tích hợp và guard**, chưa phải KYC/payout verification thực, chưa phải kho lưu evidence hay webhook provider.

Không có public callback cho client/staff gửi cờ xác minh, không thu ảnh CCCD/selfie/tài khoản ngân hàng. Khi chọn nhà cung cấp, phải bổ sung adapter kiểm chứng chữ ký, chống replay, mapping/revocation/expiry, lưu tối thiểu và policy quyền riêng tư. Không chỉ bật một biến môi trường để bỏ qua các bước đó.

## Kiểm thử và phạm vi bàn giao

Snapshot 15/10/2026: migration 0013 đã có tại `tournament`, không có seed. Vòng cuối toàn bộ `npm test` và 5 bộ tích hợp PostgreSQL đạt. Readiness toàn workspace chưa đạt vì các migrations 0014..0020 đang pending. Xem [bằng chứng hiện hành](../updates/2026-10-15-operator-qualification.md). Không hiểu việc qualification vượt kiểm thử là tất cả services trong workspace đã sẵn sàng.

Chạy theo [hướng dẫn integration Operator](local-operator-onboarding.md#verification), với `RUN_LOCAL_OPERATOR_INTEGRATION=1`. Fixture chỉ trong `_test`; không tự cấp quyền reviewer trong `tournament`, không thử UI Admin. Test dùng CLI thực để enroll/confirm/cancel/replace/revoke và kiểm tra quyền/MFA sau thay đổi. Secret enrollment do test tạo được xóa sau tương tác; artifacts PostgreSQL tạm được giữ và cluster được dừng.

Xem [tiến độ hiện hành](../backend-progress.md), [CCR-012](../api/proposals/CCR-012-operator-qualification-policy.md), [OpenAPI draft](../api/proposals/local-operator-qualification.yaml). Kết quả unit không chứng minh các module Tournament/Season mới đã tích hợp hoặc an toàn để bật production.
