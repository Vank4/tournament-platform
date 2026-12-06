# Qualification / policy / reviewer — 15/10/2026

## Đã triển khai trong CCR-012

- Qualification lưu thật theo Game/GameMode/rule/policy; assessment do staff được cấp quyền, threshold và expiry do policy, không tự gửi cờ passed/verified. Attempt bất biến, receipt idempotent, projection riêng từng scope; policy mới hoặc catalog bị tắt làm evidence cũ không effective. Passed/effective không đồng nghĩa quyền assignment.
- API đọc/xuất bản onboarding và qualification policies, version bất biến và thời gian DB; policy manager + session MFA. Reviewer không mặc nhiên là policy manager hoặc assessor, không nhận quyền từ Rules Admin.
- CLI enroll/đổi toàn bộ optional permissions/thu hồi reviewer, có xác nhận người vận hành, TOTP enrollment và Audit. Thay quyền/thu hồi xóa mọi reviewer MFA proof; không phục hồi grant revoked. Nhánh hủy trước kết nối không treo hoặc ghi dữ liệu.
- Cổng IdentityVerificationPort tối thiểu và default adapter trả null; kiểm tra chủ thể/policy/thời hạn/flags. Anh xác nhận chưa chọn nhà cung cấp. Chưa có KYC/provider callback/storage thực; không gọi dịch vụ trả phí, không dùng mock để cấp quyền, không kích hoạt profile/trust từ qualification.
- GameMode dùng chung được đặt ở migration 0013 trước migration Tournament 0014 đang có trong workspace. Không sửa migrations đã áp dụng, không seed catalog/policy/reviewer. Operations dùng public Game scope, không truy vấn Game tables trực tiếp.

## Bằng chứng và giới hạn

- 5 bộ tích hợp PostgreSQL thực đạt: Foundation; Auth/Rules/Admin authoring; GameAccount; Wallet; Operator application + qualification/policies + CLI reviewer lifecycle. Fixture chỉ trong `_test`, PostgreSQL tạm được dừng. CLI test enrollment secret được xóa sau tương tác; không xóa dữ liệu người dùng.
- 27 unit tests có liên quan trực tiếp đạt; 11 contract tests/lint đạt; workspace typecheck và API build đạt.
- Vòng cuối `npm test` toàn workspace **đạt**: 123 Node tests (100 API, 11 contracts, 5 migration runner, 5 Worker, 2 Realtime). Lượt rà soát ban đầu có lỗi CompetitiveStats `0 !== 1` ngoài CCR-012; chạy lại sau thay đổi workspace thì Season subset và toàn bộ suite đều đạt. Trong lượt qualification này không sửa Season/Engagement hoặc assertions của phần đó. Unit success vẫn không thay thế integration/security review các slice mới.
- Migration `0013_operator_qualification_governance.sql` đã áp dụng vào `tournament` qua migration runner/role; schema history gồm 0001..0011 và 0013. Không tạo test user, reviewer/grant, qualification hoặc policy tại database này.
- **Readiness tổng thể hiện chưa đạt**: code workspace yêu cầu migrations 0014..0020 của Tournament/Moderation/Season, nhưng các migration đó còn pending ở `tournament`. Chỉ migration thuộc CCR-012 được áp dụng trong lượt này; không lẫn việc rollout các slice khác. Không dùng `npm run db:migrate` không giới hạn như một bước "chỉ cập nhật qualification", vì nó sẽ áp dụng cả phần pending ngoài scope.
- Không thử UI Admin/Operator; không claim activation/assignment hay production readiness. Các services Tournament/assignment/review mới bên ngoài CCR-012 cần security/integration review riêng trước khi bật; qualification API không tự nối/chứng nhận các luồng đó.

## Bước tiếp

1. Rà soát và kiểm thử đồng bộ các slice 0014..0020, bao gồm nối hard qualification/verification/current rules vào assignment, rồi quyết định rollout để readiness tổng thể đạt.
2. Chốt activation/qualification revocation và production permission/recovery workflow; không tự cấp ACTIVE/PROBATION từ một flag hoặc điểm pass.
3. Khi anh chọn nhà cung cấp verification: bổ sung provider-specific authentication, anti-replay, evidence expiry/revocation, retention/privacy và kiểm thử adapter. Cổng chưa cấu hình phải tiếp tục từ chối evidence bắt buộc.

Hướng dẫn: [qualification và reviewer](../security/local-operator-qualification.md), [CCR-012](../api/proposals/CCR-012-operator-qualification-policy.md), [OpenAPI](../api/proposals/local-operator-qualification.yaml).
