# Dependency audit — 29/10/2026

**Cập nhật 30/10/2026: đã vá, `npm audit --json` hiện báo 0 vulnerabilities.** Anh đã cho phép kiểm tra registry và yêu cầu triển khai bản vá. Cập nhật cùng major, không dùng `audit fix --force`: Nest core/common/testing/adapters 12.3.2; body-parser 2.4.0; multer 2.5.0; qs 6.17.1; Nodemailer 10.3.1. Manifest đặt floor Nest ^12.3.2 và Nodemailer ^10.1.4; lockfile giữ phiên bản resolve cụ thể.

Lockfile sau vá SHA-256: `7160d733b8957e53f8fcf01d858d6c4f16821621b12f6dcc18f2d6c189278643`. Regression parser đã kiểm tra request gzip có trailing bytes không làm chết process, request thường/nén hợp lệ và giữ nguyên raw bytes của JSON callback. Workspace typecheck, API build và Auth/Mailpit integration đã đạt trong lượt kiểm thử tương thích; xem tiến độ backend để biết kết quả tổng hợp mới nhất. Audit 0 không thay thế release gate hoặc chứng minh mọi luồng nghiệp vụ đã hoàn tất.

Phần bên dưới giữ **snapshot trước vá ngày 29/10**, không phải số cảnh báo hiện hành.

## Kết quả

| Phạm vi | Critical | High | Moderate | Low | Package bị ảnh hưởng |
| --- | ---: | ---: | ---: | ---: | ---: |
| `npm.cmd audit --omit=dev --json` | 0 | 3 | 2 | 0 | 5 |
| `npm.cmd audit --json` | 0 | 3 | 2 | 0 | 5 |

Hai lệnh trả exit code 1 vì tìm thấy cảnh báo, không phải lỗi kết nối registry. Số liệu đếm package theo npm, bao gồm ảnh hưởng lan truyền qua dependency cha; không phải năm lỗ hổng độc lập. Có sáu advisory trực tiếp, trong đó ba advisory thuộc Nodemailer. Không có critical trong snapshot này không phải chứng nhận an toàn hoặc phê duyệt rollout.

Snapshot lockfile SHA-256: `775cd685f8b49994be8dcc74d794fdbe8d0febb31fcb64d3d51a726927ad73a0`. Cần audit lại nếu lockfile thay đổi.

| Package trong lockfile | Mức npm | Nguồn cảnh báo / phiên bản vá | Đối chiếu backend hiện tại |
| --- | --- | --- | --- |
| `body-parser` 2.3.0 | High | [Compressed body DoS](https://github.com/advisories/GHSA-27r3-jxmh-p828), vá 2.4.0 trên nhánh 2.x | API dùng `NestFactory.create(..., {rawBody:true})`, không cấu hình tắt inflate. Suy luận từ bootstrap và advisory: đường parser mặc định có liên quan, cần ưu tiên sửa; đây chưa phải kết quả chạy exploit. Auth/provider gate không thay thế việc vá parser trước routing. |
| `multer` 2.4.0 | High | [Async fileFilter teardown DoS](https://github.com/advisories/GHSA-q7qp-rjg7-q26m), vá 2.5.0 | Không tìm thấy upload interceptor, `multer` hoặc async `fileFilter` trong mã API/Worker/Realtime khi rà tĩnh. Chưa thấy đường khai thác theo điều kiện advisory; package vẫn cần vá, không được coi là miễn nhiễm. |
| `@nestjs/platform-express` 12.1.2 | High, kế thừa | npm xác định ảnh hưởng qua `multer`; không phải một advisory độc lập thứ ba ở mức High | Là adapter HTTP trực tiếp của API. Cần chọn bản cập nhật tương thích đồng bộ với Nest và kiểm tra dependency được resolve, thay vì chỉ đổi số phiên bản cha. |
| `nodemailer` 10.1.0 | Moderate | [Nested comment](https://github.com/advisories/GHSA-8c8m-p3m8-cjg8), [address group](https://github.com/advisories/GHSA-m943-m63m-w62w), [quoted local part](https://github.com/advisories/GHSA-85x2-q946-cp5h); vá 10.1.4 | Auth chuyển địa chỉ lưu trữ vào `sendMail`. `canonicalEmail` của đăng ký hiện từ chối comment/quoted/angle-address, và SMTP đang cố định loopback Mailpit; giảm bề mặt hiện tại nhưng không thay thế bản vá hoặc xác minh dữ liệu cũ. |
| `qs` 6.16.0 | Moderate | [Comma stringify DoS](https://github.com/advisories/GHSA-6pq8-jhm2-2vcw), vá 6.16.1 | Không tìm thấy `qs.stringify` trong mã API/Worker/Realtime. Advisory liên quan stringify với `arrayFormat:'comma'`; không suy rộng thành mọi query parser đều bị khai thác theo lỗi này. Dependency bắc cầu vẫn cần xử lý. |

Rà tĩnh chỉ dựa trên repository hiện hành, không đo toàn bộ hành vi bên trong dependency, proxy hoặc môi trường triển khai. Các bản vá trên được đối chiếu với advisory, chưa được cài hoặc chứng nhận tương thích trong dự án.

## Thứ tự xử lý tiếp

1. Chọn cập nhật tương thích để resolve `body-parser >=2.4.0`, `multer >=2.5.0` và `qs >=6.16.1`; kiểm tra cây Nest/Express thực tế và peer dependencies. Không tự áp dụng `npm audit fix --force` hoặc nhảy major.
2. Cập nhật Nodemailer tới bản vá tương thích, giữ nguyên SMTP local và quyền gửi; không bật dịch vụ email trả phí.
3. Chạy lại audit và workspace typecheck/build/tests. Thêm regression parser với request nén và raw callback signature, kiểm tra login/email verification qua Mailpit, sau đó chạy integration PostgreSQL liên quan. Cần bằng chứng tương thích trước khi chốt nâng cấp.
4. Chỉ sau khi kiểm tra xong mới cập nhật kết luận rollout. Các gate PUSH, PLAYER_FAULT, financial finality và chi tiền vẫn áp dụng độc lập.
