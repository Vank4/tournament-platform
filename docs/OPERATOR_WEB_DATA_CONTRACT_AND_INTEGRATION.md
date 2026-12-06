# ĐẶC TẢ DỮ LIỆU GIAO DIỆN, HỢP ĐỒNG API & HƯỚNG DẪN KẾT NỐI
# CỔNG ĐIỀU HÀNH TRỌNG TÀI (OPERATOR WEB)

> **Backend cập nhật 28/10/2026:** Các query GAP-05–08 đã có route và typed SDK. Dùng [contract tích hợp CCR-030](frontend/backoffice-queries.md); check-in có roster thật, BR hiện chỉ đọc và chưa có POST tính điểm. Mock/SQL và ghi chú “chưa có” bên dưới là nội dung bàn giao cũ, không thay thế contract hiện hành.

> **Tài liệu tham chiếu kỹ thuật cho Frontend & Backend Developer**  
> **Ứng dụng**: `apps/operator_web` (Next.js 16 / Port 4100)  
> **Backend API**: `apps/api` (NestJS / Port 3000 / Prefix `/api/v1`)  
> **Hợp đồng SDK**: `@tournament/api-contracts` (OpenAPI v3)  
> **Ngày lập**: 27/10/2026

---

## MỤC LỤC
1. [Tổng quan Kiến trúc Dữ liệu Operator Web](#1-tổng-quan-kiến-trúc-dữ-liệu-operator-web)
2. [Đặc tả Dữ liệu từng Phân hệ & Ma trận Kết nối API](#2-đặc-tả-dữ-liệu-từng-phân-hệ--ma-trận-kết-nối-api)
   - [Phân hệ 1: Tổng quan & Chú ý (OverviewTab.tsx)](#phân-hệ-1-tổng-quan--chú-ý-overviewtabtsx)
   - [Phân hệ 2: Phòng Điều Hành Giải Đấu (OperationsConsole.tsx)](#phân-hệ-2-phòng-điều-hành-giải-đấu-operationsconsoletsx)
     - [2.1 Header/Masthead Giải đấu Trực tiếp](#21-headermasthead-giải-đấu-trực-tiếp)
     - [2.2 Subtab 01: Ma Trận Trận Đấu (Live Match Matrix)](#22-subtab-01-ma-trận-trận-đấu-live-match-matrix)
     - [2.3 Subtab 02: Bảng Xếp Hạng Battle Royale (BrPlacementEditor.tsx)](#23-subtab-02-bảng-xếp-hạng-battle-royale-brplacementeditortsx)
     - [2.4 Subtab 03: Check-in & Xử Phạt No-Show (NoShowAdjudicationModal.tsx)](#24-subtab-03-check-in--xử-phạt-no-show-noshowadjudicationmodaltsx)
     - [2.5 Subtab 04: Cấp Phòng Lobby & Bảo Mật Credential](#25-subtab-04-cấp-phòng-lobby--bảo-mật-credential)
     - [2.6 Subtab 05: Phân Xử Tranh Chấp L1 & Kháng Cáo](#26-subtab-05-phân-xử-tranh-chấp-l1--kháng-cáo)
     - [2.7 Subtab 06: Official Match Thread & Kháng Nghị](#27-subtab-06-official-match-thread--kháng-nghị)
     - [2.8 Subtab 07: Nghiệm Thu Ca Trực & Giải Ngân Hoa Hồng](#28-subtab-07-nghiệm-thu-ca-trực--giải-ngân-hoa-hồng)
   - [Phân hệ 3: Quản Lý Ca Trực (AssignmentsTab.tsx)](#phân-hệ-3-quản-lý-ca-trực-assignmentstabtsx)
   - [Phân hệ 4: Đăng Ký Lịch Rảnh (AvailabilityTab.tsx)](#phân-hệ-4-đăng-ký-lịch-rảnh-availabilitytabtsx)
   - [Phân hệ 5: Hồ Sơ & Uy Tín Trọng Tài (OperatorReputationTab.tsx)](#phân-hệ-5-hồ-sơ--uy-tín-trọng-tài-operatorreputationtabtsx)
3. [Các Endpoint Backend Thiếu & Đặc Tả Triển Khai Cho Backend Dev](#3-các-endpoint-backend-thiếu--đặc-tả-triển-khai-cho-backend-dev)
4. [Hướng dẫn Chuyển Đổi Frontend Từ Mock Data Sang Dữ Liệu Thật](#4-hướng-dẫn-chuyển-đổi-frontend-từ-mock-data-sang-dữ-liệu-thật)

---

## 1. TỔNG QUAN KIẾN TRÚC DỮ LIỆU OPERATOR WEB

Frontend `apps/operator_web` kết nối với Backend thông qua SDK `@tournament/api-contracts` được khởi tạo tại `apps/operator_web/src/lib/api-client.ts`:

```typescript
import { createTournamentClient } from '@tournament/api-contracts';

export const operatorApi = createTournamentClient({
  baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:3000/api/v1',
  getAccessToken: () => getOperatorToken(),
});
```

- **Authentication Header**: `Authorization: Bearer <operator_token>` (lưu trữ trong `localStorage.getItem('tournament_operator_token')`).
- **Idempotency**: Mọi thao tác ghi/đổi trạng thái (POST/PATCH) bắt buộc gửi header `Idempotency-Key: <uuidv4>`.
- **Realtime WebSocket**: Sử dụng kênh `ws://127.0.0.1:3001` qua hook `useRealtime` để nhận các sự kiện:
  - `MATCH_RESULT_PROVISIONAL`: Cập nhật tỉ số tạm tính.
  - `MATCH_STATE_CHANGED`: Cập nhật trạng thái trận đấu.
  - `CHECKIN_MEMBER_RECORDED`: Tuyển thủ check-in.
  - `DISPUTE_RAISED`: Khiếu nại kết quả mới.

---

## 2. ĐẶC TẢ DỮ LIỆU TỪNG PHÂN HỆ & MA TRẬN KẾT NỐI API

---

### Phân hệ 1: Tổng quan & Chú ý (OverviewTab.tsx)

#### A. Dữ liệu trên giao diện Frontend
1. **4 Thẻ Chỉ Số Hoạt Động (Metrics Row)**:
   - *Ca trực hôm nay*: Số lượng giải (Mock: `2 Giải đấu`), Số giải đang chạy (Mock: `1 ĐANG CHẠY`), Tên giải (`Liên Quân 5v5 19:00`, `Free Fire 21:00`).
   - *Hàng đợi cần xử lý (Attention Queue)*: Số mục chú ý khẩn cấp (Mock: `2 Mục chú ý`), Tóm tắt (`1 Tranh chấp kết quả QF-01`, `1 Cấp phòng SF-02`).
   - *Độ tin cậy (Reliability Rate)*: Xếp hạng Tier (Mock: `TIER S • XUẤT SẮC`), Tỷ lệ (Mock: `99.4%`), Lịch sử (`48 Giải hoàn tất`, `0 No-show`, `0 Late cancel`).
   - *Hoa hồng dự kiến*: Số dư đã hold tạm tính (Mock: `80 V`), Chi tiết (`40 V / Giải 16 đội`).
2. **3 Biểu Đồ Phân Tích Hiệu Suất**:
   - *SLA Đúng giờ & Sẵn sàng*: Donut Chart `99.4%`, Roster Lock T-3h: `100% (16/16)`, Điểm danh T-15m: `98.8%`, Xử lý &lt;5p: `97.2%`.
   - *Tốc độ xử lý tranh chấp*: Bar Chart phân nhóm thời gian (&lt;3p: 64%, 3-5p: 26%, 5-10p: 8%, &gt;10p: 2%).
   - *Xu hướng thù lao 7 ngày*: Spline Chart 7 ngày (T2: 15V, T3: 30V, T4: 20V, T5: 45V, T6: 60V, T7: 80V, CN: 95V).
3. **Danh Sách Hàng Đợi Chú Ý (Attention Queue)**:
   - Case 1: Tranh chấp tỉ số QF-01 (Critical • 5 phút trước).
   - Case 2: Cấp phòng thi đấu Bán kết 02 (Warning • 15 phút trước).
   - Mini Matrix Tracker: 4 trận mini QF (Disputed, Final, Playing, Ready).

#### B. API cần kết nối
| Nghiệp vụ | Method | Đường dẫn API | Tình trạng Backend |
| :--- | :--- | :--- | :--- |
| Thông tin Profile & Độ tin cậy | `GET` | `/operator/me/profile` | 🟢 **Đã có sẵn** trong `LocalOperatorController` |
| Báo cáo Trọng tài & Điểm đánh giá | `GET` | `/operators/:operatorId/reputation` | 🟢 **Đã có sẵn** trong `OperatorReviewController` |
| **KPIs Tổng quan & Biểu đồ 7 ngày** | `GET` | `/operator/me/overview-kpis` | 🟡 **Chưa có — Cần Backend bổ sung** |
| **Danh sách Attention Queue** | `GET` | `/operator/me/attention-queue` | 🟡 **Chưa có — Cần Backend bổ sung** |

---

### Phân hệ 2: Phòng Điều Hành Giải Đấu (OperationsConsole.tsx)

#### 2.1 Header/Masthead Giải đấu Trực tiếp
- **Dữ liệu giao diện**:
  - Tên giải: `LIÊN QUÂN CỘNG ĐỒNG — MÙA 1 (VÒNG TỨ KẾT ĐẾN CHUNG KẾT)`
  - Mã giải / Game: `LIÊN QUÂN MOBILE 5V5` • `#INST-LQ-101`
  - Quy mô: `16 ĐỘI (80 TUYỂN THỦ)`
  - Tổng quỹ thưởng: `800 V`
  - Hoa hồng Operator: `40 V (5%)`
  - Snapshot Roster: `#SNAP-90A7F2`
  - Trọng tài phụ trách: `Hoàng Nam (TIER 2)` • `Check-in 18:15 GMT+7` • `REALTIME`
- **API kết nối**:
  - `GET /tournaments/instances/:instanceId/settlement-summary` (Đã có trong `TournamentRegistrationController:L356`).
  - `GET /tournaments/instances/:instanceId` (Cần bổ sung endpoint đọc thông tin instance).

---

#### 2.2 Subtab 01: Ma Trận Trận Đấu (Live Match Matrix)
- **Cấu trúc dữ liệu `MatrixMatch`**:
```typescript
interface MatrixMatch {
  id: string; // "QF-01", "SF-01", "GF"...
  round: 'QF' | 'SF' | '3RD' | 'FINAL';
  matchName: string; // "TỨ KẾT 01 (BO3)"
  teamA: { name: string; tag: string; score: number | string };
  teamB: { name: string; tag: string; score: number | string };
  status: 'READY' | 'PLAYING' | 'PROVISIONAL' | 'DISPUTED' | 'FINAL';
  gameTime?: string;
  disputeTimeLeft?: string; // Đếm ngược "09:42"
  lobbyRoomId?: string;
  winner?: string;
}
```
- **API cần kết nối**:
  - `GET /tournaments/instances/:instanceId/bracket` (🟢 **Đã có sẵn** trong `TournamentRegistrationController:L187`).
  - `GET /tournaments/matches/:matchId` (🟢 **Đã có sẵn** trong `TournamentRegistrationController:L201`).
  - `POST /tournaments/matches/:matchId/ready` (🟢 **Đã có sẵn** trong `TournamentRegistrationController:L215`).

---

#### 2.3 Subtab 02: Bảng Xếp Hạng Battle Royale (BrPlacementEditor.tsx)
- **Cấu trúc dữ liệu `BrSquadPlacement`**:
```typescript
interface BrSquadPlacement {
  squadId: string;
  squadName: string;
  squadTag: string;
  rank: number; // 1 đến 16
  rankPoints: number; // Điểm hạng theo quy chuẩn Esports
  kills: number; // Số mạng hạ gục
  killPoints: number; // Điểm kill (kills * hệ số)
  penaltyPoints: number; // Điểm trừ do vi phạm/vắng người
  totalPoints: number; // rankPoints + killPoints - penaltyPoints
  status: 'CONFIRMED' | 'DRAFT' | 'DISPUTED';
}
```
- **API cần kết nối**:
  - `GET /tournaments/matches/:matchId/br-placements` (🔵 **Chưa có — Cần Backend bổ sung**).
  - `POST /tournaments/matches/:matchId/br-placements` (🔵 **Chưa có — Cần Backend bổ sung**).

---

#### 2.4 Subtab 03: Check-in & Xử Phạt No-Show (NoShowAdjudicationModal.tsx)
- **Cấu trúc dữ liệu `CheckinTeam` & `CheckinMember`**:
```typescript
interface CheckinMember {
  id: string;
  name: string;
  uid: string; // "LQ_8829103"
  isCaptain: boolean;
  isCheckedIn: boolean;
  checkinTime?: string;
}

interface CheckinTeam {
  id: string;
  name: string;
  tag: string;
  captain: string;
  captainUid: string;
  checkedInCount: number; // e.g. 5
  totalMembers: number; // e.g. 5
  contact1Time?: string; // Audit ghi nhận liên hệ lần 1
  contact2Time?: string; // Audit ghi nhận liên hệ lần 2
  contact3Time?: string; // Audit cảnh báo hủy slot lần 3
  isNoShowPenalized?: boolean;
  forfeitAudit?: {
    faultType: 'PLAYER_FAULT' | 'EXCUSED' | 'SYSTEM_FAULT' | 'GAME_PROVIDER_FAULT';
    totalLiabilityV: number; // Tổng tiền cọc bị trừ
    presentRefundsV: number; // Tiền hoàn trả cho thành viên có mặt
    penaltySurplusV: number; // Thặng dư phạt đưa vào Platform Profit
    auditNote: string;
    timestamp: string;
  };
  members: CheckinMember[];
  matchId?: string;
}
```
- **API cần kết nối**:
  - `POST /tournaments/entries/:entryId/check-in` (🟢 **Đã có sẵn** trong `TournamentRegistrationController:L159`).
  - `POST /admin/tournaments/instances/:instanceId/absence-reviews` (🟢 **Đã có sẵn** trong `AbsenceReviewController:L27`).
  - `POST /admin/tournaments/instances/:instanceId/no-show-outcome` (🟢 **Đã có sẵn** trong `NoShowOutcomeController:L22`).
  - `GET /tournaments/instances/:instanceId/checkin-status` (🟡 **Chưa có — Cần Backend bổ sung để trả về danh sách thành viên check-in của các đội**).

---

#### 2.5 Subtab 04: Cấp Phòng Lobby & Bảo Mật Credential
- **Dữ liệu giao diện**:
  - `matchId`: Trận bán kết `SF-02`.
  - `lobbyRoomId`: `LQ_SEMIS_88192`.
  - `lobbyPassword`: `PASS_CHAMP_2026` (hỗ trợ nút Re-roll ngẫu nhiên).
  - `lobbyPlayerAudits`: Danh sách 10 tuyển thủ kèm trạng thái mở credential (`REVEALED` / `PENDING_REVEAL`).
- **API cần kết nối**:
  - `GET /tournaments/matches/:matchId/room` (🟢 **Đã có sẵn** trong `TournamentRegistrationController:L229`).
  - `PATCH /tournaments/matches/:matchId/room` (🟢 **Đã có sẵn** trong `TournamentRegistrationController:L243`).
    - *Body*: `{ roomId: string, password: string, operatorHosted: boolean }`

---

#### 2.6 Subtab 05: Phân Xử Tranh Chấp L1 & Kháng Cáo
- **Dữ liệu giao diện**:
  - Trận tranh chấp: `QF-01` (SFA khai thắng 2-1 vs VGY khai thắng 1-2).
  - Zoom đối chiếu bằng chứng ảnh Game 3 (Image A vs Image B).
  - Lựa chọn phán quyết: `teamA` | `teamB` | `rematch`.
  - Mã lý do: `EVIDENCE_VERIFIED_CLEAR`, `SCREENSHOT_TIMESTAMP_INVALID`, `REPLAY_PROOF_ACCEPTED`.
  - Bắt buộc nhập `disputeNote` vào Sổ kiểm toán Audit Log.
  - Cửa sổ đếm ngược kháng cáo: 15 phút (900 giây) theo Invariant v2.2.
- **API cần kết nối**:
  - `POST /tournaments/matches/:matchId/dispute` (🟢 **Đã có sẵn** trong `TournamentRegistrationController:L273`).
  - `POST /admin/tournaments/matches/:matchId/resolve-dispute` (🟢 **Đã có sẵn** trong `TournamentRegistrationController:L288`).
    - *Body*: `{ winnerId: string, reasonCode: string, note: string, action: 'RESOLVE' | 'REMATCH' }`
  - `GET /tournaments/matches/:matchId/dispute-details` (🟡 **Chưa có — Cần Backend bổ sung để load link 2 ảnh bằng chứng và OCR result**).

---

#### 2.7 Subtab 06: Official Match Thread & Kháng Nghị
- **Dữ liệu giao diện**:
  - Dòng thời gian thông báo chính thức: Captain khai báo, Trọng tài phản hồi, Cảnh báo thời gian.
  - Danh sách tin nhắn trao đổi có chữ ký số hoặc định danh vai trò (Trọng tài vs Captain).
- **API cần kết nối**:
  - `GET /tournaments/matches/:matchId/thread` (🟡 **Chưa có — Cần Backend bổ sung**).
  - `POST /tournaments/matches/:matchId/thread/messages` (🟡 **Chưa có — Cần Backend bổ sung**).

---

#### 2.8 Subtab 07: Nghiệm Thu Ca Trực & Giải Ngân Hoa Hồng
- **Dữ liệu giao diện**:
  - Checklist hoàn tất: Đã chốt kết quả trận Chung kết, Đã gửi biên bản giải đấu, Không còn khiếu nại tồn đọng.
  - Hành động: Bấm "Nghiệm thu ca trực & Nhận 40V hoa hồng".
- **API cần kết nối**:
  - `POST /admin/operators/assignments/:assignmentId/complete` (🟢 **Đã có sẵn & Đang được gọi** trong `OperatorReviewController:L72`).

---

### Phân hệ 3: Quản Lý Ca Trực (AssignmentsTab.tsx)
- **Dữ liệu giao diện**:
  - Danh sách ca có sẵn để nhận (`opportunities`): Mã `#OPP-2026-105`, Tên giải, Khung giờ, Mức thù lao (35V, 40V), Chứng chỉ yêu cầu, Số slot còn lại.
  - Modal cam kết nhận ca kèm timer giữ slot 120s.
  - Danh sách ca đã nhận (`shifts`): Live, Confirmed, Completed, Swap_Requested; Thời hạn hủy ca an toàn (T-8h) và hạn chót (T-3h).
- **API cần kết nối**:
  - `GET /operator/me/assignments` (🟡 **Chưa có — Cần Backend bổ sung**).
  - `GET /operator/open-shifts` (🟡 **Chưa có — Cần Backend bổ sung**).
  - `POST /operator/shifts/:id/claim` (🟡 **Chưa có — Cần Backend bổ sung**).
  - `POST /operator/shifts/:id/cancel` (🟡 **Chưa có — Cần Backend bổ sung**).

---

### Phân hệ 4: Đăng Ký Lịch Rảnh (AvailabilityTab.tsx)
- **Dữ liệu giao diện**:
  - Ma trận 7 ngày x 3 khung giờ (`18:00 - 20:00`, `20:00 - 22:00`, `22:00 - 24:00`).
  - Nút bật/tắt cả ngày, nút "Khung giờ vàng (18:00 - 22:00)".
  - Toggle `autoAssign` (Tự động nhận ca trực phù hợp).
- **API cần kết nối**:
  - `GET /operator/me/availability` (🟡 **Chưa có — Cần Backend bổ sung**).
  - `PUT /operator/me/availability` (🟡 **Chưa có — Cần Backend bổ sung**).

---

### Phân hệ 5: Hồ Sơ & Uy Tín Trọng Tài (OperatorReputationTab.tsx)
- **Dữ liệu giao diện**:
  - Profile trọng tài: Tên, Cấp bậc Tier, Độ tin cậy (99.4%), Đánh giá TB (4.9⭐ / 48 reviews).
  - Danh sách chứng chỉ điều hành: Liên Quân 5v5, Tốc Chiến, Battle Royale Squad.
  - Danh sách đánh giá từ Captain các đội, nút "Báo cáo đánh giá trả đũa".
- **API cần kết nối**:
  - `GET /operator/me/profile` (🟢 **Đã có sẵn & Đang được gọi** trong `LocalOperatorController:L13`).
  - `GET /operator/me/qualifications` (🟢 **Đã có sẵn & Đang được gọi** trong `LocalQualificationController:L17`).
  - `GET /operators/:operatorId/reviews` (🟢 **Đã có sẵn** trong `OperatorReviewController:L50`).
  - `POST /tournaments/instances/:instanceId/operator-review` (🟢 **Đã có sẵn** trong `OperatorReviewController:L38`).

---

## 3. CÁC ENDPOINT BACKEND THIẾU & ĐẶC TẢ TRIỂN KHAI CHO BACKEND DEV

Dưới đây là các API **Backend Dev cần bổ sung** vào NestJS (`apps/api/src/modules/`):

### 1. `GET /api/v1/operator/me/overview-kpis`
- **Module**: `apps/api/src/modules/operation/presentation/local-operator.controller.ts`
- **Mục đích**: Cung cấp 4 thẻ chỉ số và dữ liệu biểu đồ cho `OverviewTab.tsx`.
- **Query Database**:
  ```sql
  -- Lấy ca trực hôm nay & độ tin cậy
  SELECT tier, reliability_rate, completed_tournaments, total_earned_v
  FROM operator_profiles WHERE user_id = $1;

  -- Lấy số trận DISPUTED và READY_FOR_LOBBY thuộc ca của operator
  SELECT 
    COUNT(CASE WHEN m.status = 'DISPUTED' THEN 1 END) as disputed_count,
    COUNT(CASE WHEN m.status = 'READY' AND m.lobby_room_id IS NULL THEN 1 END) as pending_lobby_count
  FROM tournament_matches m
  JOIN tournament_instances i ON m.instance_id = i.id
  JOIN operator_assignments a ON a.instance_id = i.id
  WHERE a.operator_user_id = $1 AND a.status = 'ACTIVE';

  -- Lấy doanh thu 7 ngày gần nhất từ sổ cái
  SELECT DATE(created_at) as day, SUM(amount) as total_v
  FROM tournament_ledger_entries
  WHERE target_account = 'OPERATOR_COMMISSION' AND recipient_user_id = $1
    AND created_at >= NOW() - INTERVAL '7 DAYS'
  GROUP BY DATE(created_at) ORDER BY day ASC;
  ```
- **Response Model (200 OK)**:
  ```json
  {
    "success": true,
    "data": {
      "todayShifts": { "total": 2, "active": 1, "description": "Liên Quân 5v5 (19:00) & Free Fire (21:00)" },
      "attentionQueue": { "total": 2, "criticalDisputes": 1, "pendingLobbies": 1 },
      "reliability": { "tier": "TIER_S", "rate": 99.4, "completedTournaments": 48, "noShowCount": 0 },
      "commission": { "heldV": 80, "description": "40 V / Giải 16 đội Liên Quân 5v5 (Đã hold)" },
      "slaPunctuality": { "overallPct": 99.4, "rosterLockPct": 100, "checkinPct": 98.8, "speedUnder5mPct": 97.2 },
      "disputeSpeed": { "avgMinutes": 2.8, "under3m": 64, "from3to5m": 26, "from5to10m": 8, "over10m": 2 },
      "weeklyEarnings": [
        { "day": "T2", "amount": 15, "matches": 3 },
        { "day": "T3", "amount": 30, "matches": 6 },
        { "day": "T4", "amount": 20, "matches": 4 },
        { "day": "T5", "amount": 45, "matches": 8 },
        { "day": "T6", "amount": 60, "matches": 11 },
        { "day": "T7", "amount": 80, "matches": 15 },
        { "day": "CN", "amount": 95, "matches": 18 }
      ]
    }
  }
  ```

---

### 2. `GET /api/v1/tournaments/instances/:instanceId/checkin-status`
- **Module**: `apps/api/src/modules/tournament/presentation/tournament-registration.controller.ts`
- **Mục đích**: Trả về toàn bộ danh sách đội, danh sách thành viên và trạng thái check-in cho Subtab 03.
- **Query Database**:
  ```sql
  SELECT 
    t.id as team_id, t.name as team_name, t.tag as team_tag,
    u.display_name as captain_name, u.game_uid as captain_uid,
    e.id as entry_id, e.checked_in_at, e.user_id,
    m.display_name as member_name, m.game_uid as member_uid,
    (e.user_id = t.captain_user_id) as is_captain
  FROM tournament_entries e
  JOIN teams t ON e.team_id = t.id
  JOIN users u ON t.captain_user_id = u.id
  JOIN users m ON e.user_id = m.id
  WHERE e.instance_id = $1
  ORDER BY t.name, is_captain DESC;
  ```
- **Response Model (200 OK)**: Danh sách mảng các đội với cấu trúc giống `CheckinTeam[]` ở mục 2.4.

---

### 3. `GET /api/v1/tournaments/matches/:matchId/dispute-details`
- **Module**: `apps/api/src/modules/tournament/presentation/tournament-registration.controller.ts`
- **Mục đích**: Cung cấp ảnh chụp màn hình bằng chứng, OCR parsed result và countdown kháng cáo cho Subtab 05.
- **Response Model (200 OK)**:
  ```json
  {
    "success": true,
    "data": {
      "matchId": "QF-01",
      "teamA": { "name": "Saigon Flash Academy", "claimedScore": 2, "evidenceUrl": "/evidence/qf01_teamA.jpg", "ocrScore": "VICTORY 2-1" },
      "teamB": { "name": "V Gaming Youth", "claimedScore": 2, "evidenceUrl": "/evidence/qf01_teamB.jpg", "ocrScore": "VICTORY 2-1" },
      "appealWindowSecondsLeft": 582,
      "disputeStatus": "PENDING_OPERATOR_REVIEW"
    }
  }
  ```

---

### 4. `GET /api/v1/operator/me/assignments` & `GET /api/v1/operator/open-shifts`
- **Module**: `apps/api/src/modules/operation/presentation/local-operator.controller.ts`
- **Mục đích**: Quản lý ca trực đã phân công và ca trực còn trống trên thị trường (Marketplace).
- **Database Table**: `operator_assignments`, `tournament_instances`, `tournament_templates`.

---

## 4. HƯỚNG DẪN CHUYỂN ĐỔI FRONTEND TỪ MOCK DATA SANG DỮ LIỆU THẬT

Khi Backend hoàn tất các endpoints trên, Frontend Developer tiến hành refactor theo các bước chuẩn sau:

### Bước 1: Khai báo Types vào Contract Local
Kiểm tra `packages/api-contracts/src/generated/local.ts` để chắc chắn endpoint mới đã được sinh type tự động.

### Bước 2: Thay thế Mock State bằng React Hook có Loading & Error Fallback
Ví dụ cập nhật trong [OperationsConsole.tsx](file:///e:/tournament/TournamentPlatform/apps/operator_web/src/components/operations/OperationsConsole.tsx):

```typescript
// THAY VÌ: const [matches, setMatches] = useState<MatrixMatch[]>(INITIAL_MOCK_MATCHES);
// THỰC HIỆN:
const [matches, setMatches] = useState<MatrixMatch[]>([]);
const [isLoadingMatches, setIsLoadingMatches] = useState<boolean>(true);

useEffect(() => {
  async function fetchLiveBracket() {
    try {
      setIsLoadingMatches(true);
      const res = await operatorApi.GET('/tournaments/instances/{instanceId}/bracket', {
        params: { path: { instanceId: currentInstanceId } }
      });
      if (res.data?.success && res.data.data) {
        setMatches(mapBackendBracketToMatrix(res.data.data));
      }
    } catch (err) {
      console.warn('[Operator] Không thể nạp bracket từ máy chủ, kích hoạt mock fallback:', err);
      setMatches(FALLBACK_MOCK_MATCHES); // Duy trì demo offline an toàn
    } finally {
      setIsLoadingMatches(false);
    }
  }

  fetchLiveBracket();
}, [currentInstanceId]);
```

### Bước 3: Đấu nối Realtime Socket đồng bộ State
Khi nhận event từ socket `onEvent('MATCH_STATE_CHANGED')`, tiến hành update cục bộ phần tử `matches.map(...)` để giao diện phản hồi tức thì dưới 16ms mà không cần reload lại toàn trang.
