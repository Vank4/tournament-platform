# Thử nghiệm Auth/session cục bộ

Đây là bản thử nghiệm Player Auth, không phải cấu hình production. Chỉ bật trong development/test; API khi bật chỉ lắng nghe 127.0.0.1. Không có chức năng đăng nhập staff/MFA, cấp quyền Operator/Admin, tài chính hay xác thực realtime. Contract riêng: [CCR-006](../api/proposals/CCR-006-local-auth.md).

Sau khi đăng nhập, [Rules cục bộ](local-rules.md) cung cấp API đọc nội quy và lịch sử/chấp nhận đúng version/hash; cần nội dung thật được duyệt, không seed điều khoản giả vào tournament.

## Đã triển khai

| Chức năng | Endpoint |
| --- | --- |
| Đăng ký, chưa tự đăng nhập | POST /api/v1/auth/register |
| Xác minh email bằng token trong body | POST /api/v1/auth/verify-email |
| Gửi lại token, vô hiệu token cũ | POST /api/v1/auth/resend-verification |
| Đăng nhập sau xác minh | POST /api/v1/auth/login |
| Xoay vòng refresh token | POST /api/v1/auth/refresh |
| Xem hồ sơ của mình | GET /api/v1/users/me |
| Thu hồi session hiện tại | POST /api/v1/auth/logout |
| Thu hồi mọi session | POST /api/v1/auth/logout-all |

Access token 15 phút; refresh session 30 ngày tuyệt đối, không kéo dài mỗi lần refresh; verification 30 phút, dùng một lần. Mật khẩu Argon2id; refresh/verification lưu hash. Dùng lại refresh token thu hồi cả family; frontend phải single-flight refresh. Mọi request xác thực đọc trạng thái session/account từ PostgreSQL. Tài khoản chưa xác minh không được đăng nhập trong bản thử nghiệm.

## Bật và chạy

1. Bấm Start của Windows, tìm Docker Desktop, mở và chờ Engine running.
2. Trong VS Code, bấm Terminal > New Terminal.
3. Chạy:

```powershell
Set-Location 'E:\tournament\TournamentPlatform'
docker compose -f infra/docker/compose.yaml up -d --no-deps --wait redis mailpit
node scripts/configure-local-auth.mjs
npm.cmd run db:migrate
npm.cmd run build --workspace @tournament/api
node scripts/check-local-auth.mjs
```

Script cấu hình chỉ bật cờ local và tạo signing key riêng trong .env bị gitignore; giữ nguyên database URLs. Không gửi .env/token/mật khẩu qua chat hay commit Git. Redis và Mailpit chỉ mở cổng trên máy. Mailpit không cấu hình relay và không gửi email thật.

4. Nếu API cũ đang chạy, quay lại đúng Terminal chạy API đó và bấm Ctrl+C. Không kết thúc một process không rõ chủ sở hữu. Sau đó chạy:

```powershell
npm.cmd run dev:api
```

5. Giữ terminal mở. Trình duyệt mở http://localhost:3000/api/v1/ready; PostgreSQL và Redis phải là ok.
6. Mở tab mới tại http://localhost:8025: đây là hộp thư Mailpit. Không thể quản lý Redis/email bằng pgAdmin.

## Tự thử đăng ký → xác minh → đăng nhập

Mở Terminal thứ hai bằng Terminal > New Terminal. Dùng email thử riêng; token không gửi email thật:

```powershell
$authBase = 'http://localhost:3000/api/v1'
$demoEmail = 'demo-' + [guid]::NewGuid().ToString('N') + '@example.com'
$demoPassword = 'LocalOnly-Demo-2026!'
$registration = @{ email=$demoEmail; username='demo_player'; password=$demoPassword } | ConvertTo-Json
$created = Invoke-RestMethod -Uri "$authBase/auth/register" -Method Post -ContentType 'application/json' -Body $registration
$created.data
```

Kết quả email_verified=false là đúng. Mật khẩu mẫu chỉ dành cho tài khoản demo, không dùng cho tài khoản thật.

Trong Mailpit:

1. Bấm Refresh nếu chưa thấy thư.
2. Bấm thư có tiêu đề Tournament — local email verification, kiểm tra người nhận đúng email demo.
3. Sao chép token 64 ký tự trong nội dung thư, không chia sẻ nó.
4. Quay lại Terminal, chạy lệnh dưới đây rồi dán token tại ô nhập ẩn:

```powershell
$verificationSecret = Read-Host 'Dan token tu Mailpit' -AsSecureString
$verificationToken = [System.Net.NetworkCredential]::new('', $verificationSecret).Password
$verified = Invoke-RestMethod -Uri "$authBase/auth/verify-email" -Method Post -ContentType 'application/json' -Body (@{ token=$verificationToken } | ConvertTo-Json)
$verificationToken = $null
$verificationSecret.Dispose()
$verified.data
```

Đăng nhập và xem hồ sơ; không in token ra terminal:

```powershell
$loginBody = @{ email=$demoEmail; password=$demoPassword } | ConvertTo-Json
$sessionResult = Invoke-RestMethod -Uri "$authBase/auth/login" -Method Post -ContentType 'application/json' -Body $loginBody
$authHeaders = @{ Authorization='Bearer ' + $sessionResult.data.access_token }
$profile = Invoke-RestMethod -Uri "$authBase/users/me" -Headers $authHeaders
$profile.data
```

Xoay vòng rồi đăng xuất:

```powershell
$rotated = Invoke-RestMethod -Uri "$authBase/auth/refresh" -Method Post -ContentType 'application/json' -Body (@{ refresh_token=$sessionResult.data.refresh_token } | ConvertTo-Json)
$authHeaders = @{ Authorization='Bearer ' + $rotated.data.access_token }
$loggedOut = Invoke-RestMethod -Uri "$authBase/auth/logout" -Method Post -Headers $authHeaders
$loggedOut.data
```

Gọi users/me với token vừa đăng xuất sẽ nhận 401. Không thử lại refresh token cũ nếu không chủ ý kiểm tra thu hồi family. Thử quá nhiều lần trong 60 giây có thể nhận 429: chờ cửa sổ rate limit, không xóa Redis để lách kiểm soát.

Tài khoản demo do anh tạo nằm trong tournament, không tự xóa. Email thử của integration thuộc database *_test riêng và có thể còn trong Mailpit; Mailpit không có volume lâu dài, thư có thể mất khi container được tạo lại.

## Chạy kiểm thử tự động

```powershell
npm.cmd test
npm.cmd run typecheck
$env:RUN_LOCAL_AUTH_INTEGRATION='1'
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
Remove-Item Env:RUN_LOCAL_AUTH_INTEGRATION
```

Wrapper tạo cluster PostgreSQL thử nghiệm riêng trên 55432, chạy Foundation + Auth integration với Redis/Mailpit thật rồi dừng cluster; không ghi tài khoản thử vào tournament. Cần native PostgreSQL 18 tại đường dẫn trong script; không đổi DATABASE_URL integration sang tournament. Artifacts thử nghiệm được giữ lại, không xóa tự động.

Nếu SMTP lỗi sau đăng ký, tài khoản đã commit: dùng resend-verification với email đó để tạo/gửi token mới; đăng ký lại cùng email sẽ báo trùng. Mailpit chỉ mô phỏng nhận thư, không chứng minh sở hữu email ngoài đời. Trước production cần review policy, MFA/recovery, email delivery bền vững, signing-key lifecycle, anti-abuse và client token storage; các business event/RuleAcceptance capability gates còn chưa tích hợp.
