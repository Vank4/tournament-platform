# Backend GameAccount cục bộ — CCR-009

Phần backend tiếp theo của VSL-01, chưa nối giao diện hoặc dịch vụ publisher. Anh chưa cần cấp quyền Admin hay thử UI trong bước này. [Contract](../api/proposals/CCR-009-local-game-accounts.md) · [OpenAPI draft-local](../api/proposals/local-game-accounts.yaml).

## Đã triển khai

| API | Quyền và kết quả |
| --- | --- |
| GET /api/v1/games | Session hợp lệ, email đã xác minh; tối đa 100 game enabled và server policy đã hiệu lực |
| GET /api/v1/users/me/game-accounts | Chỉ tài khoản game của actor từ token; tối đa 100 mục |
| POST /api/v1/users/me/game-accounts | ACTIVE + nội quy cộng đồng/Player hiện hành + Idempotency-Key; tạo liên kết UID chưa xác minh |
| PATCH /api/v1/users/me/game-accounts/{id} | Cùng điều kiện tạo; chỉ sửa IGN của actor, kiểm tra expected_revision và Idempotency-Key |

Các route vẫn chỉ bật với `AUTH_LOCAL_ENABLED=true` trong development/test. Không nhận `user_id`, password game, trạng thái xác minh hay timestamp từ client. `RESTRICTED` vẫn được đọc hồ sơ và chấp nhận nội quy, nhưng không tạo/sửa GameAccount. Banned/suspended/session bị thu hồi bị chặn ngay.

UID là chuỗi phân biệt hoa/thường, không tự đổi sang số hay xóa số 0 đầu. Unique theo game/server/UID toàn platform. Các trường owner/game/server/UID/policy reference/created_at bất biến ở DB; PATCH chỉ đổi IGN và tăng revision. IGN trim + NFC, 1–64 Unicode code points, không ký tự điều khiển/định dạng/surrogate. Không thu thập mật khẩu game.

Mọi tài khoản đều **UNVERIFIED**. Chưa có endpoint tự xác minh, adapter publisher, manual-verifier workflow hay game verification claim. GameAccount tạo được không có nghĩa đủ điều kiện thi đấu; registration sau này phải kiểm tra đúng yêu cầu và snapshot định danh/IGN/verification/rule policy.

## Danh mục và chính sách UID

Migration `0009_local_game_accounts.sql` không seed game, server hoặc policy. `GET /games` trả `[]` khi chưa có danh mục được duyệt; không thay bằng game giả. Backend quản trị catalog/GameMode/publisher policy sẽ là phần tiếp theo; không hướng dẫn sửa SQL để sử dụng chức năng.

Hai primitive kiểm tra UID trong contract local: DECIMAL (1–32 số ASCII) và ASCII_TOKEN (1–128 ký tự chữ/số ASCII, `_`, `-`). **Đây không phải xác nhận định dạng UID Liên Quân/Free Fire.** Mỗi server phải có policy đã được duyệt và tới thời điểm hiệu lực; thiếu/disabled/future policy thì fail closed. Số account mỗi game và normalization game-specific cần review trước production.

## Body và kết quả mutation

POST chỉ nhận:

```json
{
  "game_id": "<UUID từ GET /games>",
  "server": "<server từ catalog>",
  "uid": "<UID đúng chính sách server>",
  "ign": "<tên hiển thị>"
}
```

PATCH chỉ nhận:

```json
{
  "ign": "<tên hiển thị mới>",
  "expected_revision": 1
}
```

Header `Idempotency-Key` nên là UUID ngẫu nhiên, không dùng email/UID/tên làm key. Cùng key và cùng body đã chuẩn hóa dùng cho retry; khác body trả 409. PATCH scope bao gồm account UUID. POST thành công/trả lại receipt cũ là 201; PATCH là 200.

Mutation trả `data={id,revision,verification_state:"UNVERIFIED"}`. GET trả chi tiết hiện hành. Receipt không có UID/IGN để không lưu PII vào generic idempotency record; retry trả revision ban đầu, không giả đó là revision hiện tại. Client dùng GET nếu cần bản mới nhất. Session, sanction và nội quy hiện hành vẫn được kiểm tra trước replay.

Mỗi lần tạo/sửa và Audit/idempotency receipt nằm trong cùng transaction; lỗi ghi Audit rollback tất cả. Trùng UID giữa hai actor chỉ một transaction thành công. Foreign account UUID khi PATCH trả 404. Audit chỉ lưu UUID game/account và revision, không UID/IGN/token/password. Không thêm event chưa được duyệt vào transport.

## Backend automated verification

Đã có domain/DTO/contract tests và HTTP integration với PostgreSQL thật, Redis thật, Mailpit. Fixtures chỉ nằm trên database riêng hậu tố `_test`, không ghi vào `tournament`:

```powershell
$env:RUN_LOCAL_AUTH_INTEGRATION = '1'
$env:RUN_LOCAL_GAME_ACCOUNT_INTEGRATION = '1'
Remove-Item Env:RUN_LOCAL_ADMIN_BROWSER -ErrorAction SilentlyContinue
./scripts/test-isolated-postgres.ps1
```

Kiểm thử bao gồm onboarding, nội quy thiếu/cũ, UID race, replay/hash conflict, revision race, BOLA, rollback, least-privilege/immutability và policy version bảo toàn. Kiểm thử trình duyệt Admin được để lại sau; không cần thao tác thủ công ở bước backend này.

## Còn lại

GameMode/catalog Admin publishing, game-specific identifier/ownership policies, verification/manual audit, tournament identity snapshots, pagination và fake-wallet foundation chưa hoàn thành. Không coi đây là toàn bộ VSL-01 hoặc bản production.
