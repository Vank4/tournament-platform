# ĐẶC TẢ DỮ LIỆU GIAO DIỆN, HỢP ĐỒNG API & HƯỚNG DẪN KẾT NỐI
# CỔNG QUẢN TRỊ TRUNG TÂM (ADMIN WEB)

> **Cập nhật 02/12/2026 ([ADR-0001](decisions/0001-user-profile-telemetry-age-policy-and-prestige-frames.md)):** Đã bổ sung **Console 09 (Tài khoản, Đội Thi Đấu & Kho Khung Avatar Vinh Danh)**, **Console 10 (Thông báo & Hỗ trợ)**, cùng hệ thống API thật cho Accounts, Teams, Prestige Avatar Frames (CDN không cần build lại + thời hạn), Comms/Support, Withdrawal Audit và Pricing Plans (đi kèm migrations `0049` và `0050`).

> **Backend cập nhật 28/10/2026:** Các query GAP-01–04 đã có route và typed SDK. Dùng [contract tích hợp CCR-030](frontend/backoffice-queries.md) cho phân quyền, schema và giới hạn dữ liệu; các ghi chú “chưa có” và SQL minh họa bên dưới mô tả thời điểm bàn giao, không thay thế contract hiện hành.

> **Tài liệu tham chiếu kỹ thuật cho Frontend & Backend Developer**  
> **Ứng dụng**: `apps/admin_web` (Next.js 16 / Port 4200)  
> **Backend API**: `apps/api` (NestJS / Port 3000 / Prefix `/api/v1`)  
> **Hợp đồng SDK**: `@tournament/api-contracts` (OpenAPI v3)  
> **Ngày lập**: 27/10/2026

---

## MỤC LỤC
1. [Tổng quan Kiến trúc Dữ liệu Admin Web](#1-tổng-quan-kiến-trúc-dữ-liệu-admin-web)
2. [Đặc tả Dữ liệu từng Console Quản Trị & Ma trận Kết nối API](#2-đặc-tả-dữ-liệu-từng-console-quản-trị--ma-trận-kết-nối-api)
   - [Console 01: Tổng Quan Quản Trị Hệ Thống (AdminOverview.tsx)](#console-01-tổng-quan-quản-trị-hệ-thống-adminoverviewtsx)
   - [Console 02: Phê Duyệt Instance Giải Đấu (InstanceApprovalConsole.tsx)](#console-02-phê-duyệt-instance-giải-đấu-instanceapprovalconsoletsx)
   - [Console 03: Cấu Hình Luật & Kế Hoạch Định Phí (CompetitionConsole.tsx)](#console-03-cấu-hình-luật--kế-hoạch-định-phí-competitionconsoletsx)
   - [Console 04: Kiểm Duyệt & Xử Phạt Vi Phạm (ModerationConsole.tsx)](#console-04-kiểm-duyệt--xử-phạt-vi-phạm-moderationconsoletsx)
   - [Console 05: Quản Lý Trọng Tài & Niềm Tin (OperatorTrustConsole.tsx)](#console-05-quản-lý-trọng-tài--niềm-tin-operatortrustconsoletsx)
   - [Console 06: Sổ Cái Kép & Đối Soát Tài Chính (FinanceLedgerConsole.tsx)](#console-06-sổ-cái-kép--đối-soát-tài-chính-financeledgerconsoletsx)
   - [Console 07: Sự Kiện Mùa Giải & Điểm Thưởng (SeasonEventConsole.tsx)](#console-07-sự-kiện-mùa-giải--điểm-thưởng-seasoneventconsoletsx)
   - [Console 08: Cổng Tuân Thủ Pháp Lý Ra Mắt (ComplianceConsole.tsx)](#console-08-cổng-tuân-thủ-pháp-lý-ra-mắt-complianceconsoletsx)
   - [Console 09: Tài Khoản, Đội Thi Đấu & Kho Khung Avatar Vinh Danh (AccountsTeamsConsole.tsx)](#console-09-tài-khoản-đội-thi-đấu--kho-khung-avatar-vinh-danh-accountsteamsconsoletsx)
   - [Console 10: Trung Tâm Thông Báo & Hỗ Trợ Khiếu Nại (CommsSupportConsole.tsx)](#console-10-trung-tâm-thông-báo--hỗ-trợ-khiếu-nại-commssupportconsoletsx)
3. [Các Endpoint Backend Thiếu & Đặc Tả Triển Khai Cho Backend Dev](#3-các-endpoint-backend-thiếu--đặc-tả-triển-khai-cho-backend-dev)
4. [Hướng Dẫn Chuyển Đổi Frontend Từ Mock Data Sang Dữ Liệu Thật](#4-hướng-dẫn-chuyển-đổi-frontend-từ-mock-data-sang-dữ-liệu-thật)

---

## 1. TỔNG QUAN KIẾN TRÚC DỮ LIỆU ADMIN WEB

Frontend `apps/admin_web` sử dụng typed API client tại `apps/admin_web/src/lib/api-client.ts`:

```typescript
import { createTournamentClient } from '@tournament/api-contracts';

export const adminApi = createTournamentClient({
  baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:3000/api/v1',
  getAccessToken: () => getAdminToken(),
});
```

- **Authentication Header**: `Authorization: Bearer <admin_token>` (lưu trữ trong `localStorage.getItem('tournament_admin_token')`).
- **Phân quyền đặc quyền (Privileged Surface)**: Mọi endpoint có tiền tố `admin/*` được kiểm soát bởi interceptor [PrivilegedSurfaceInterceptor](file:///e:/tournament/TournamentPlatform/apps/api/src/shared/security/privileged-surface.interceptor.js) yêu cầu role `ADMIN` hoặc `SUPER_ADMIN`.
- **Yêu cầu Idempotency**: Mọi thao tác phê duyệt, cấm tài khoản, hạch toán ví phải gửi `Idempotency-Key: <uuidv4>`.

---

## 2. ĐẶC TẢ DỮ LIỆU TỪNG CONSOLE QUẢN TRỊ & MA TRẬN KẾT NỐI API

---

### Console 01: Tổng Quan Quản Trị Hệ Thống (AdminOverview.tsx)

#### A. Dữ liệu trên giao diện Frontend
1. **4 Thẻ Chỉ Số KPI Toàn Hệ Thống**:
   - *Tổng giải đấu đang chạy*: Mock `12 Giải đấu` (Hôm nay).
   - *Người chơi đang hoạt động*: Mock `1,248 Tuyển thủ` (Peak 1,850).
   - *Doanh thu Ký Quỹ Đang Giữ (Escrow Held)*: Mock `18,400 V` (12 giải hoạt động).
   - *Tranh chấp cần can thiệp*: Mock `3 Mục cần duyệt` (1 L2, 2 Phạt cấm).
2. **6 Biểu Đồ Phân Tích Chuyên Sâu**:
   - *Area Chart*: Tương tác người chơi theo giờ (00:00 đến 23:00) đối chiếu Doanh thu Escrow.
   - *Donut Chart*: Phân bổ cơ cấu game (Liên Quân 45%, Free Fire 30%, Tốc Chiến 15%, PUBG 10%).
   - *Bar Chart*: SLA giải quyết tranh chấp theo từng Trọng tài (Minh Thảo 99.8%, Tuấn Minh 99.4%...).
   - *Gauge Chart*: Tỷ lệ giải hoàn tất đúng giờ không trễ hạn (98.6%).
   - *Radar Chart*: Ma trận chất lượng vận hành (Đúng giờ, Tranh chấp, Hài lòng, Bảo toàn quỹ).
   - *Funnel Chart*: Phễu tuyển sinh (Gom đội ➔ Khóa Roster ➔ Check-in ➔ Hoàn tất).
3. **Bảng Theo Dõi Giải Trực Tiếp (Live Tournaments Grid)**:
   - Danh sách 6 giải: `INST-LQ-101`, `INST-FF-044`, `INST-WR-088`, `INST-PUBG-012`, `INST-LQ-102`, `INST-MLBB-005` kèm trạng thái State Machine.

#### B. API cần kết nối
| Nghiệp vụ | Method | Đường dẫn API | Tình trạng Backend |
| :--- | :--- | :--- | :--- |
| **KPIs & Biểu đồ Tổng quan** | `GET` | `/admin/dashboard/overview-metrics` | 🟡 **Chưa có — Cần Backend bổ sung** |
| **Danh sách Giám sát Giải trực tiếp** | `GET` | `/admin/tournaments/live-monitoring` | 🟡 **Chưa có — Cần Backend bổ sung** |

---

### Console 02: Phê Duyệt Instance Giải Đấu (InstanceApprovalConsole.tsx)

#### A. Dữ liệu trên giao diện Frontend
- **Cấu trúc `TournamentInstance`**:
```typescript
interface TournamentInstance {
  id: string; // "66666666-0000-4000-8000-000000000001"
  name: string; // "Liên Quân Community Cup Alpha #101"
  game: string;
  slotTime: string; // "Hôm nay, 19:00"
  rosterLockDeadline: string; // "Hôm nay, 16:00 (T-3h)"
  capacityTeams: number; // 16
  readyTeams: number; // 16
  formingTeams: number; // 0
  status: 'REGISTRATION_OPEN' | 'CONSOLIDATION' | 'READY_FOR_APPROVAL' | 'APPROVED' | 'ROSTER_LOCKED' | 'LIVE' | 'COMPLETED';
  operatorId: string; // "OP-04"
  operatorName: string; // "Tuấn Minh (Lv.4)"
  operatorReliability: number; // 99.4
  totalEscrowHeld: number; // 4000 V
}
```
- **Hành động Quản trị**:
  - Nút "Phê duyệt tổ chức": Chuyển trạng thái instance từ `READY_FOR_APPROVAL` ➔ `APPROVED`.
  - Nút "Quét chu kỳ T-3h": Kích hoạt thủ công worker đánh giá cửa sổ đăng ký, chốt danh sách hoặc hủy hoàn cọc.
  - Modal gán trọng tài khẩn cấp thay thế khi Operator báo bận.

#### B. API cần kết nối
| Nghiệp vụ | Method | Đường dẫn API | Tình trạng Backend |
| :--- | :--- | :--- | :--- |
| **Phê duyệt Instance** | `POST` | `/admin/tournaments/instances/:id/approve` | 🟢 **Đã có sẵn & Đang được gọi** trong `TournamentRegistrationController:L143` |
| **Quét chu kỳ T-3h** | `POST` | `/admin/tournaments/evaluate-windows` | 🟢 **Đã có sẵn & Đang được gọi** trong `TournamentRegistrationController:L128` |
| **Gán trọng tài thay thế** | `POST` | `/admin/operators/assignments` | 🟢 **Đã có sẵn** trong `OperatorReviewController:L64` |
| **Danh sách Instance chờ duyệt** | `GET` | `/admin/tournaments/instances` | 🟡 **Chưa có — Cần Backend bổ sung** |

---

### Console 03: Cấu Hình Luật & Kế Hoạch Định Phí (CompetitionConsole.tsx)

#### A. Dữ liệu trên giao diện Frontend
- **Cấu trúc `PricingPlan`**:
```typescript
interface PricingPlan {
  id: string; // "PLAN-LQ-800V"
  name: string; // "Liên Quân Tiêu Chuẩn 800V Baseline"
  version: string; // "2.2"
  gameId: string; // "LQ_MOBILE"
  entryFeePerPlayer: number; // 10 V
  teamSize: number; // 5
  totalTeams: number; // 16
  totalPool: number; // 800 V
  firstPlacePct: number; // 50.0%
  secondPlacePct: number; // 25.0%
  thirdPlacePct: number; // 12.5%
  operatorFeePct: number; // 5.0%
  platformFeePct: number; // 7.5%
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
}
```

#### B. API cần kết nối
| Nghiệp vụ | Method | Đường dẫn API | Tình trạng Backend |
| :--- | :--- | :--- | :--- |
| **Danh sách Gói định phí** | `GET` | `/admin/tournaments/pricing-plans` | 🟡 **Chưa có — Cần Backend bổ sung** (đọc bảng `tournament_templates`) |
| **Tạo/Sửa Gói định phí** | `POST` | `/admin/tournaments/pricing-plans` | 🟡 **Chưa có — Cần Backend bổ sung** |

---

### Console 04: Kiểm Duyệt & Xử Phạt Vi Phạm (ModerationConsole.tsx)

#### A. Dữ liệu trên giao diện Frontend
- **Cấu trúc `ModerationCase`**:
```typescript
interface ModerationCase {
  id: string; // "CASE-2026-089"
  targetUser: string; // "DragonSlayer99"
  targetUserId: string; // "USR-7821"
  reportedBy: string; // "Anti-cheat & Trọng tài Tuấn Minh"
  game: string;
  violationType: 'CHEATING_HACK' | 'TOXIC_BEHAVIOR' | 'MATCH_FIXING' | 'DISPUTE_ESCALATION';
  status: 'PENDING_REVIEW' | 'PROPOSAL_SUBMITTED' | 'RESOLVED';
  evidenceCount: number;
  evidenceHash: string; // SHA-256 hash
  proposedSanction?: 'WARNING' | 'SUSPEND_3D' | 'BAN_30D' | 'PERMANENT_BAN';
  makerAdmin?: string; // "Mod_Minh"
  checkerAdmin?: string; // "Admin_Khang"
  createdAt: string;
}
```
- **Quy trình Maker-Checker hai bước**:
  - Bước 1 (Maker): Moderator xem bằng chứng, tạo đề xuất mức phạt (`PROPOSAL_SUBMITTED`).
  - Bước 2 (Checker): Admin cấp cao đối soát hash bằng chứng và phê chuẩn thi hành lệnh cấm vĩnh viễn (`approvePermanentBan`).

#### B. API cần kết nối
| Nghiệp vụ | Method | Đường dẫn API | Tình trạng Backend |
| :--- | :--- | :--- | :--- |
| Danh sách báo cáo vi phạm | `GET` | `/admin/moderation/reports` | 🟢 **Đã có sẵn 100%** trong `ModerationController:L48` |
| Mở hồ sơ xử lý vi phạm | `POST` | `/admin/moderation/cases` | 🟢 **Đã có sẵn 100%** trong `ModerationController:L55` |
| Đề xuất mức chế tài (Maker) | `POST` | `/admin/moderation/sanctions` | 🟢 **Đã có sẵn 100%** trong `ModerationController:L69` |
| Phê chuẩn cấm vĩnh viễn (Checker) | `POST` | `/admin/moderation/sanctions/:id/approve-ban` | 🟢 **Đã có sẵn 100%** trong `ModerationController:L76` |
| Giải quyết đơn kháng cáo | `POST` | `/admin/moderation/appeals/:appealId/resolve` | 🟢 **Đã có sẵn 100%** trong `ModerationController:L90` |

---

### Console 05: Quản Lý Trọng Tài & Niềm Tin (OperatorTrustConsole.tsx)

#### A. Dữ liệu trên giao diện Frontend
- **Cấu trúc `OperatorRecord`**:
```typescript
interface OperatorRecord {
  id: string; // "OP-8801"
  name: string; // "Nguyễn Tuấn Minh"
  avatarInitials: string; // "TM"
  kycStatus: 'VERIFIED' | 'PENDING' | 'REJECTED';
  ageVerified: boolean;
  walletAddress: string;
  tier: 'GOLD' | 'SILVER' | 'BRONZE' | 'PROBATION';
  status: 'ACTIVE' | 'PENDING_ONBOARDING' | 'SUSPENDED';
  reliabilityRate: number; // 98.5%
  ratingScore: number; // 4.9
  reviewCount: number;
  completedTournaments: number;
  certifications: string[]; // ["Liên Quân Mobile", "Tốc Chiến"]
  sanctionHistory: number;
}
```
- **Xử lý Đánh giá Tiêu cực bị Gắn cờ (`FlaggedReviewCase`)**:
  - Đánh giá có dấu hiệu trả đũa từ đội thua cuộc.
  - Admin xem xét ẩn review hoặc áp dụng chế tài nếu tuyển thủ vu khống trọng tài.

#### B. API cần kết nối
| Nghiệp vụ | Method | Đường dẫn API | Tình trạng Backend |
| :--- | :--- | :--- | :--- |
| Duyệt hồ sơ đăng ký Trọng tài | `POST` | `/admin/operator/applications/:id/review` | 🟢 **Đã có sẵn** trong `LocalOperatorController:L17` |
| Danh sách đơn xin làm Trọng tài | `GET` | `/admin/operator/applications` | 🟢 **Đã có sẵn** trong `LocalOperatorController:L16` |
| Xem lịch sử đánh giá của Trọng tài | `GET` | `/operators/:operatorId/reviews` | 🟢 **Đã có sẵn** trong `OperatorReviewController:L50` |
| **Danh sách Trọng tài Toàn hệ thống** | `GET` | `/admin/operators` | 🟡 **Chưa có — Cần Backend bổ sung** |
| **Danh sách Review bị gắn cờ** | `GET` | `/admin/moderation/flagged-reviews` | 🟡 **Chưa có — Cần Backend bổ sung** |

---

### Console 06: Sổ Cái Kép & Đối Soát Tài Chính (FinanceLedgerConsole.tsx)

#### A. Dữ liệu trên giao diện Frontend
- **Cấu trúc Bút Toán Kép `LedgerEntry`**:
```typescript
interface LedgerEntry {
  id: string; // "TX-20261021-095"
  txHash: string; // "0x88f12a99c011e4e20981b2"
  timestamp: string; // "2026-10-21 18:45:00"
  tournamentId?: string; // "INST-LQ-101"
  referenceType: 'HOLD_ENTRY_FEE' | 'PRIZE_PAYOUT' | 'OPERATOR_COMMISSION' | 'PLATFORM_REVENUE' | 'REFUND' | 'COMPENSATING_ADJUSTMENT' | 'NO_SHOW_PENALTY_REVENUE' | 'NO_SHOW_PENALTY_OBLIGATION';
  description: string;
  debits: { account: string; amount: number }[];
  credits: { account: string; amount: number }[];
  status: 'SETTLED' | 'PENDING' | 'RECONCILED';
}
```
- **Quy tắc Bất biến Bảo toàn Tiền tệ**:
  - $\sum \text{Debits} = \sum \text{Credits}$ cho từng giao dịch.
  - Toàn bộ quỹ `ESCROW_VAULT` phải khớp chính xác với tổng số dư tuyển thủ đã ký quỹ.

#### B. API cần kết nối
| Nghiệp vụ | Method | Đường dẫn API | Tình trạng Backend |
| :--- | :--- | :--- | :--- |
| **Đối soát ví Sandbox** | `POST` | `/admin/wallet/sandbox/tournaments/:id/reconcile` | 🟢 **Đã có sẵn & Đang được gọi** trong `SandboxSettlementController` |
| Thu tiền ký quỹ vào Quỹ giải | `POST` | `/admin/tournaments/instances/:id/capture-revenue` | 🟢 **Đã có sẵn** trong `TournamentRegistrationController:L317` |
| Chốt chia thưởng & Hoa hồng | `POST` | `/admin/tournaments/instances/:id/finalize-settlement` | 🟢 **Đã có sẵn** trong `TournamentRegistrationController:L335` |
| Đối soát quỹ giải đấu thật | `GET` | `/admin/tournaments/instances/:id/reconcile-fund` | 🟢 **Đã có sẵn** trong `TournamentRegistrationController:L370` |
| **Lấy danh sách Bút toán Sổ cái** | `GET` | `/admin/finance/ledger-entries` | 🟡 **Chưa có — Cần Backend bổ sung** |
| **Thống kê Tổng quỹ Ký quỹ (Vault)** | `GET` | `/admin/finance/vault-summary` | 🟡 **Chưa có — Cần Backend bổ sung** |

---

### Console 07: Sự Kiện Mùa Giải & Điểm Thưởng (SeasonEventConsole.tsx)

#### A. Dữ liệu trên giao diện Frontend
- **Cấu trúc `DynamicEventRule`**:
```typescript
interface DynamicEventRule {
  id: string; // "EVT-RULE-01"
  name: string; // "Chiến Binh Kiên Định"
  predicate: string; // "COMPLETED_MATCHES >= 5 && DISPUTE_RATE == 0"
  predicateDescription: string;
  rewardType: 'SEASON_POINTS' | 'TITLE_BADGE' | 'COSMETIC_FRAME';
  rewardValue: string; // "+150 Điểm Mùa Giải"
  status: 'ACTIVE' | 'DRAFT' | 'PAUSED';
}
```

#### B. API cần kết nối
| Nghiệp vụ | Method | Đường dẫn API | Tình trạng Backend |
| :--- | :--- | :--- | :--- |
| Thông tin mùa giải đang hoạt động | `GET` | `/seasons/active` | 🟢 **Đã có sẵn 100%** trong `SeasonController:L40` |
| Tạo mẫu sự kiện động | `POST` | `/admin/events/templates` | 🟢 **Đã có sẵn 100%** trong `EventEngineController:L18` |
| Tạo chiến dịch chiến dịch sự kiện | `POST` | `/admin/events/campaigns` | 🟢 **Đã có sẵn 100%** trong `EventEngineController:L29` |
| Kích hoạt chiến dịch sự kiện | `POST` | `/admin/events/campaigns/:id/activate` | 🟢 **Đã có sẵn 100%** trong `EventEngineController:L51` |
| Bảng xếp hạng mùa giải | `GET` | `/leaderboards/seasons/:seasonId` | 🟢 **Đã có sẵn 100%** trong `LeaderboardController` |

---

### Console 08: Cổng Tuân Thủ Pháp Lý Ra Mắt (ComplianceConsole.tsx)

#### A. Dữ liệu trên giao diện Frontend
- **Cấu trúc `ComplianceGate`**:
```typescript
interface ComplianceGate {
  id: string; // "GATE-01"
  name: string; // "Thẩm Định Pháp Lý Thi Đấu Kỹ Năng"
  category: string; // "Pháp Lý & Bản Quyền"
  status: 'BLOCKED_ALPHA' | 'COMPLIANT' | 'IN_REVIEW' | 'NOT_STARTED';
  description: string;
  evidenceRef: string; // "DOC-LEGAL-2026-OPINION-V2.pdf"
  isHardRequirementForProd: boolean; // true
}
```

#### B. API cần kết nối
| Nghiệp vụ | Method | Đường dẫn API | Tình trạng Backend |
| :--- | :--- | :--- | :--- |
| Danh sách cổng tuân thủ ra mắt | `GET` | `/admin/compliance/gates` | 🟢 **Đã có sẵn 100%** trong `ComplianceController:L26` |
| Cập nhật trạng thái cổng & bằng chứng | `POST` | `/admin/compliance/gates` | 🟢 **Đã có sẵn 100%** trong `ComplianceController:L32` |
| Đánh giá checklist điều kiện ra mắt | `GET` | `/admin/compliance/launch-checklist` | 🟢 **Đã có sẵn 100%** trong `ComplianceController:L43` |
| Tính toán khấu trừ thuế TNCN (10%) | `POST` | `/admin/compliance/tax-assessment` | 🟢 **Đã có sẵn 100%** trong `ComplianceController:L60` |

---

## 3. CÁC ENDPOINT BACKEND THIẾU & ĐẶC TẢ TRIỂN KHAI CHO BACKEND DEV

Dưới đây là các API **Backend Dev cần bổ sung** vào NestJS (`apps/api/src/modules/`):

### 1. `GET /api/v1/admin/tournaments/instances`
- **Module**: `apps/api/src/modules/tournament/presentation/tournament-registration.controller.ts`
- **Mục đích**: Cung cấp danh sách giải đấu chờ Admin duyệt trong `InstanceApprovalConsole.tsx`.
- **Query Database**:
  ```sql
  SELECT 
    i.id, i.status, i.capacity_teams,
    t.title as name, g.display_name as game,
    s.scheduled_start_at as slot_time,
    s.roster_lock_at as roster_lock_deadline,
    COUNT(DISTINCT e.team_id) FILTER (WHERE e.status = 'CONFIRMED') as ready_teams,
    COUNT(DISTINCT tm.id) FILTER (WHERE tm.status = 'FORMING') as forming_teams,
    op.id as operator_id, op.display_name as operator_name, op_prof.reliability_rate as operator_reliability,
    COALESCE(SUM(h.held_amount_v), 0) as total_escrow_held
  FROM tournament_instances i
  JOIN tournament_templates t ON i.template_id = t.id
  JOIN games g ON t.game_id = g.id
  LEFT JOIN schedule_slots s ON i.slot_id = s.id
  LEFT JOIN operator_assignments oa ON oa.instance_id = i.id AND oa.status = 'ACTIVE'
  LEFT JOIN users op ON oa.operator_user_id = op.id
  LEFT JOIN operator_profiles op_prof ON op.id = op_prof.user_id
  LEFT JOIN tournament_entries e ON e.instance_id = i.id
  LEFT JOIN teams tm ON tm.instance_id = i.id
  LEFT JOIN wallet_holds h ON h.instance_id = i.id AND h.status = 'HELD'
  WHERE ($1::text IS NULL OR i.status = $1)
  GROUP BY i.id, t.title, g.display_name, s.scheduled_start_at, s.roster_lock_at, op.id, op.display_name, op_prof.reliability_rate
  ORDER BY s.scheduled_start_at ASC;
  ```

---

### 2. `GET /api/v1/admin/finance/ledger-entries`
- **Module**: `apps/api/src/modules/wallet/presentation/sandbox-settlement.controller.ts`
- **Mục đích**: Cung cấp lịch sử bút toán sổ cái nợ/có cho `FinanceLedgerConsole.tsx`.
- **Query Database**:
  ```sql
  SELECT 
    le.id, le.transaction_hash as "txHash", le.created_at as timestamp,
    le.instance_id as "tournamentId", le.entry_type as "referenceType",
    le.description, le.status,
    le.debit_account, le.debit_amount,
    le.credit_account, le.credit_amount
  FROM tournament_ledger_entries le
  ORDER BY le.created_at DESC
  LIMIT $1 OFFSET $2;
  ```

---

### 3. `GET /api/v1/admin/dashboard/overview-metrics`
- **Module**: `apps/api/src/modules/tournament/presentation/tournament-registration.controller.ts`
- **Mục đích**: Cung cấp 4 thẻ thống kê và số liệu vẽ biểu đồ cho `AdminOverview.tsx`.
- **Query Database**: Aggregate counts từ `tournament_instances`, `wallet_holds`, `match_disputes`, `tournament_entries`.

---

### 4. `GET /api/v1/admin/operators`
- **Module**: `apps/api/src/modules/operation/presentation/local-operator.controller.ts`
- **Mục đích**: Cung cấp danh sách hồ sơ trọng tài, cấp bậc Tier, SLA và số review cho `OperatorTrustConsole.tsx`.
- **Query Database**: Join `users`, `operator_profiles`, `operator_qualifications`, `operator_reviews`.

---

## 4. HƯỚNG DẪN CHUYỂN ĐỔI FRONTEND TỪ MOCK DATA SANG DỮ LIỆU THẬT

### Bước 1: Kết nối các Console đã có sẵn API 100% (Ưu tiên số 1)
- **ComplianceConsole**: Nạp dữ liệu qua `adminApi.GET('/admin/compliance/gates')`.
- **ModerationConsole**: Nạp dữ liệu qua `adminApi.GET('/admin/moderation/reports')`.
- **SeasonEventConsole**: Nạp dữ liệu qua `adminApi.GET('/seasons/active')`.

```typescript
// Ví dụ mẫu chuẩn trong ComplianceConsole.tsx:
const [gates, setGates] = useState<ComplianceGate[]>([]);
const [isLoading, setIsLoading] = useState(true);

useEffect(() => {
  async function loadComplianceGates() {
    try {
      setIsLoading(true);
      const res = await adminApi.GET('/admin/compliance/gates');
      if (res.data?.success && res.data.data) {
        setGates(res.data.data);
      }
    } catch (err) {
      console.warn('[Admin] Lỗi kết nối compliance gates, dùng fallback demo:', err);
      setGates(PRODUCTION_LAUNCH_GATES);
    } finally {
      setIsLoading(false);
    }
  }
  loadComplianceGates();
}, []);
```

### Bước 2: Kết nối các Console phụ thuộc Query Endpoints mới (Ưu tiên số 2)
Sau khi Backend triển khai `GET /admin/tournaments/instances` và `GET /admin/finance/ledger-entries`, thay thế `INITIAL_INSTANCES` và `INITIAL_LEDGER_ENTRIES` bằng `adminApi.GET(...)` tương tự như trên.

---

## 5. CẬP NHẬT MỞ RỘNG (02/12/2026) — CONSOLE 09, CONSOLE 10 & PRESTIGE AVATAR FRAMES

Xem đầy đủ quyết định kiến trúc tại [ADR-0001](decisions/0001-user-profile-telemetry-age-policy-and-prestige-frames.md).

### Console 09: Tài Khoản, Đội Thi Đấu & Kho Khung Avatar Vinh Danh (`AccountsTeamsConsole.tsx` — `/?tab=accounts`)
- **Bố cục**: Bảng dữ liệu gọn phân trang phía Server (`LIMIT/OFFSET`) tách biệt 5 phân khu: **Players**, **Operators**, **Admin & RBAC**, **Tournament Teams (Spec §7.7)**, và **Kho Khung Vinh Danh (Frames)**.
- **Quy tắc hiển thị dữ liệu hồ sơ**:
  - **Độ tuổi**: Tính đúng số tuổi từ `identity.user_account.date_of_birth` (không gắn ký hiệu `<`, `>`, `≥`). Ba nhóm chính sách: Dưới 15 tuổi (*Chế độ Danh dự miễn phí*), 15–17 tuổi (*TK ngân hàng riêng có hạn mức*), Từ 18 tuổi (*Đầy đủ quyền thi đấu*).
  - **Thông tin liên hệ & Ngân hàng**: Admin đã xác thực được xem đầy đủ số điện thoại (`phone`) và tài khoản ngân hàng rút thưởng (`wallet.payout_account`) không che dấu `*` phục vụ hỗ trợ/đối soát; Public Profile vẫn ẩn hoàn toàn.
  - **Không có khung (`equipped_frame_key = NULL`)**: Hiển thị avatar tròn nguyên bản không hiệu ứng để tạo tương phản với **10 khung vinh danh thuộc 7 bậc hiếm** (`COMMON` → `LEGENDARY`, **Chuỗi 4 cấp Người Phụ Trách `ARBITER`**: `TVP_ARBITER_INITIATE` `OP1` [Probation] → `TVP_ARBITER_BRONZE` `OP2` [Bronze] → `TVP_ARBITER_GUARDIAN` `OP` [Silver] → `TVP_ARBITER_GRANDMASTER` `OP★` [Gold, giới hạn 30], `MYTHIC`, `SOVEREIGN` — `TVP_SOVEREIGN_SEAL` độc quyền Ban Quản Trị). Mỗi khung hiển thị rõ hộp **🎯 Điều kiện đạt được** (`effect_config.unlockCriteria`) và hỗ trợ lọc theo nhóm vai trò (`Người Chơi`, `Người Phụ Trách`, `Ban Quản Trị`). Hỗ trợ lớp phủ động qua CDN (`asset_url` + `asset_type`) và chính sách thời hạn (`PERMANENT`, `SEASONAL_NEXT_SEASON` 90 ngày, `CUSTOM_DURATION`).
  - **Luồng Khởi Tạo & Phê Duyệt Nhân Sự Quản Trị Nội Bộ (`subTab = 'admins'`)**: Tài khoản Quản trị **không** nâng cấp từ Người chơi hay Trọng tài mà được khởi tạo riêng từ hồ sơ nhân viên tuyển dụng chính thức của hệ thống; chỉ `SUPREME_MASTER` được lập hồ sơ & ký duyệt cấp tài khoản (`POST /api/v1/admin/accounts/staff-provision` + bắt buộc MFA TOTP/FIDO2 + tự động cấp `TVP_SOVEREIGN_SEAL`), và hỗ trợ **Offboarding** khóa tài khoản nhân sự, đăng xuất cưỡng chế, thu hồi `identity.local_staff.revoked_at` và gỡ khung Sovereign.

| Nghiệp vụ | Method | Đường dẫn API | Controller |
| :--- | :--- | :--- | :--- |
| Danh sách tài khoản phân trang | `GET` | `/api/v1/admin/accounts` | `AdminAccountsController` |
| Hồ sơ tổng hợp (Identity, Session IP/Device, Wallet, Career, Frames) | `GET` | `/api/v1/admin/accounts/:id/profile` | `AdminAccountsController` |
| Cập nhật trạng thái / vai trò / Force Logout / Ẩn Avatar-Bio UGC | `POST` | `/api/v1/admin/accounts/:id/{status,roles,revoke-sessions,ugc-status}` | `AdminAccountsController` |
| Người dùng tự cập nhật hồ sơ (DOB, SĐT, Bio, Handle, TK Ngân hàng) | `PATCH` | `/api/v1/users/me/profile` | `LocalAuthController` |
| Danh sách & thao tác Đội thi đấu theo giải (`TournamentTeam`) | `GET/POST` | `/api/v1/admin/teams`, `/api/v1/admin/teams/:id/{status,captain}` | `AdminTeamsController` |
| Danh mục Khung Avatar Vinh Danh (Catalog + Holders) | `GET/POST` | `/api/v1/admin/frames`, `/api/v1/admin/frames/holders/:frameKey` | `AdminAvatarFramesController` |
| Trao khung (tự tính `valid_until`) & Thu hồi về không khung (`NULL`) | `POST` | `/api/v1/admin/frames/{grant,revoke}` | `AdminAvatarFramesController` |

### Console 10: Trung Tâm Thông Báo & Hỗ Trợ Khiếu Nại (`CommsSupportConsole.tsx` — `/?tab=comms`)
- Quản lý phát sóng Critical Inbox (`ALL_PLAYERS`, `OPERATORS`, `TEAM_CAPTAINS`) và xử lý Support Tickets / Kháng cáo tài khoản.

| Nghiệp vụ | Method | Đường dẫn API | Controller |
| :--- | :--- | :--- | :--- |
| Danh sách & gửi Broadcast thông báo toàn hệ thống | `GET/POST` | `/api/v1/admin/notifications/broadcasts` | `AdminCommsSupportController` |
| Danh sách & xử lý Support Tickets / Appeals | `GET/POST` | `/api/v1/admin/support/tickets`, `/api/v1/admin/support/tickets/:id/resolve` | `AdminCommsSupportController` |
| Đối soát rút thưởng & Quản lý Gói định phí (Pricing Plans) | `GET/POST` | `/api/v1/admin/withdrawals/audit*`, `/api/v1/admin/tournaments/pricing-plans*` | `AdminWithdrawalAuditController`, `AdminPricingPlanController` |

### Console 11 & Nâng Cấp Nhóm 2 + Nhóm 3 Thực Chiến (02/12/2026 – 03/12/2026)
- **Console 11 — Ngoại Lệ No-Show, Walkover & Sửa Kết Quả (`ExceptionsCorrectionsConsole.tsx` — `/?tab=exceptions`)**: Nối live với `GET /admin/moderation/exception-cases`, `POST /admin/moderation/exception-cases/:id/proposals`, `POST /admin/moderation/exception-proposals/:id/approve`, `POST /admin/finance/exception-cases/:id/compensation-plan`, `POST /admin/wallet/sandbox/tournaments/:id/walkover-distribution`, `GET /admin/finance/result-corrections/:id/assessment`, và `POST /admin/finance/result-corrections/:id/plans` (`approve` / `release`).
- **Nâng cấp `CompetitionConsole.tsx` & `OperatorTrustConsole.tsx` (2B + Onboarding Queue)**: Thêm tab **Chính sách Đăng ký & Điều khoản Hàng đợi** (`POST /admin/tournaments/registration-policies`, `/:id/approve`, `POST /admin/compliance/queue-terms`), tab **Duyệt Đơn Lên Người Phụ Trách (`Player → Operator`)** nối live `GET /admin/operator/applications` + `POST /admin/operator/applications/:id/review` (4 cổng tuân thủ: tuổi thật từ DOB, eKYC, Fair-Play 90%+, 0 nợ phạt/án phạt; thẻ định danh kê khai chuẩn PDPD kèm ảnh 3×4 & TK ngân hàng; tự động cấp `TVP_ARBITER_INITIATE` `OP1` qua `POST /admin/frames/grant`), và tab **Chuẩn Sát Hạch Game/Mode & Ca Trực Mở** (`GET/POST /admin/operator/qualification-policies`).
- **Nâng cấp `SeasonEventConsole.tsx` & `ComplianceConsole.tsx` (2C)**: Thêm thanh chốt mùa & đối soát Quỹ 20% (`POST /admin/seasons/:id/reward-fund/estimate`, `/grant-rewards`), chọn trực tiếp `frame_key` cho sự kiện thưởng `FRAME`, cùng 2 tab **Thuế TNCN 10% (PIT) & Hồ sơ NPH** (`POST /admin/compliance/tax-assessment`, `/publishers`) và **Hạn chế tham gia do nợ phạt** (`wallet.penalty_obligation`).
- **Nhóm 3 Thực Chiến — Duyệt Nạp V (SLA 24h) & Nhật Ký Kiểm Toán Toàn Hệ Thống (03/12/2026)**:
  - **Duyệt Nạp V (SLA 24h) trong `FinanceLedgerConsole.tsx` (`/?tab=finance` → sub-tab `💳 Duyệt Nạp V (SLA 24h)`)**: Nối live `GET /api/v1/admin/finance/deposits` và `POST /api/v1/admin/finance/deposits/:id/decision` (`AdminWithdrawalAuditController`, quyền `FINANCE`). Hỗ trợ đếm ngược hạn xử lý 24 giờ, mở rộng inline đối chiếu đầy đủ STK/chủ tài khoản/nội dung `TVP-NAP-...`/mã giao dịch `FT`, xem biên lai chuyển khoản qua Portal modal, **chặn cộng trùng mã FT ở cả client và server (`HTTP 409 ConflictException`)**, và tự động sinh bút toán sổ cái kép `DEPOSIT_TOPUP_CREDIT` (`Nợ SYS_DEPOSIT_CLEARING_BANK / Có USER_WALLET_AVAILABLE`).
  - **Kiểm Toán Toàn Hệ Thống trong `ComplianceConsole.tsx` (`/?tab=compliance` → sub-tab `📜 Kiểm Toán Toàn Hệ Thống`)**: Nối live `GET /api/v1/admin/audit-logs` (`AdminAuditLogsController`) truy vấn trực tiếp `audit.audit_log` kèm join `identity.user_account`, lọc theo từ khóa & phân hệ (`FINANCE`, `ACCOUNTS`, `OPERATORS`, `MODERATION`, `FRAMES`, `COMPLIANCE`, `SYSTEM`), mở rộng payload `metadata` JSONB + `correlation_id` ngay dưới từng dòng và xuất báo cáo `CSV` (UTF-8 BOM) / `JSON`.
  - **AI Thư Ký Điều Hành Mika v3.0 (`MikaSecretaryWidget.tsx` + `mika-animator.ts` + `AdminSettingsConsole.tsx` + `AdminAssistantController` — 03/12/2026)**:
    - Mount cố định tại `app/layout.tsx` (không bị ảnh hưởng khi chuyển tab/route, lưu trạng thái & hội thoại qua `sessionStorage`). Sử dụng **Keyframe Clip Sequencer** cho đủ 73 frame / 11 hàng (`tvp-chibi-spritesheet.{png,json}`), bóng đổ động 3D, nhảy nhiều bậc (Multi-Hop) leo đậu trên các ô thẻ DOM, chỉ chỏ mục tiêu (`present_point` + vòng sáng Laser Crimson), nhìn theo hướng con trỏ chuột (không xoay đầu vòng vòng) và cảnh giác nút rủi ro khi hover > 2s.
    - **Khung Thư Ký 3 Tab (`💬 Trò chuyện` | `📋 Việc & Lịch` | `📊 Báo Cáo Ca`)**: Hỗ trợ giọng nói Tiếng Việt (`Web Speech API` + `Alt+M`), Slash Commands (`/`), Thẻ Xin Phép Checklist đa bước, báo cáo việc tồn đọng có Snooze 30p, lịch trình trong ngày, báo cáo kết quả ca trực (Copy Markdown) và mục **Đạt yêu cầu sẵn sàng duyệt (khóa cứng loại trừ toàn bộ Nạp/Rút Ví V)**.
    - **Backend BYOK đa Model & Briefing** (`GET /api/v1/admin/assistant/briefing`, `GET/POST /api/v1/admin/assistant/config`, `POST /admin/assistant/test-connection`, `POST /admin/assistant/chat`, `POST /admin/assistant/execute-action`): hỗ trợ `LOCAL_BUILTIN` (0đ), `GEMINI`, `OPENAI`, `ANTHROPIC`, `OPENAI_COMPATIBLE`, mã hóa API Key `AES-256-GCM` tại máy chủ và chốt chặn `confirmedByAdmin: true` ghi rõ `assistedBy: 'MIKA_AI_SECRETARY'` vào `audit.audit_log`.
