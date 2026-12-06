# Quản lý nội quy trên Admin — kiểm thử cục bộ

Chỉ dùng máy phát triển với `AUTH_LOCAL_ENABLED=true`, PostgreSQL `tournament`, Redis và Mailpit. Không dùng bản này cho production. Sau bước cấp quyền một lần, anh soạn/sửa/xuất bản nội quy hoàn toàn trên giao diện, không sửa code hoặc chạy SQL.

## 1. Cập nhật database và chạy API

Trong VS Code, mở **Terminal → New Terminal**, chọn **PowerShell**. Đứng tại `E:\tournament\TournamentPlatform`:

```powershell
npm.cmd run db:migrate
npm.cmd run dev:api
```

Giữ Terminal này chạy. Migration `0008_local_admin_rules.sql` chỉ tạo cấu trúc/quyền runtime, không tạo Admin và không thêm nội quy giả. `.env` đã thiết lập cho Auth local; không đưa lên GitHub.

## 2. Cấp quyền Admin nội quy một lần

Chuẩn bị tài khoản của anh đã đăng ký, xác minh email và đang ACTIVE. Có thể làm theo [đăng ký/xác minh cục bộ](local-auth.md). Đừng dùng tài khoản test tự động.

1. Bấm dấu **+** ở thanh Terminal để mở PowerShell mới.
2. Chạy `npm.cmd run admin:bootstrap-local`.
3. Tại `Email of an existing verified ACTIVE local account:`, nhập email tài khoản anh muốn cấp quyền, rồi Enter. Không có tài khoản nào được tự chọn.
4. Terminal in đường dẫn `.cache/admin-enrollment-....txt`. Trong VS Code, bấm **Ctrl+P**, dán đường dẫn đó, Enter để mở riêng trên máy.
5. Mở ứng dụng Authenticator anh đang dùng, chọn **Thêm tài khoản → Nhập khóa thiết lập**. Tên: `Tournament Local / Rules Admin`; khóa: dòng `Secret` trong file; loại **Theo thời gian**, mã 6 số, chu kỳ 30 giây. Không gửi khóa/mã cho người khác.
6. Quay lại Terminal, nhập mã 6 số hiện tại vào câu hỏi xác nhận, Enter. Chỉ cấp quyền khi mã đúng.
7. Chờ sang mã 6 số kế tiếp trước khi đăng nhập Admin (mã vừa xác nhận không được dùng lại).
8. Đóng file khóa và xóa đúng file enrollment vừa tạo bằng Explorer sau khi đã lưu Authenticator. File chứa bí mật, không phải tài liệu dự án; trên Windows kế thừa ACL của workspace. Không để trong thư mục chia sẻ/đồng bộ công khai.

Quyền này chỉ quản lý nội quy onboarding, không cấp tài chính/moderation/System Admin. Chạy lại với tài khoản đã có grant sẽ từ chối ghi đè. Khôi phục/đổi MFA và UI quản trị quyền chưa triển khai; không tự sửa DB để bỏ qua MFA.

## 3. Mở giao diện quản lý

Trong Terminal mới:

```powershell
npm.cmd run dev:admin
```

Mở **http://127.0.0.1:4200/rules**. API mặc định `http://127.0.0.1:3000/api/v1`; cổng Admin đã cố định riêng theo [Frontend Quickstart](../frontend/quickstart.md). Link “Nội quy · Backend cục bộ thật” trên sidebar dashboard cũng mở trang này. Danh tính/chỉ số dashboard mẫu không phải quyền Admin thật.

1. Nhập **Email**, **Mật khẩu** và **Mã xác thực MFA** từ Authenticator.
2. Bấm **Đăng nhập và xác minh MFA**.
3. Token chỉ lưu trong bộ nhớ trang; refresh trình duyệt cần đăng nhập lại. Access token và MFA có hiệu lực tối đa 15 phút; trang chưa tự refresh token. Khi hết hạn, đăng xuất/đăng nhập lại bằng mã mới.

## 4. Tạo, xem trước và xuất bản

1. Bấm **+ Bản mới**.
2. Chọn **Loại nội quy**: cộng đồng, ứng xử Player hoặc ứng xử Operator. Đây là nội quy nền tảng/ứng xử, chưa phải luật thi đấu game.
3. Nhập **Phiên bản** chưa dùng, ví dụ `2026.10.1`, và **Nội dung** đã được duyệt. Không có nội quy pháp lý mẫu tự động. Tối đa 60 KB UTF-8, văn bản thuần.
4. Bấm **Lưu bản nháp**. Bước này chưa đổi nội quy đang hiệu lực.
5. Bấm **Xem trước** để kiểm tra nội dung. Có thể chỉnh rồi **Lưu bản nháp** lại. Nội dung hiển thị nguyên văn, không thực thi HTML.
6. Ở **Xuất bản bản nháp đã lưu**, để trống **Hiệu lực từ** nếu muốn áp dụng ngay; hoặc chọn ngày giờ tương lai theo giờ máy. Không được chọn quá khứ; nếu đã có bản hẹn giờ, bản mới phải sau bản đó.
7. Nhập **Lý do / mã yêu cầu thay đổi** để lưu Audit. Không nhập mật khẩu, token, thông tin nhạy cảm.
8. Tích **Đã duyệt nội dung và xác nhận xuất bản bất biến**.
9. Bấm **Xuất bản phiên bản**. Chỉ bản đã lưu, đủ xác nhận và lý do mới được xuất bản.
10. Mở mục **Lịch sử phiên bản** phía dưới để đọc nội dung, thời điểm hiệu lực và SHA-256. Bản đã xuất bản khóa chỉnh sửa. Muốn thay đổi: **+ Bản mới**, dùng phiên bản khác, làm lại quy trình.

Khi phiên bản mới tới thời điểm hiệu lực, người dùng phải chấp nhận phiên bản/hash mới trước các hoạt động được bảo vệ. Acceptance cũ không bị xóa. UI chỉ hiển thị 100 mục gần nhất; database vẫn giữ toàn bộ lịch sử. Hiện chưa có thông báo/realtime nhắc người dùng hay hủy lịch xuất bản.

## 5. Khi gặp lỗi

- **401**: access token/session không còn hợp lệ; đăng nhập lại.
- **403**: kiểm tra grant, tài khoản ACTIVE, mã MFA mới chưa dùng, giờ máy đồng bộ và MFA chưa hết hạn.
- **409**: bản nháp đã thay đổi/đã xuất bản hoặc phiên bản trùng/thời điểm không hợp lệ. Bấm **Tải lại dữ liệu**, chọn lại bản nháp; không ghi đè chỉnh sửa của người khác.
- **400**: thiếu lý do, nội dung/phiên bản không hợp lệ, ngày quá khứ hoặc dữ liệu vượt giới hạn.
- **429**: giới hạn thao tác (MFA 5 lần/phút/IP); chờ rồi thử lại.
- **503**: kiểm tra API/Redis/PostgreSQL; khi phụ thuộc lỗi hệ thống không cho vượt qua xác thực.

## Kiểm thử dành cho dev

Sau `npm.cmd run build --workspace @tournament/admin-web`, chạy trên PostgreSQL tạm riêng:

```powershell
$env:RUN_LOCAL_AUTH_INTEGRATION = '1'
$env:RUN_LOCAL_ADMIN_BROWSER = '1'
./scripts/test-isolated-postgres.ps1
```

Browser test dùng Google Chrome có sẵn tại `C:/Program Files/Google/Chrome/Application/chrome.exe`; fixtures chỉ ghi database hậu tố `_test`. Không chạy fixture trên `tournament`. Xem [CCR-008](../api/proposals/CCR-008-local-admin-rules.md) cho contract và các giới hạn còn lại.
