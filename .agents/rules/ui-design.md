# WORKSPACE RULE: ESPORTS UI & FRONTEND STANDARDS

Quy tắc này áp dụng tự động cho toàn bộ mã nguồn Frontend trong workspace (`apps/player_mobile`, `apps/operator_web`, `apps/admin_web`, `packages/design_system`).

## 1. Nguyên Tắc Thiết Kế Bắt Buộc
- **Phong cách**: Dark-mode Esports cao cấp. Nền tối sâu (`#0B0E14`), thẻ nổi (`#121721`), bề mặt nâng cao (`#1C2333`), viền sắc nét (`#263045`).
- **Màu ngữ nghĩa**:
  - Tương tác chính: `#00F2FE` (Cyan).
  - Trạng thái thành công / READY: `#10B981` (Emerald).
  - Cảnh báo / Consolidation / Grace period: `#F59E0B` (Amber).
  - Báo động / Dispute / Khẩn cấp: `#EF4444` (Crimson).
  - Đang diễn ra / LIVE: `#06B6D4`.
  - Kết quả tạm tính / PROVISIONAL: `#A855F7`.
- **Cấm kỵ (Anti-AI-Slop)**:
  - KHÔNG sử dụng màu cơ bản thô ráp (`#FF0000`, `#00FF00`, `#0000FF`).
  - KHÔNG dùng phông chữ mặc định của trình duyệt; dùng `Outfit`/`Plus Jakarta Sans` cho UI text và `JetBrains Mono` cho số liệu, timer, room ID.
  - KHÔNG hard-code style rời rạc không dùng token.

## 2. Trải Nghiệm Mobile (Player Mobile - Flutter)
- Thiết kế ưu tiên vùng ngón tay cái (Thumb-zone): Các CTA chính (Check-in, Join Team, Copy Room ID, Submit Result) phải nằm ở Bottom Sticky Bar hoặc Bottom Sheet.
- Mọi nút sao chép mã phòng/mật khẩu phải có haptic feedback và thông báo copy tức thời.
- Phân biệt minh bạch giữa số dư khả dụng (`Available`) và số dư đang giữ cho giải (`Held`).

## 3. Trải Nghiệm Web (Operator Web)
- Bố cục Mission Control: Mật độ dữ liệu cao, chia cột trực quan cho danh sách trận đấu và hàng đợi xử lý khẩn cấp.
- Bộ đếm thời gian No-show và tracker 3 lần liên hệ trước khi kích hoạt nút Xử thua (DQ).
- So sánh bằng chứng phân xử (Dispute) dạng Side-by-Side với tính năng zoom/pan ảnh.

## 4. Tham Chiếu Chi Tiết
Xem toàn bộ hướng dẫn và token tại [esports-ui-design/SKILL.md](file:///e:/tournament/TournamentPlatform/.agents/skills/esports-ui-design/SKILL.md).
