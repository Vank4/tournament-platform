---
name: esports-ui-design
description: >-
  Hướng dẫn và quy chuẩn thiết kế UI/UX phong cách Esports cao cấp cho Tournament Platform.
  Kích hoạt khi thiết kế, triển khai giao diện, component, screens hoặc theme cho
  apps/player_mobile (Flutter), apps/operator_web hoặc apps/admin_web (Web).
---

# ESPORTS UI/UX DESIGN SYSTEM & GUIDELINES

Tài liệu quy chuẩn thiết kế giao diện độc quyền cho **Tournament Platform** ("Community Tournament Operating System"). Toàn bộ giao diện cho Player Mobile, Operator Web và Admin Web bắt buộc phải tuân thủ nghiêm ngặt các quy tắc dưới đây nhằm đảm bảo tính thẩm mỹ Esports cao cấp, tốc độ thao tác và sự chuẩn xác với State Machine v1.2.

---

## 1. Triết lý thẩm mỹ & Chống "AI-Slop" (Anti-AI-Slop)

- **Dark-Theme cao cấp (Dark-First Hierarchy)**:
  - Tuyệt đối KHÔNG dùng màu đen tuyền `#000000` đơn điệu làm toàn bộ nền, cũng KHÔNG dùng màu xám xỉn không có chiều sâu.
  - Phải phân lớp bề mặt rõ ràng (Surface Elevation):
    - **Background (Z0)**: `#0B0E14` (Deep Space Obsidian - nền sâu nhất).
    - **Card/Surface (Z1)**: `#121721` (Slate Navy - bề mặt thẻ card, item).
    - **Elevated/Modal (Z2)**: `#1C2333` (Raised Surface - dialog, bottom sheet, dropdown).
    - **Border/Divider**: `#263045` (Subtle Slate - viền mỏng 1px sắc nét).
- **Tuyệt đối KHÔNG dùng màu nguyên bản rẻ tiền**:
  - KHÔNG dùng đỏ chói (`#FF0000`), xanh lá thô (`#00FF00`), xanh dương cơ bản (`#0000FF`).
  - Mọi màu sắc phải được tinh chỉnh theo HSL hài hòa, có độ bão hòa vừa phải và độ tương phản đạt chuẩn WCAG AA+.

---

## 2. Bảng mã màu & Ý nghĩa nghiệp vụ (Semantic Tokens)

Bảng màu được ánh xạ 1:1 với State Machines của hệ thống:

| Tên Token | Mã Hex | Ứng dụng & Trạng thái State Machine |
| :--- | :--- | :--- |
| `primary` (Esports Cyan) | `#00F2FE` | Tương tác chính, CTA hành động cao, active tabs, glow viền |
| `secondary` (Cyber Violet) | `#8B5CF6` | Nhận diện thương hiệu, Captain badge, giải đấu đặc biệt |
| `surface-bg` | `#0B0E14` | Nền toàn ứng dụng |
| `surface-card` | `#121721` | Thẻ giải đấu, thẻ đội, danh sách trận |
| `surface-elevated` | `#1C2333` | Bottom sheet, popup xác nhận, floating modal |
| `state-open` | `#6366F1` | `FORMATION_OPEN`: Giai đoạn tạo đội/vào đội tự do |
| `state-warning` | `#F59E0B` | `CONSOLIDATION`: Cảnh báo sắp hết giờ gom đội, grace period |
| `state-success` | `#10B981` | `READY` / `CHECKED_IN`: Đội đủ điều kiện, đã check-in hợp lệ |
| `state-live` | `#06B6D4` | `PLAYING`: Trận đấu đang diễn ra (kèm hiệu ứng pulse nhẹ) |
| `state-provisional` | `#A855F7` | `PROVISIONAL`: Kết quả tạm tính, đang đếm ngược dispute window |
| `state-danger` | `#EF4444` | `DISPUTED` / `ACTION_REQUIRED` / No-show quá hạn |
| `gold-winner` | `#FBBF24` | `FINAL` / `COMPLETED`: Đội vô địch, vinh danh, chia thưởng |

---

## 3. Typography & Bố cục số liệu

- **Phông chữ giao diện (UI Text)**:
  - Mobile (Flutter): Ưu tiên `Outfit` hoặc `Plus Jakarta Sans` (hiện đại, thể thao, dễ đọc).
  - Web: `Inter` hoặc `Plus Jakarta Sans`.
- **Phông chữ số liệu & Mã phòng (Data & Codes)**:
  - BẮT BUỘC dùng phông Monospace (như `JetBrains Mono` hoặc `Space Grotesk`) cho:
    - Đồng hồ đếm ngược (Check-in countdown, dispute window timer).
    - Mã phòng và mật khẩu Lobby (`Room ID`, `Password`).
    - Số dư ví V (`1.500 V`, `50 V Held`).
    - Tỉ số trận đấu (`2 - 1`, `15 - 8`).
  - *Lý do*: Chống hiện tượng giật rung layout (layout shift) khi số đếm ngược thay đổi từng giây.
- **Quy chuẩn khoảng cách (Spacing Grid)**:
  - Bám sát hệ số 4px / 8px: `4px`, `8px`, `12px`, `16px`, `24px`, `32px`, `48px`.

---

## 4. Quy chuẩn Player Mobile (`apps/player_mobile`)

1. **Thiết kế vùng ngón tay cái (Thumb-Zone Priority)**:
   - Các hành động sống còn: *Check-in*, *Tạo đội*, *Xác nhận Hold V*, *Copy Room ID*, *Gửi kết quả* BẮT BUỘC nằm ở **Bottom Sticky Bar** hoặc **Bottom Sheet**.
   - Không bắt người chơi phải với tay lên góc trên màn hình để thực hiện hành động chính.
2. **Minh bạch tài chính Ví V**:
   - Tách biệt rõ ràng: Số dư khả dụng (`Available`) và Số dư đang giữ cho giải (`Held`).
   - Mọi modal giữ phí tham gia phải hiển thị minh bạch: *"Phí tham gia sẽ được tạm giữ và tự động hoàn trả nếu giải đấu/đội không đủ điều kiện khởi tranh."*
3. **Danh sách đội trong Queue (Team Cards UX)**:
   - Đội còn slot (`can_join = true`): Nền sáng, hiển thị slot dạng dots `● ● ● ○ ○ (3/5)`, nút tham gia nổi bật.
   - Đội đã đủ: Card giảm độ sáng (opacity 0.6), badge `Đã đủ người`.
   - Chuyển đội (`Transfer Team`): Khi bấm "Rời để chọn đội khác", không đá người chơi ra ngoài ngay mà mở danh sách; chỉ khi chuyển thành công mới ghi nhận chuyển đổi.
4. **Phòng đấu (Match Room) & Lobby**:
   - Nút **Sao chép ID & Mật khẩu phòng**: To, nổi bật, 1 chạm tự copy kèm Haptic feedback (rung nhẹ) và Toast thông báo *"Đã sao chép mã phòng!"*.
   - Countdown thời gian tranh chấp: Thanh tiến trình đếm ngược sinh động khi ở trạng thái `PROVISIONAL`.

---

## 5. Quy chuẩn Operator Web Dashboard (`apps/operator_web`)

1. **Giao diện trung tâm chỉ huy (Mission Control Layout)**:
   - Bố cục đa cột mật độ thông tin cao (High Information Density).
   - Lưới giám sát trận trực tiếp (Live Match Matrix): Hiển thị nhanh toàn bộ 8 trận của Round 16 dưới dạng micro-cards với viền màu trạng thái tức thời.
2. **Bảng tác nghiệp khẩn cấp (Attention / Dispute Queue)**:
   - Danh sách cảnh báo phân cấp: `NORMAL` (Xanh/Xám), `IMPORTANT` (Vàng), `CRITICAL` (Đỏ nhấp nháy nhẹ).
   - Tracker liên hệ No-show: 3 nút ghi nhận rõ ràng `[Liên hệ lần 1]`, `[Liên hệ lần 2]`, `[Liên hệ lần 3]`.
3. **Màn hình phân xử kết quả tranh chấp (Side-by-Side Dispute Viewer)**:
   - Chia đôi màn hình đối chiếu 2 ảnh chụp kết quả từ Captain A và Captain B.
   - Hỗ trợ zoom/pan ảnh trực tiếp trên web để kiểm tra timestamp và chỉ số trận đấu.

---

## 6. Checklist kiểm thử trước khi bàn giao Component (Definition of Done)

Trước khi coi một component/màn hình là hoàn thành, bắt buộc phải kiểm tra:
- [ ] Đã có đủ 4 trạng thái: Default, Active/Pressed, Loading (Skeleton), Disabled/Error.
- [ ] Sử dụng đúng token màu ngữ nghĩa, không dùng inline hex tùy tiện.
- [ ] Số liệu đếm ngược và mã ID dùng phông Monospace.
- [ ] Thao tác CTA chính nằm trong tầm với ngón tay cái trên mobile.
- [ ] Ánh xạ chính xác trạng thái từ System Specification v1.2 (không tự bịa thêm state ở frontend).

---

## 7. Thư viện triển khai & Mẫu Code tham chiếu (Design System & Examples)

Toàn bộ tokens và components mẫu đã được mã hóa sẵn trong codebase để tái sử dụng ngay:
- **Flutter Shared Package**: [packages/design_system](file:///e:/tournament/TournamentPlatform/packages/design_system)
  - Colors: [EsportsColors](file:///e:/tournament/TournamentPlatform/packages/design_system/lib/tokens/colors.dart)
  - Typography: [EsportsTypography](file:///e:/tournament/TournamentPlatform/packages/design_system/lib/tokens/typography.dart)
  - Spacing: [EsportsSpacing](file:///e:/tournament/TournamentPlatform/packages/design_system/lib/tokens/spacing.dart)
  - Flutter Theme: [EsportsTheme](file:///e:/tournament/TournamentPlatform/packages/design_system/lib/theme/esports_theme.dart)
- **Web Shared Tokens (CSS & Tailwind)**:
  - CSS Variables: [tokens.css](file:///e:/tournament/TournamentPlatform/packages/design_system/web/tokens.css)
  - Tailwind Extension: [tailwind.theme.js](file:///e:/tournament/TournamentPlatform/packages/design_system/web/tailwind.theme.js)
- **Component Reference Patterns**:
  - Flutter Team Card: [team_card_pattern.md](file:///e:/tournament/TournamentPlatform/.agents/skills/esports-ui-design/examples/team_card_pattern.md)
  - Flutter Match Room Lobby: [match_room_pattern.md](file:///e:/tournament/TournamentPlatform/.agents/skills/esports-ui-design/examples/match_room_pattern.md)
  - Web Operator Dispute Viewer: [dispute_viewer_pattern.md](file:///e:/tournament/TournamentPlatform/.agents/skills/esports-ui-design/examples/dispute_viewer_pattern.md)

