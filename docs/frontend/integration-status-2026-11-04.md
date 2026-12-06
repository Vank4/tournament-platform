# Frontend → Backend: kiểm tra kết nối ngày 04/11/2026

Kết luận: **đã có code gọi API ở nhiều màn hình, nhưng chưa hoàn tất kết nối dữ liệu thật toàn luồng**. Admin/Operator đang trộn phản hồi API với state demo; Mobile có HTTP repositories nhưng giao diện thông thường vẫn khóa dịch vụ. Có lời gọi HTTP không đồng nghĩa đã ghi nhận thành công trong database.

Phạm vi: đọc source thực tế của ba frontend, đối chiếu controller/contract và chạy `npm.cmd run frontend:check`. Không sửa frontend, không thao tác nghiệp vụ, không migrate DB. Check hiện trả `Local API unavailable`; chưa kiểm chứng browser → session/MFA → API → PostgreSQL ở lượt này. Không lấy số API trong SDK làm phần trăm hoàn thành frontend.

## Tiến độ từng phần

| Phần | Code kết nối đã có | Phần chưa hoàn tất |
| --- | --- | --- |
| Admin Rules `/rules` | Proxy cùng origin, đăng nhập, MFA, đọc draft/version và author/publish qua API | Luồng riêng; token trong `useRef` không phải session dùng chung cho dashboard. Cần chạy lại browser E2E với tài khoản được cấp quyền |
| Admin Overview/Instances | GET overview metrics/instances; POST approve/evaluate/assignment | Còn dữ liệu mặc định; danh sách rỗng không xóa demo. Approve vẫn đặt state APPROVED trong `finally` dù API lỗi |
| Admin Finance | GET ledger/metrics; POST sandbox reconcile | ID mặc định, mapping có giá trị tự suy diễn; lỗi reconcile vẫn thông báo quỹ cân bằng |
| Admin Operators/Competition | GET policies/operators/games; có lệnh review application | Còn mock hồ sơ, chứng chỉ, mapping tier và thao tác state cục bộ |
| Admin Compliance | GET gates | Nút kill-switch/payout freeze hiện chỉ đổi React state và thông báo; chưa có lệnh backend tương ứng |
| Admin Moderation/Season | Có raw fetch reports, approve-ban, active season; SDK create campaign | Một số route legacy còn quarantine; trạng thái/mẫu dữ liệu vẫn demo. Chưa nối đủ workflow case/budget mới |
| Operator Overview/Assignments/Reputation | GET profile, qualification, KPI, attention, open shifts, assignments | Có fallback tin cậy 99.4%, số giải, phí ca và chứng chỉ demo; nhiều thao tác nhận/hủy/chuyển ca mô phỏng bằng delay/state |
| Operator Operations | Có POST contact/no-show/complete và raw fetch room/dispute | ID trận/instance cố định, body không đúng contract, nhiều thao tác vẫn báo audit/forfeit cục bộ khi API không thành công |
| Player Mobile | Dio, secure token storage, repositories profile/tournaments/wallet/game-account với GET/POST | `TournamentApp` chỉ hiển thị màn hình khi bật demo; không tìm thấy caller UI của repository login/register. Khi lỗi/rỗng repositories có thể trả demo; phần còn lại chủ yếu state local |
| Realtime | Có Socket.IO hook/client | Operator hook mặc định mock token, console gọi hook không truyền session thật. Latency/sync ở shell dùng số ngẫu nhiên; Mobile match-room truyền token mẫu. Chưa có bằng chứng subscription được phân quyền toàn luồng |

Kiểm kê static SDK calls trong toàn bộ `src` (đọc filesystem, không phụ thuộc Git ignore):

- Admin: **15 call sites, 13 method/path khác nhau, trong 7 component**.
- Operator: **12 call sites, 9 method/path khác nhau, trong 4 component**.
- Các SDK call tìm được đều có operation trong catalog local; điều này chỉ xác nhận route, không xác nhận body, mapping, token, quyền hay giao dịch thành công. Raw fetch và Rules proxy không nằm trong các số đếm này.

## Các lỗi cần frontend ưu tiên xử lý

1. **Không báo thành công khi API thất bại.** [InstanceApprovalConsole](../../apps/admin_web/src/components/instances/InstanceApprovalConsole.tsx:108) đặt APPROVED trong `finally`; [FinanceLedgerConsole](../../apps/admin_web/src/components/finance/FinanceLedgerConsole.tsx:159) báo cân bằng ngay cả trong catch. [OperationsConsole](../../apps/operator_web/src/components/operations/OperationsConsole.tsx:274) ghi contact/no-show vào state trước hoặc bất kể kết quả backend. Đây là sai lệch hiển thị, không phải bằng chứng backend đã thực hiện giao dịch.
2. **Nối Auth/session/MFA dùng chung.** Hai web client có get/set token nhưng không thấy caller `setAdminToken`/`setOperatorToken` hoặc luồng login của dashboard trong source đã rà. Rules có luồng riêng. Không có refresh/re-auth đầy đủ cho dashboard; các request có thể không có token hoặc dùng token hết hạn. Hai client đang lưu token ở localStorage, khác với hướng dẫn session bộ nhớ hiện hành; cần chốt và sửa thống nhất.
3. **Dùng ID và DTO thật từ backend.** Contact gửi `roster_id/contact_level/recorded_at/notes` trong khi backend parse DTO riêng theo roster member và server clock; no-show endpoint yêu cầu body rỗng nhưng UI gửi team/fault/liability/refunds/surplus bằng `as any`. Không dùng QF-01 hay UUID mẫu như ID nghiệp vụ. Backend phải tiếp tục sở hữu fault/amount/outcome.
4. **Tách demo và live rõ ràng; xử lý empty/error đúng.** API trả danh sách rỗng là dữ liệu hợp lệ, không phải lý do giữ giải đấu demo. Các trường missing/unavailable không được tự thay bằng trust, qualification, SLA, fee hoặc bằng chứng thành công. [ComplianceConsole](../../apps/admin_web/src/components/compliance/ComplianceConsole.tsx:125) chưa điều khiển kill-switch thật; [OperatorShell](../../apps/operator_web/src/components/layout/OperatorShell.tsx:117) chưa đo latency thật.
5. **Sửa mapping tiền Mobile.** [TournamentModel](../../apps/player_mobile/lib/features/tournament/data/tournament_model.dart:45) ép `prizePool/entryFee` sang `num`, trong khi backend trả decimal-string V; cast có thể lỗi và rơi về dữ liệu demo. [TournamentRepository](../../apps/player_mobile/lib/features/tournament/data/tournament_repository.dart:45) còn trả danh sách mẫu khi lỗi/rỗng và có thể trả giải đầu tiên khi không tìm thấy ID. Không dùng double/Number để suy diễn tiền ngoài giới hạn chính xác.
6. **Bảo đảm source Mobile được bàn giao qua Git.** `git check-ignore -v` xác nhận `.gitignore:31` (`data/`) đang bỏ qua cả bốn thư mục Dart `features/{tournament,wallet,profile,game_account}/data/`. Các repository/model có trên máy nhưng có nguy cơ không có trong checkout của dev khác. Cần frontend thu hẹp ignore cho runtime data và đưa source cần thiết vào quản lý phiên bản.
7. **Nối workflow mới đúng phạm vi.** Chưa tìm thấy consumer UI cho paid correction assessment/budget plan-approve-release và case evidence paging trong source đã rà. 38 route legacy vẫn excluded khỏi SDK; không nối raw fetch để coi như đã được chứng nhận. Giữ khóa paid correction execution, chi bù và nguồn PUSH thật.

## Trình tự nghiệm thu đề nghị

Backend owner chuẩn bị môi trường local và schema đúng kế hoạch; frontend dùng session/staff capability/MFA hợp lệ. Sau đó kiểm tra từng luồng: tải dữ liệu thật → thao tác → backend trả receipt → refetch → xác nhận dữ liệu lưu. Bắt buộc có các ca API offline, 401, 403, 400/409/422 và danh sách rỗng: UI không được tự báo success hoặc giữ demo như dữ liệu live. Nghiệm thu read-only trước, rồi mutation đã được phép; không mở các gate đang khóa chỉ để thử giao diện.
