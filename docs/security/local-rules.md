# Identity & Rules — thử nghiệm cục bộ

Phạm vi: nối Rules với Auth/session cục bộ, không publish contract production hay tự tạo nội quy pháp lý. Contract: [CCR-007](../api/proposals/CCR-007-local-rules.md), [OpenAPI cục bộ](../api/proposals/local-rules.yaml).

## API đã nối

| API | Kết quả |
| --- | --- |
| GET /api/v1/rules | Văn bản hiện hành, phiên bản, SHA-256, ngày hiệu lực, required và content_ref |
| GET /api/v1/users/me/rule-acceptances | Lịch sử chỉ của người dùng lấy từ session |
| POST /api/v1/users/me/rule-acceptances | Ghi chấp nhận đúng version/hash; gửi trùng trả bản ghi/thời điểm cũ |

Các API này yêu cầu session local hợp lệ và email đã xác minh, nhưng không yêu cầu đã chấp nhận nội quy trước đó. Client không được gửi user_id, accepted_at hay trường khác ngoài rule_type/rule_version/content_hash. Metadata actor/time do server xác định. Lịch sử phiên bản cũ không đồng nghĩa còn đủ điều kiện hoạt động.

## Cập nhật và tự đọc API

Trong PowerShell tại thư mục gốc:

```powershell
npm.cmd run db:migrate
npm.cmd run build --workspace @tournament/api
npm.cmd run check:readiness
```

Migrations hiện đến 0007. Khởi động lại API bằng Ctrl+C tại đúng terminal API, rồi `npm.cmd run dev:api`. Đăng nhập lại theo [hướng dẫn Auth](local-auth.md) để lấy `$authBase` và `$authHeaders` mới, vì token đã logout không dùng lại được.

```powershell
$documents = Invoke-RestMethod -Uri "$authBase/rules" -Headers $authHeaders
$documents.data
$history = Invoke-RestMethod -Uri "$authBase/users/me/rule-acceptances" -Headers $authHeaders
$history.data
```

Nếu data=[]: database chưa có nội quy được xuất bản; không coi đó là đủ điều kiện hoạt động. Migrations không seed nội quy demo/pháp lý vào tournament. Nội dung giả chỉ nằm trong database *_test của integration.

Khi có văn bản COMMUNITY_RULES đã được duyệt, chọn và đọc trước khi chấp nhận:

```powershell
$communityRule = $documents.data | Where-Object { $_.rule_type -eq 'COMMUNITY_RULES' }
if (-not $communityRule) { throw 'Chua co COMMUNITY_RULES hien hanh; dung tai day.' }
$communityRule.content
```

Chỉ sau khi anh đã đọc và đồng ý, chạy:

```powershell
$acceptBody = @{
  rule_type = $communityRule.rule_type
  rule_version = $communityRule.rule_version
  content_hash = $communityRule.content_hash
} | ConvertTo-Json
$accepted = Invoke-RestMethod -Uri "$authBase/users/me/rule-acceptances" -Method Post `
  -Headers $authHeaders -ContentType 'application/json' -Body $acceptBody
$accepted.data
```

Gửi lại cùng body khi văn bản vẫn hiện hành sẽ trả accepted_at cũ, không tăng version hoặc ghi event/Audit lần nữa. Không chỉnh bảng acceptance/Audit bằng pgAdmin để vượt điều kiện.

## Phân biệt lỗi

- 400: DTO không đúng, hash/type không hợp lệ, hoặc tự gửi actor/thời gian.
- 401: chưa đăng nhập, JWT không hợp lệ, session hết hạn/bị thu hồi.
- 403: tài khoản bị đình chỉ hoặc cấm vĩnh viễn.
- 422 REQUIRED_RULE_NOT_ACCEPTED: thiếu điều kiện bắt buộc, version cũ/chưa có hiệu lực hoặc hash không đúng. Client đọc lại rules và xin chấp nhận mới; không tự chọn version thay người dùng.
- 503: metadata hiện hành thiếu nội dung hoặc dependency lỗi; không dùng phiên bản cũ thay thế.
- 429: vượt rate limit local, chờ hết cửa sổ 60 giây.

## Ranh giới cho developer

LocalRulesService.withEligibility(authorization, requiredTypes, work) luôn yêu cầu COMMUNITY_RULES và bổ sung các loại caller yêu cầu. Player participation phải thêm PLAYER_CODE_OF_CONDUCT; Operator assignment phải thêm OPERATOR_CODE_OF_CONDUCT. Helper kiểm tra session/account rồi khóa các loại nội quy theo thứ tự ổn định, kiểm tra bản hiện hành/version/hash và chạy work trong cùng transaction. Callback phải dùng transaction được truyền vào, không pool khác hay side effect ngoài transaction.

Đây chỉ là prerequisite cho các command tương lai, chưa có gameplay/Operator assignment endpoint để gắn vào. Nó không cấp role, không thay resource authorization hay chính sách capability của RESTRICTED, không tự authorize tài chính. Không gắn gate vào login/profile/logout/đọc hoặc chấp nhận nội quy, tránh chặn luồng khắc phục.

PublishRule production chưa triển khai. CCR-008 đã thêm quản lý nội quy **cục bộ** qua Admin Web `/rules`: bản nháp → xem trước → xuất bản, quyền RULES_ADMIN và MFA do server kiểm tra. Migration `0008` bổ sung quyền runtime chỉ chèn nội dung/metadata; không cấp UPDATE/DELETE bản đã xuất bản. Publication dùng cùng khóa identity-rule và transaction cho metadata, văn bản/hash và Audit; không sửa bản cũ và không seed nội quy pháp lý. Xem [hướng dẫn Admin từng bước](local-admin-rules.md).

## Kiểm thử

```powershell
npm.cmd test
npm.cmd run typecheck
$env:RUN_LOCAL_AUTH_INTEGRATION='1'
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
Remove-Item Env:RUN_LOCAL_AUTH_INTEGRATION
```

Integration dùng PostgreSQL thử nghiệm riêng + Redis/Mailpit thật; các rule fixture có nhãn TEST FIXTURE ONLY, không phải điều khoản được duyệt. Bao phủ missing/stale/future/hash mismatch, giả actor/time, gửi trùng đồng thời, version/event duy nhất, lịch sử đúng actor, đổi phiên bản mất eligibility, rollback command lỗi, thiếu nội dung mới không fallback, immutable/hash CHECK, session bị thu hồi và tài khoản bị khóa. RULE_ACCEPTED vẫn nằm Outbox nội bộ; transport chưa bật.
