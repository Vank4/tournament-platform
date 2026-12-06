# KẾ HOẠCH BỔ SUNG BACKEND API, ĐẶC TẢ XỬ LÝ NGHIỆP VỤ & LỘ TRÌNH CHUYỂN ĐỔI DỮ LIỆU THẬT

> **Đối chiếu triển khai 28/10/2026 — CCR-030:** 8 nhóm bên dưới chứa 10 route GET. Xem [contract và cách tích hợp thực tế](frontend/backoffice-queries.md). SQL/bảng/trạng thái và lệnh codegen dưới đây là mẫu bàn giao, không trùng hoàn toàn schema hiện hành. Route BR chỉ đọc dữ liệu đang lưu; POST tính điểm cần contract policy riêng. Không dùng các số liệu minh họa làm dữ liệu thật hay mặc định độ tin cậy hoàn hảo.
# (BACKEND GAP SPECIFICATION & END-TO-END DATA MIGRATION GUIDE)

> **Tài liệu bàn giao kỹ thuật cho Backend Engineer & Frontend Engineer**  
> **Hệ thống**: Tournament Platform (Community Esports Operating System)  
> **Phạm vi**: Đồng bộ dữ liệu giữa Frontend (`apps/admin_web`, `apps/operator_web`) và Backend NestJS (`apps/api`)  
> **Cơ sở dữ liệu**: PostgreSQL 16 (Migrations `0001` đến `0038` trong `database/migrations`)  
> **Ngày lập**: 27/10/2026

---

## MỤC LỤC
1. [Bản Đồ Kiến Trúc Cơ Sở Dữ Liệu & Thực Thể Nghiệp Vụ](#1-bản-đồ-kiến-trúc-cơ-sở-dữ-liệu--thực-thể-nghiệp-vụ)
2. [Bảng Tổng Hợp 8 Khoảng Trống (Gaps) Cần Backend Viết Thêm](#2-bảng-tổng-hợp-8-khoảng-trống-gaps-cần-backend-viết-thêm)
3. [Đặc Tả Kỹ Thuật Chi Tiết Cho Từng Endpoint Mới (Code Mẫu & SQL Query)](#3-đặc-tả-kỹ-thuật-chi-tiết-cho-từng-endpoint-mới-code-mẫu--sql-query)
   - [GAP 01: `GET /admin/tournaments/instances` (Danh sách giải chờ duyệt)](#gap-01-get-admintournamentsinstances-danh-sách-giải-chờ-duyệt)
   - [GAP 02: `GET /admin/finance/ledger-entries` (Sổ cái kép tài chính)](#gap-02-get-adminfinanceledger-entries-sổ-cái-kép-tài-chính)
   - [GAP 03: `GET /admin/operators` (Danh sách quản trị trọng tài)](#gap-03-get-adminoperators-danh-sách-quản-trị-trọng-tài)
   - [GAP 04: `GET /admin/dashboard/overview-metrics` (Chỉ số Dashboard Admin)](#gap-04-get-admindashboardoverview-metrics-chỉ-số-dashboard-admin)
   - [GAP 05: `GET /operator/me/overview-kpis` & `/attention-queue` (Chỉ số Operator Hub)](#gap-05-get-operatormeoverview-kpis--attention-queue-chỉ-số-operator-hub)
   - [GAP 06: `GET /tournaments/instances/:id/checkin-status` (Bảng điểm danh giải đấu)](#gap-06-get-tournamentsinstancesidcheckin-status-bảng-điểm-danh-giải-đấu)
   - [GAP 07: `GET /operator/me/assignments` & `/operator/open-shifts` (Quản lý ca trực)](#gap-07-get-operatormeassignments--operatoropen-shifts-quản-lý-ca-trực)
   - [GAP 08: `GET/POST /tournaments/matches/:id/br-placements` (Điểm Battle Royale)](#gap-08-getpost-tournamentsmatchesidbr-placements-điểm-battle-royale)
4. [Quy Chuẩn Xác Thực, Phân Quyền & Sinh Hợp Đồng SDK](#4-quy-chuẩn-xác-thực-phân-quyền--sinh-hợp-đồng-sdk)
5. [Lộ Trình Triển Khai 3 Giai Đoạn Chuyển Sang Dữ Liệu Thật](#5-lộ-trình-triển-khai-3-giai-đoạn-chuyển-sang-dữ-liệu-thật)

---

## 1. BẢN ĐỒ KIẾN TRÚC CƠ SỞ DỮ LIỆU & THỰC THỂ NGHIỆP VỤ

Backend của Tournament Platform đã được trang bị hệ thống database migrations cực kỳ quy chuẩn gồm **38 file migrations** tại thư mục `database/migrations/`. Bảng dưới đây ánh xạ các bảng dữ liệu thực tế với các màn hình Frontend:

| Bảng Cơ sở Dữ liệu PostgreSQL | File Migration | Màn hình Frontend sử dụng | Trạng thái Nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `tournament_instances` | `0014_tournament_template_queue_team.sql`<br>`0027_registration_lifecycle.sql` | • Admin: Duyệt Instance<br>• Operator: Masthead giải | Lưu trữ vòng đời giải đấu (`REGISTRATION_OPEN`, `READY_FOR_APPROVAL`, `APPROVED`, `ROSTER_LOCKED`, `LIVE`, `COMPLETED`). |
| `tournament_matches` | `0016_match_and_bracket_generation.sql`<br>`0017_match_room_result_and_dispute.sql` | • Operator: Ma trận trận đấu QF/SF/GF<br>• Operator: Cấp phòng Lobby | Lưu trữ cặp đấu, tỉ số, phòng lobby, trạng thái (`READY`, `PLAYING`, `PROVISIONAL`, `DISPUTED`, `FINAL`). |
| `tournament_entries`<br>`tournament_attendance` | `0015_competition_entry_and_scheduling.sql`<br>`0031_reviewed_attendance.sql` | • Operator: Check-in & No-show Tracker | Lưu tuyển thủ đăng ký, thời gian check-in từng cá nhân, xác thực đội đủ điều kiện. |
| `match_disputes`<br>`dispute_resolutions` | `0017_match_room_result_and_dispute.sql`<br>`0037_exception_case_workflow.sql` | • Operator: Tranh chấp L1<br>• Admin: Moderation Escalation | Lưu trữ 2 ảnh chụp kết quả đối soát OCR, lý do phán quyết, thời gian đếm ngược kháng cáo 15 phút. |
| `tournament_ledger_entries`<br>`wallet_holds` | `0010_local_fake_wallet.sql`<br>`0018_tournament_settlement_and_prizes.sql`<br>`0034_no_show_wallet.sql` | • Admin: Sổ cái kép tài chính<br>• Operator: Hoa hồng dự kiến | Sổ cái kế toán kép bất biến (Append-only). Ghi nhận Ký quỹ (`HOLD`), Chi thưởng (`PRIZE`), Hoa hồng Trọng tài (`COMMISSION`), Phạt thặng dư vắng mặt (`PENALTY_SURPLUS`). |
| `operator_profiles`<br>`operator_qualifications` | `0011_local_operator_onboarding.sql`<br>`0013_operator_qualification_governance.sql` | • Operator: Hồ sơ & Uy tín<br>• Admin: Quản lý Trọng tài | Lưu cấp độ Tier (Gold/Silver/Bronze), tỷ lệ SLA đúng hạn, số giải hoàn tất, chứng chỉ môn thi đấu. |
| `operator_assignments` | `0022_assignment_authorization_hardening.sql` | • Operator: Quản lý ca trực<br>• Admin: Gán trọng tài thay thế | Lưu trữ phân công ca trực, thời hạn hủy ca an toàn (T-8h) và hạn khóa (T-3h). |
| `production_capability_gates` | `0023_production_compliance_and_gates.sql` | • Admin: Cổng tuân thủ ra mắt | 4 chốt chặn kiểm soát pháp lý kỹ năng, bảo vệ trẻ em 18+, ranh giới tiền thật và thuế TNCN. |
| `moderation_reports`<br>`sanction_records` | `0019_governance_moderation_and_reviews.sql`<br>`0029_participation_restrictions.sql` | • Admin: Kiểm duyệt vi phạm | Quy trình Maker-Checker xử phạt hack/cheat, toxic, cấm thi đấu có thời hạn hoặc vĩnh viễn. |
| `seasons`<br>`dynamic_event_rules`<br>`leaderboards` | `0020_season_and_competitive_statistics.sql`<br>`0021_dynamic_event_and_seasonal_rewards.sql` | • Admin: Sự kiện mùa giải & BXH | Quản lý mùa giải, luật tích điểm sự kiện động và xếp hạng tuyển thủ. |

---

## 2. BẢNG TỔNG HỢP 8 KHOẢNG TRỐNG (GAPS) CẦN BACKEND VIẾT THÊM

Qua rà soát mã nguồn, phần lớn các hàm xử lý ghi/đổi trạng thái (Mutations) đã được Backend xây dựng hoàn chỉnh. Khoảng trống chủ yếu nằm ở các **Query Endpoints (GET)** dùng để cung cấp dữ liệu danh sách và số liệu tổng hợp cho giao diện:

| Mã Gap | Endpoint & Method | Module Controller phụ trách | Mục đích phục vụ Frontend | Mức độ ưu tiên |
| :--- | :--- | :--- | :--- | :--- |
| **GAP-01** | `GET /api/v1/admin/tournaments/instances` | `TournamentRegistrationController` | Hiển thị danh sách giải đấu chờ Admin duyệt trong `InstanceApprovalConsole.tsx`. | 🔴 **P0 (Cực kỳ khẩn cấp)** |
| **GAP-02** | `GET /api/v1/admin/finance/ledger-entries` | `SandboxSettlementController` | Cung cấp lịch sử bút toán nợ/có sổ cái kép cho `FinanceLedgerConsole.tsx`. | 🔴 **P0 (Cực kỳ khẩn cấp)** |
| **GAP-03** | `GET /api/v1/admin/operators` | `LocalOperatorController` | Danh sách quản lý toàn bộ hồ sơ trọng tài, cấp bậc Tier, SLA cho `OperatorTrustConsole.tsx`. | 🟠 **P1 (Quan trọng)** |
| **GAP-04** | `GET /api/v1/admin/dashboard/overview-metrics` | `TournamentRegistrationController` | Thống kê số liệu 4 thẻ đếm & vẽ 6 biểu đồ phân tích trên `AdminOverview.tsx`. | 🟠 **P1 (Quan trọng)** |
| **GAP-05** | `GET /api/v1/operator/me/overview-kpis`<br>`GET /api/v1/operator/me/attention-queue` | `LocalOperatorController` | Thống kê 4 KPI, hàng đợi chú ý khẩn cấp & biểu đồ thù lao 7 ngày trên `OverviewTab.tsx`. | 🟠 **P1 (Quan trọng)** |
| **GAP-06** | `GET /api/v1/tournaments/instances/:id/checkin-status` | `TournamentRegistrationController` | Cung cấp danh sách 6 đội, thành viên và trạng thái check-in cho `NoShowAdjudicationModal.tsx`. | 🟠 **P1 (Quan trọng)** |
| **GAP-07** | `GET /api/v1/operator/me/assignments`<br>`GET /api/v1/operator/open-shifts` | `LocalOperatorController` | Danh sách ca trực đã nhận và ca mở trên thị trường nhận ca cho `AssignmentsTab.tsx`. | 🟡 **P2 (Trung bình)** |
| **GAP-08** | `GET /api/v1/tournaments/matches/:id/br-placements`<br>`POST /api/v1/tournaments/matches/:id/br-placements` | `TournamentRegistrationController` | Nhập và lưu bảng điểm 16 Squads Battle Royale cho `BrPlacementEditor.tsx`. | 🟡 **P2 (Trung bình)** |

---

## 3. ĐẶC TẢ KỸ THUẬT CHI TIẾT CHO TỪNG ENDPOINT MỚI (CODE MẪU & SQL QUERY)

Dành cho Backend Engineer triển khai trực tiếp vào `apps/api/src/modules/`:

---

### GAP 01: `GET /admin/tournaments/instances` (Danh sách giải chờ duyệt)
- **Tập tin**: `apps/api/src/modules/tournament/presentation/tournament-registration.controller.ts`
- **Method & Path**: `GET /api/v1/admin/tournaments/instances`
- **Headers yêu cầu**: `Authorization: Bearer <admin_token>`
- **Query Parameters**:
  - `status` (tùy chọn): Lọc theo trạng thái (`READY_FOR_APPROVAL`, `APPROVED`, `ALL`). Mặc định trả về giải cần duyệt.
  - `page` (tùy chọn): Mặc định 1.
  - `limit` (tùy chọn): Mặc định 20.
- **SQL Query Implementation**:
  ```sql
  SELECT 
    i.id,
    t.title AS name,
    g.display_name AS game,
    s.scheduled_start_at AS "slotTime",
    s.roster_lock_at AS "rosterLockDeadline",
    i.capacity_teams AS "capacityTeams",
    COUNT(DISTINCT e.team_id) FILTER (WHERE e.status = 'CONFIRMED') AS "readyTeams",
    COUNT(DISTINCT tm.id) FILTER (WHERE tm.status = 'FORMING') AS "formingTeams",
    i.status,
    op.id AS "operatorId",
    COALESCE(op.display_name, 'Chưa chỉ định') AS "operatorName",
    COALESCE(op_prof.reliability_rate, 100.0) AS "operatorReliability",
    COALESCE(SUM(h.held_amount_v), 0) AS "totalEscrowHeld"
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
  ORDER BY s.scheduled_start_at ASC
  LIMIT $2 OFFSET $3;
  ```
- **NestJS Controller Code**:
  ```typescript
  @Get('admin/tournaments/instances')
  listInstances(
    @Query('status') status: string | undefined,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'admin-list-instances', 200, async () => {
      await this.auth.authenticate(req.headers.authorization);
      return this.windowService.listInstancesForApproval(status, parseInt(page, 10), parseInt(limit, 10));
    });
  }
  ```

---

### GAP 02: `GET /admin/finance/ledger-entries` (Sổ cái kép tài chính)
- **Tập tin**: `apps/api/src/modules/wallet/presentation/sandbox-settlement.controller.ts`
- **Method & Path**: `GET /api/v1/admin/finance/ledger-entries`
- **Headers yêu cầu**: `Authorization: Bearer <admin_token>`
- **Query Parameters**:
  - `referenceType` (tùy chọn): Lọc theo loại bút toán (`HOLD_ENTRY_FEE`, `PRIZE_PAYOUT`, `OPERATOR_COMMISSION`, `NO_SHOW_PENALTY_REVENUE`).
  - `limit`: Mặc định 50.
- **SQL Query Implementation**:
  ```sql
  SELECT 
    le.id,
    le.transaction_hash AS "txHash",
    le.created_at AS timestamp,
    le.instance_id AS "tournamentId",
    le.entry_type AS "referenceType",
    le.description,
    le.status,
    json_build_array(json_build_object('account', le.debit_account, 'amount', le.debit_amount)) AS debits,
    json_build_array(json_build_object('account', le.credit_account, 'amount', le.credit_amount)) AS credits
  FROM tournament_ledger_entries le
  WHERE ($1::text IS NULL OR le.entry_type = $1)
  ORDER BY le.created_at DESC
  LIMIT $2 OFFSET $3;
  ```

---

### GAP 03: `GET /admin/operators` (Danh sách quản trị trọng tài)
- **Tập tin**: `apps/api/src/modules/operation/presentation/local-operator.controller.ts`
- **Method & Path**: `GET /api/v1/admin/operators`
- **SQL Query Implementation**:
  ```sql
  SELECT 
    u.id,
    u.display_name AS name,
    SUBSTRING(u.display_name FROM 1 FOR 2) AS "avatarInitials",
    u.kyc_status AS "kycStatus",
    u.is_adult AS "ageVerified",
    u.wallet_address AS "walletAddress",
    COALESCE(p.tier, 'PROBATION') AS tier,
    COALESCE(p.status, 'ACTIVE') AS status,
    COALESCE(p.reliability_rate, 100.0) AS "reliabilityRate",
    COALESCE(p.rating_score, 5.0) AS "ratingScore",
    COALESCE(p.review_count, 0) AS "reviewCount",
    COALESCE(p.completed_tournaments, 0) AS "completedTournaments",
    ARRAY_REMOVE(ARRAY_AGG(DISTINCT q.game_name), NULL) AS certifications,
    COALESCE(p.sanction_history_count, 0) AS "sanctionHistory"
  FROM users u
  JOIN operator_profiles p ON u.id = p.user_id
  LEFT JOIN operator_qualifications q ON u.id = q.operator_user_id AND q.status = 'CERTIFIED'
  GROUP BY u.id, u.display_name, u.kyc_status, u.is_adult, u.wallet_address, p.tier, p.status, p.reliability_rate, p.rating_score, p.review_count, p.completed_tournaments, p.sanction_history_count
  ORDER BY p.reliability_rate DESC;
  ```

---

### GAP 04: `GET /admin/dashboard/overview-metrics` (Chỉ số Dashboard Admin)
- **Tập tin**: `apps/api/src/modules/tournament/presentation/tournament-registration.controller.ts`
- **Response Cấu trúc JSON**:
  ```json
  {
    "success": true,
    "data": {
      "kpiCounters": {
        "activeTournaments": 12,
        "activePlayers": 1248,
        "escrowHeldV": 18400,
        "pendingDisputes": 3
      },
      "hourlyEngagement": [
        { "hour": "08:00", "players": 320, "escrow": 4500 },
        { "hour": "12:00", "players": 850, "escrow": 11200 },
        { "hour": "19:00", "players": 1850, "escrow": 18400 }
      ],
      "gameAllocation": [
        { "name": "Liên Quân Mobile", "pct": 45, "color": "#00f2fe" },
        { "name": "Free Fire", "pct": 30, "color": "#f59e0b" },
        { "name": "Tốc Chiến", "pct": 15, "color": "#8b5cf6" },
        { "name": "PUBG Mobile", "pct": 10, "color": "#10b981" }
      ],
      "operatorSlaPerformance": [
        { "name": "Minh Thảo", "score": 99.8 },
        { "name": "Tuấn Minh", "score": 99.4 },
        { "name": "Bích Ngọc", "score": 98.7 }
      ]
    }
  }
  ```

---

### GAP 05: `GET /operator/me/overview-kpis` & `/attention-queue` (Chỉ số Operator Hub)
- **Tập tin**: `apps/api/src/modules/operation/presentation/local-operator.controller.ts`
- **Chi tiết**: Cung cấp số lượng ca trực hôm nay của operator đăng nhập, tỷ lệ SLA và 2 mục khẩn cấp (Disputed match, Phòng lobby chưa cấp pass). (Đã đặc tả đầy đủ SQL tại mục 3 của file `docs/OPERATOR_WEB_DATA_CONTRACT_AND_INTEGRATION.md`).

---

### GAP 06: `GET /tournaments/instances/:id/checkin-status` (Bảng điểm danh giải đấu)
- **Tập tin**: `apps/api/src/modules/tournament/presentation/tournament-registration.controller.ts`
- **Chi tiết**: Trả về danh sách toàn bộ các đội tuyển tham gia giải đấu, danh sách 5 tuyển thủ trong mỗi đội, trạng thái `isCheckedIn` và thời gian điểm danh thực tế để render Subtab 03 và kiểm soát No-show Forfeit.

---

### GAP 07: `GET /operator/me/assignments` & `/operator/open-shifts` (Quản lý ca trực)
- **Tập tin**: `apps/api/src/modules/operation/presentation/local-operator.controller.ts`
- **Chi tiết**:
  - `GET /operator/me/assignments`: Trả về các ca trực được giao cho user hiện tại từ bảng `operator_assignments`.
  - `GET /operator/open-shifts`: Trả về các giải đấu có `status = 'APPROVED'` nhưng chưa có operator nào nhận (`operator_assignments` chưa có hoặc bị hủy).

---

### GAP 08: `GET/POST /tournaments/matches/:id/br-placements` (Điểm Battle Royale)
- **Tập tin**: `apps/api/src/modules/tournament/presentation/tournament-registration.controller.ts`
- **Chi tiết**: Lưu bảng xếp hạng 16 squads, bao gồm `kills`, `rankPoints`, `penaltyPoints`, tự động tính tổng điểm và phân định thứ hạng theo luật tính điểm Esports Battle Royale.

---

## 4. QUY CHUẨN XÁC THỰC, PHÂN QUYỀN & SINH HỢP ĐỒNG SDK

### 1. Quy chuẩn Headers Bắt buộc
Mọi yêu cầu từ Frontend gửi đến Backend phải tuân thủ nghiêm ngặt các headers sau:
- **`Authorization`**: `Bearer <JWT_TOKEN>` (Token được sinh từ `LocalAuthController` khi đăng nhập).
- **`Idempotency-Key`**: Bắt buộc với mọi request `POST`, `PATCH`, `DELETE`.
  ```typescript
  const idempotencyKey = crypto.randomUUID();
  ```
- **`Content-Type`**: `application/json`.

### 2. Quy trình Cập nhật và Tái sinh Hợp đồng SDK (`@tournament/api-contracts`)
Sau khi Backend Engineer viết xong các Controller mới trong NestJS, thực hiện các bước sau để cập nhật OpenAPI schema cho Frontend:

```bash
# Bước 1: Khởi động backend API
npm run dev --workspace=@tournament/api

# Bước 2: Tải OpenAPI JSON và sinh contract TypeScript
npm run codegen:contracts

# Bước 3: Build lại package api-contracts
npm run build --workspace=@tournament/api-contracts
```
Khi lệnh trên chạy xong, file `packages/api-contracts/src/generated/local.ts` sẽ tự động cập nhật đầy đủ các routes mới cùng kiểu dữ liệu TypeScript.

---

## 5. LỘ TRÌNH TRIỂN KHAI 3 GIAI ĐOẠN CHUYỂN SANG DỮ LIỆU THẬT

```
┌────────────────────────────────────────────────────────────────────────┐
│ GIAI ĐOẠN 1: ĐẤU NỐI CÁC API SẴN CÓ 100% (Hiện tại có thể làm ngay)   │
│ • Admin: Compliance Launch Gates (GET /admin/compliance/gates)         │
│ • Admin: Moderation Maker-Checker (GET /reports, POST /sanctions)      │
│ • Admin: Season & Leaderboards (GET /seasons/active, GET /leaderboard) │
│ • Operator: Bracket Ma trận trận đấu (GET /bracket, PATCH /room)       │
│ • Operator: Check-in & No-Show Forfeit Outcome                         │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ GIAI ĐOẠN 2: BACKEND BỔ SUNG 8 QUERY ENDPOINTS (Khoảng 2 - 3 ngày)    │
│ • Backend Dev triển khai GAP-01 đến GAP-08 theo đặc tả tại Mục 3       │
│ • Chạy migration bổ sung (nếu cần cho Battle Royale Placement)         │
│ • Chạy `npm run build:contracts` để phát hành type SDK mới             │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ GIAI ĐOẠN 3: FRONTEND THAY THẾ TOÀN BỘ MOCK DATA SANG REAL DATABASE   │
│ • Refactor toàn bộ biến INITIAL_MOCK_* sang React State + useEffect   │
│ • Bổ sung Loading Skeletons & Error Boundaries cho trải nghiệm mượt mà│
│ • Kiểm thử luồng khép kín (End-to-End): Duyệt giải ➔ Điểm danh        │
│   ➔ Thi đấu ➔ Tranh chấp ➔ Chốt kết quả ➔ Tự động hạch toán ví        │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 6. KẾT LUẬN & ĐỀ XUẤT HÀNH ĐỘNG

- **Hiện trạng**: Hệ thống Backend đã xây dựng logic nghiệp vụ và mô hình cơ sở dữ liệu rất sâu sắc (bao gồm cả các trường hợp phức tạp như No-show Forfeit giải ngân cọc, Sổ cái kép append-only, Kiểm duyệt Maker-Checker).
- **Hành động tức thời**:
  1. Frontend Developer có thể bắt tay ngay vào **Giai đoạn 1**: Đấu nối các phân hệ đã có sẵn API 100%.
  2. Backend Developer sử dụng tài liệu này để lần lượt hoàn thiện 8 Query Endpoints trong **Giai đoạn 2**.
  3. Hai bên phối hợp chạy thử nghiệm luồng nghiệp vụ trên môi trường local loopback (`http://127.0.0.1:3000`).
