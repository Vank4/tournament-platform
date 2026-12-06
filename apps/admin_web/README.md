# Admin Web (`@tournament/admin-web`)

Desktop-responsive Next.js 16 / React / TypeScript Command OS dành cho **Admin (`SUPREME_MASTER`, `RULES_ADMIN`), Moderator (`OPERATOR_REVIEWER`) và Finance (`TREASURY_STAFF`)**.

- **Dev URL:** `http://127.0.0.1:4200` (`npm.cmd --workspace @tournament/admin-web run dev` hoặc `npm.cmd run dev:admin`)
- **Backend API mặc định:** `http://127.0.0.1:3000/api/v1`
- **Tài liệu hợp đồng API & Kiến trúc:**
  - [Admin Web Data Contract & Integration](../../docs/ADMIN_WEB_DATA_CONTRACT_AND_INTEGRATION.md)
  - [ADR-0001: Extended User Profile, Age Policy 15+ & Prestige Avatar Frames](../../docs/decisions/0001-user-profile-telemetry-age-policy-and-prestige-frames.md)
  - [Frontend Quickstart & Local Setup](../../docs/frontend/quickstart.md) · [API Hub / SDK](../../docs/api/README.md)

---

## Các Phân Khu & Console Chính

| Route / Tab | Component chính | Phạm vi nghiệp vụ |
| :--- | :--- | :--- |
| `/` (Tổng quan) | `AdminOverview.tsx` | KPI toàn hệ thống, biểu đồ Bento và giám sát giải trực tiếp. |
| `/?tab=accounts` | `AccountsTeamsConsole.tsx` | Bảng phân trang quy mô lớn tách biệt **5 phân khu**: **Players**, **Operators** (kèm lối tắt chuyển thẳng sang hàng đợi duyệt `Player → OP`), **Admin & RBAC** (luồng khởi tạo & phê duyệt tài khoản **nhân viên tuyển dụng nội bộ** + Offboarding dành riêng cho `SUPREME_MASTER`), **Tournament Teams (Spec §7.7)** và **Kho Khung Vinh Danh (Frames)**. Hỗ trợ mở rộng hồ sơ inline (tính tuổi thật từ `date_of_birth`, xem đầy đủ SĐT & TK ngân hàng cho Admin, IP/thiết bị đăng nhập tự động, ẩn/hiện Avatar-Bio UGC, trao/thu hồi khung Avatar trực tiếp). |
| `/?tab=comms` | `CommsSupportConsole.tsx` | Trung tâm phát sóng Critical Inbox (`ALL_PLAYERS`, `OPERATORS`, `TEAM_CAPTAINS`) & xử lý Support Tickets / Kháng cáo. |
| `/?tab=instances` | `InstanceApprovalConsole.tsx` | Phê duyệt Tournament Instance, quét chu kỳ T-3h và gán Trọng tài thay thế. |
| `/?tab=competition` | `CompetitionConsole.tsx` | Cấu hình Luật thi đấu và Gói định phí (`PricingPlan`). |
| `/?tab=moderation` | `ModerationConsole.tsx` | Kiểm duyệt vi phạm, kháng cáo và xử phạt theo evidence. |
| `/?tab=exceptions` | `ExceptionsCorrectionsConsole.tsx` | **Trung tâm Ngoại lệ & Sửa kết quả (Nhóm 2A — CCR-023 → CCR-045)**: Hàng đợi Khiếu nại 24h & Miễn giảm sổ cái (Maker-Checker), Phán quyết No-Show & Hoàn phí Walkover, Sửa kết quả FINAL & Ngân sách bù nguồn `PLATFORM`. |
| `/?tab=operators` | `OperatorTrustConsole.tsx` | Quản lý Trọng tài (đeo khung `TVP_ARBITER_GUARDIAN`), **Hàng đợi duyệt đơn lên Người Phụ Trách (`Player → Operator`)** với 4 cổng tuân thủ và tự động cấp khung Trọng Tài, chứng chỉ sát hạch theo Game/Mode (`qualification-policies`), ca trực mở và kiểm duyệt đánh giá Maker-Checker. |
| `/?tab=finance` | `FinanceLedgerConsole.tsx` | Sổ cái kép, **Duyệt Nạp V (SLA 24h)** với đối chiếu sao kê, xem biên lai & chặn cộng trùng mã giao dịch FT (`GET/POST /admin/finance/deposits*`), đối soát quỹ và kiểm toán rút thưởng. |
| `/?tab=engagement` | `SeasonEventConsole.tsx` | Quản lý Mùa giải 3 tháng, thanh chốt mùa & đối soát Quỹ thưởng 20% (50/30/20), BXH và Sự kiện động (hỗ trợ thưởng `FRAME` liên kết trực tiếp `avatar_frame_catalog`). |
| `/?tab=compliance` | `ComplianceConsole.tsx` | 7 Cổng tuân thủ pháp lý, công tắc ngắt khẩn, phân bậc độ tuổi 3 cấp, **Thẩm định Thuế TNCN 10% (PIT)**, **Hồ sơ tuân thủ NPH Game**, **Hạn chế tham gia do nợ phạt (`penalty_obligation`)** và **Nhật Ký Kiểm Toán Toàn Hệ Thống (`GET /admin/audit-logs`, lọc phân hệ & xuất CSV/JSON)**. |
| `/rules` | `src/app/rules/page.tsx` | Soạn thảo, duyệt nháp có revision và xuất bản bất biến Nội quy cộng đồng / Player / Operator (MFA TOTP, BFF `/api/rules-admin/*`). |

---

## Hệ Thống Khung Avatar Vinh Danh (`PrestigeAvatarFrame`)

Component tái sử dụng tại [PrestigeAvatarFrame.tsx](src/components/common/PrestigeAvatarFrame.tsx) kết hợp bảng `engagement.avatar_frame_catalog` và `engagement.user_frame_grant` (migration `0050`):

- **Trạng thái mặc định (`equipped_frame_key = NULL`):** Không khung (ảnh đại diện tròn tối giản viền `1px`) để làm nổi bật các khung vinh danh.
- **10 khung thuộc 7 bậc thiết kế chuẩn TVP Obsidian, Ngọc Lục Bảo & Laser Crimson (`COMMON` → `SOVEREIGN`):** `STEEL_TACTICAL`, `BRONZE_VANGUARD`, `TITANIUM_AEGIS`, `GENESIS_SOLAR_CROWN`, **Chuỗi 4 cấp Người Phụ Trách (`ARBITER`):** `TVP_ARBITER_INITIATE` (`OP1` • Probation) → `TVP_ARBITER_BRONZE` (`OP2` • Bronze) → `TVP_ARBITER_GUARDIAN` (`OP` • Silver) → `TVP_ARBITER_GRANDMASTER` (`OP★` • Gold, giới hạn 30), `TVP_CRIMSON_MYTHIC` (biểu tượng TVP Verified), `TVP_SOVEREIGN_SEAL` (Official Staff). Mỗi khung đều kèm danh sách **🎯 Điều kiện đạt được** (`unlockCriteria`) hiển thị trực tiếp trong Kho Khung Vinh Danh.
- **Mở rộng không cần build lại app (Zero-Deploy CDN):** Hỗ trợ `asset_type` (`IMAGE_OVERLAY`, `SVG_URL`, `LOTTIE_JSON`, `RIVE_ANIM`) + `asset_url`, tự động fallback về `visual_preset` nếu CDN lỗi.
- **Thời hạn sở hữu:** Hỗ trợ cả **Vĩnh cửu** (`valid_until = NULL`) và **Có thời hạn** (mùa kế tiếp 90 ngày theo Spec §22.2 hoặc số ngày tùy chọn).

---

## Bảo mật & Cấu trúc thư mục

- `src/app/`: Next.js App Router, layouts, BFF routes (`/api/rules-admin/*`, `/api/db-sync` khóa ở production) và `globals.css`.
- `src/components/`: Consoles quản trị, charts, **AI Thư Ký Điều Hành Mika v2.0** (`assistant/MikaSecretaryWidget.tsx` + `public/mascot/tvp-chibi-spritesheet.{png,json}`, động cơ vật lý 60fps cho phép chạy/nhảy parabol leo ngồi trên các ô thẻ DOM, chỉ chỏ mục tiêu có vòng sáng hướng dẫn, nhìn theo hướng chuột, kéo thả tự do có trọng lực, nhấp đúp xoa đầu, khung chat mở ngang chống cắt mép, chăm sóc thời gian thực, thẻ Xin Phép Thực Thi và cắm API Key đa model BYOK trong `AdminSettingsConsole.tsx`) và common components (`PrestigeAvatarFrame`, `HelpPopover`, `TablePaginationBar` + `useTablePagination` dùng chung trên toàn bộ danh sách/bảng quy mô lớn với sticky header, bounded scroll, đổi số dòng/trang 10–100 và nhảy trang trực tiếp).
- `src/lib/`: Typed API client (`api-client.ts`), session RBAC và tactical SFX.
- **Lưu ý phân quyền:** Route guard phía client chỉ hỗ trợ UX; mọi quyền thực thi (`PrivilegedSurfaceInterceptor`, MFA/TOTP, audit log) luôn do Backend kiểm soát.
