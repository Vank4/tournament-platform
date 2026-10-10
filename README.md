<div align="center">

# 🏆 Tournament Platform
### *The Community Tournament Operating System*

[![System Spec](https://img.shields.io/badge/System%20Spec-v1.4-00F2FE?style=for-the-badge&logo=googledocs&logoColor=black)](docs/Tournament_Platform_System_Specification_v1.4.md)
[![Contract](https://img.shields.io/badge/Team%20Formation-v1.2%20Frozen-8B5CF6?style=for-the-badge&logo=buffer&logoColor=white)](docs/Tournament_Platform_System_Specification_v1.4.md#27-architecture-freeze---system-resolution-v12)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-10B981?style=for-the-badge&logo=node.js&logoColor=white)](package.json)
[![Flutter](https://img.shields.io/badge/Flutter-3.x-02569B?style=for-the-badge&logo=flutter&logoColor=white)](apps/player_mobile/)
[![NestJS](https://img.shields.io/badge/NestJS-Core%20API-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)](apps/api/)
[![Next.js](https://img.shields.io/badge/Next.js-Web%20Apps-000000?style=for-the-badge&logo=next.js&logoColor=white)](apps/operator_web/)

<p align="center">
  Nền tảng vận hành giải đấu thể thao điện tử cộng đồng ("Ao làng") toàn diện từ định danh tuyển thủ, gom đội, giữ phí tham dự (V), check-in, cấp phòng lobby, xác thực kết quả hai chiều, xử lý tranh chấp đến giải ngân tiền thưởng và lưu trữ lịch sử sổ cái bất biến.
</p>

[Tài liệu v1.4](docs/Tournament_Platform_System_Specification_v1.4.md) • [Backend Package](docs/Dev_Backend_Work_Package_v1.4.md) • [Frontend Package](docs/Dev_Frontend_Work_Package_v1.4.md) • [OpenAPI Spec](docs/api/openapi.yaml) • [Event Registry](docs/events/event-registry.yaml)

---

</div>

## 📌 Mục lục

- [1. Tầm nhìn & Mục tiêu MVP](#1-tầm-nhìn--mục-tiêu-mvp)
- [2. Kiến trúc hệ thống](#2-kiến-trúc-hệ-thống)
- [3. Hợp đồng & Ranh giới nghiệp vụ cốt lõi](#3-hợp-đồng--ranh-giới-nghiệp-vụ-cốt-lõi)
- [4. Cấu trúc Monorepo](#4-cấu-trúc-monorepo)
- [5. Cài đặt & Khởi chạy cục bộ](#5-cài-đặt--khởi-chạy-cục-bộ)
- [6. Lộ trình phát triển (Vertical Slices)](#6-lộ-trình-phát-triển-vertical-slices)
- [7. Quy chuẩn đóng góp & Contract Change Request](#7-quy-chuẩn-đóng-góp--contract-change-request)

---

## 1. Tầm nhìn & Mục tiêu MVP

Tournament Platform không đơn thuần là một website vẽ nhánh đấu tĩnh (bracket generator), mà là một **Hệ điều hành giải đấu Esports thời gian thực**.

```text
USER → GAME ACCOUNT/UID → TOURNAMENT QUEUE
  → CHỌN ĐỘI (TẠO ĐỘI hoặc THAM GIA ĐỘI)
  → XÁC NHẬN + QUEUE PARTICIPATION HOLD (V)
  → TOURNAMENT TEAM ACTIVE → TEAM FORMING/READY
  → HARD CLOSE (LOCKING) → SNAPSHOT COMPETITION ENTRY & ROSTER
  → TOURNAMENT ACTIVE → CHECK-IN → MATCH LOBBY
  → RESULT PROVISIONAL → DISPUTE WINDOW → RESULT FINAL
  → PRIZE SPLIT / COMMISSION → DOUBLE-ENTRY LEDGER SETTLED
```

### Phạm vi MVP (Alpha Release)
- **Liên Quân Mobile 5v5 (16 đội, Single Elimination)**: Vận hành trọn vẹn từ đăng ký đến chia thưởng, với Tournament Operator giám sát và cơ chế Captain tự host ở các vòng sớm.
- **Free Fire Battle Royale (1 lobby)**: Chứng minh Tournament Engine có khả năng mở rộng đa thể thức, không bị bó cứng vào bracket loại trực tiếp.
- **Tự động hóa luồng chuẩn**: Hệ thống tự động ghép trận, chuyển nhánh và tính thưởng. Tournament Operator chỉ tập trung xử lý ngoại lệ: No-show, host timeout, lỗi phòng game, xung đột kết quả và tranh chấp.
- **Mô hình tài chính an toàn**: Giai đoạn Alpha sử dụng **Sandbox / Fake V** (1 V = 1.000 VNĐ theo cấu hình); toàn bộ giao dịch đi qua **Double-entry Ledger (Sổ cái kép)** có tính toàn vẹn cao, idempotent và audit log đầy đủ.

---

## 2. Kiến trúc hệ thống

Hệ thống được thiết kế theo mô hình **Modular Monolith + Domain Events + Transactional Outbox** nhằm tối ưu hóa tính toàn vẹn dữ liệu, kiểm thử cục bộ và vận hành DevOps.

```mermaid
flowchart TB
    subgraph Clients["Frontend Clients"]
        PM["Player Mobile (Flutter)"]
        OW["Operator Web (Next.js)"]
        AW["Admin Web (Next.js)"]
    end

    subgraph Deployables["Backend Deployables"]
        API["apps/api (NestJS HTTP API)"]
        WORKER["apps/worker (Outbox & Schedulers)"]
        RT["apps/realtime (WebSocket Gateway)"]
    end

    subgraph Storage["Storage & Infra"]
        PG[("PostgreSQL\n(Source of Truth & Ledger)")]
        REDIS[("Redis\n(Cache, Locks, Presence)")]
        S3["Object Storage\n(Media & Match Evidence)"]
    end

    PM -->|REST / HTTPS| API
    OW -->|REST / HTTPS| API
    AW -->|REST / HTTPS| API
    PM <-->|WebSocket| RT
    OW <-->|WebSocket| RT

    API --> PG
    WORKER --> PG
    WORKER --> REDIS
    API --> REDIS
    RT --> REDIS
    API --> S3
```

### Ngăn xếp công nghệ (Technology Stack)

| Phân hệ / Deployable | Công nghệ cốt lõi | Vai trò chính |
| :--- | :--- | :--- |
| **`apps/api`** | NestJS, TypeScript, Node.js $\ge 22$ | Cung cấp REST API theo chuẩn OpenAPI 3.1, thực thi phân quyền (RBAC + Resource Authorization), quản lý transaction boundaries. |
| **`apps/worker`** | Node.js, TypeScript | Tiêu thụ Transactional Outbox, quản lý deadline cảnh báo gom đội, tự động chốt kết quả sau dispute window, quyết toán giải thưởng và đối soát tài chính (reconciliation). |
| **`apps/realtime`** | WebSocket, Redis Pub/Sub | Xác thực kết nối, quản lý subscription theo channel (`user:{id}`, `tournament:{id}`, `match:{id}`), fan-out domain event tức thời. |
| **`apps/player_mobile`** | Flutter, Dart, Riverpod, Dio, `go_router` | Ứng dụng di động cho Player và Captain (Android & iOS). Phong cách Futuristic Esports UI, chuyển động Rive/Lottie, tối ưu vùng thao tác ngón tay cái. |
| **`apps/operator_web`** | Next.js 15, React 19, TypeScript, TailwindCSS | Dashboard trung tâm chỉ huy (Mission Control) cho Operator: giám sát ma trận trận đấu, theo dõi No-show (3-attempt tracker), đối chiếu bằng chứng tranh chấp Side-by-Side. |
| **`apps/admin_web`** | Next.js 15, React 19, TypeScript, TailwindCSS | Bảng quản trị hệ thống: cấu hình mẫu giải đấu (Templates), quản lý trò chơi & luật, quản trị viên, kiểm toán ledger và moderation. |
| **Hạ tầng lưu trữ** | PostgreSQL 16, Redis 7, MinIO / S3 | PostgreSQL là chân lý nghiệp vụ & sổ cái kép; Redis phục vụ cache/lock/presence; S3 lưu trữ bằng chứng trận đấu qua presigned URLs ngắn hạn. |

---

## 3. Hợp đồng & Ranh giới nghiệp vụ cốt lõi

Dự án vận hành dưới 4 hợp đồng kỹ thuật bắt buộc đã được đóng băng:

### 1. Hợp đồng gom đội: `TEAM-FORMATION-CONTRACT-1.2`
- **Tách biệt rõ ràng**: Community Team $\neq$ `TournamentTeam` (đội gom quân tạm thời thuộc 1 Queue).
- **Phí tham gia (`QueueParticipationHold`)**: Gắn với cặp `(User, Queue)`, không gắn chết vào đội.
- **Chuyển đội nguyên tử (Atomic Transfer)**: Khi người chơi chuyển đội, Hold V được tái sử dụng nguyên vẹn; nếu thao tác thất bại (đội đích vừa đầy), thành viên vẫn ở đội cũ, số dư ví không thay đổi.
- **Vòng đời đăng ký & Deadline**:
  - `FORMATION_OPEN`: Tạo/vào/chuyển đội tự do (`OPEN` hoặc `PASSWORD_PROTECTED`).
  - `CONSOLIDATION` (Soft Deadline): Khóa tạo đội mới; chỉ cho phép gom/chuyển người vào các đội đang thiếu để cứu đội.
  - `LOCKING` (Hard Deadline): Chốt đăng ký. Đội thiếu người sẽ `EXPIRED` và tự động hoàn trả Hold về ví; chỉ đội `READY` mới được snapshot thành `CompetitionEntry` + `TournamentRoster`.
  - `CLOSED`: Chuyển sang vận hành thi đấu.

### 2. Hợp đồng kết quả & Tranh chấp (Result Finality)
- Luồng trạng thái: `PLAYING` $\to$ `RESULT_PENDING` $\to$ `PROVISIONAL` (hai bên khai báo khớp) $\to$ Hết thời hạn tranh chấp (Dispute Window) $\to$ `FINAL`.
- **Chỉ khi trận đấu đạt trạng thái `FINAL`**, hệ thống mới cập nhật bracket để đẩy đội thắng vào vòng tiếp theo.

### 3. Hợp đồng sổ cái & Ví V (Financial Invariants)
- **Double-entry Ledger**: Mọi biến động đều có ghi nợ (Debit) và ghi có (Credit) cân bằng, bất biến (append-only).
- **Materialized Projection**: Bảng `WalletBalance` chỉ là bộ nhớ đệm (cache projection); tuyệt đối không có API chỉnh sửa số dư trực tiếp.

### 4. Hợp đồng giao diện: `FRONTEND-VISUAL-CONTRACT-1.0`
- Phong cách **Dark-First Futuristic Esports**: Bề mặt phân tầng độ sâu (`Z0: #0B0E14`, `Z1: #121721`, `Z2: #1C2333`), điểm nhấn Cyan (`#00F2FE`) và Violet (`#8B5CF6`).
- **Monospace bắt buộc**: Số liệu ví V, đồng hồ đếm ngược và mã phòng Lobby bắt buộc dùng phông Monospace (`JetBrains Mono`) để chống giật rung khung hình (layout shift).
- Phân cấp chuyển động (Motion Hierarchy L1 Micro $\to$ L2 Screen $\to$ L3 Game Event) kèm chế độ giảm chuyển động (`reduced-motion`) cho thiết bị yếu.

---

## 4. Cấu trúc Monorepo

Dự án tuân thủ nghiêm ngặt chuẩn **`REPOSITORY-ARCHITECTURE-CONTRACT-1.0`**:

```text
TournamentPlatform/
├── apps/
│   ├── api/                 # NestJS HTTP API & Transaction boundaries
│   ├── worker/              # Background outbox publisher, schedulers & jobs
│   ├── realtime/            # WebSocket Gateway & fan-out engine
│   ├── player_mobile/       # Flutter application (Android/iOS)
│   ├── operator_web/        # Next.js Dashboard vận hành giải cho Operator
│   └── admin_web/           # Next.js Dashboard quản trị & kiểm toán cho Admin
├── packages/
│   ├── api-contracts/       # Generated TypeScript client & models từ OpenAPI
│   ├── event-contracts/     # Schema và TypeScript types của Domain Events
│   ├── design_system/       # Bộ Tokens & Themes dùng chung (Flutter & Web CSS/Tailwind)
│   ├── ts-config/           # Cấu hình TypeScript chia sẻ
│   └── eslint-config/       # Cấu hình ESLint chia sẻ
├── database/
│   ├── migrations/          # SQL migrations chính thức cho PostgreSQL
│   ├── seeds/               # Dữ liệu mẫu khởi tạo cục bộ
│   └── fixtures/            # Dữ liệu chuẩn cho Integration & Failure tests
├── docs/
│   ├── Tournament_Platform_System_Specification_v1.4.md  # Nguồn sự thật toàn hệ thống
│   ├── Dev_Backend_Work_Package_v1.4.md                 # Hướng dẫn & checklist Backend
│   ├── Dev_Frontend_Work_Package_v1.4.md                # Hướng dẫn & checklist Frontend
│   ├── api/openapi.yaml                                 # OpenAPI 3.1.0 Contract
│   └── events/event-registry.yaml                       # Domain Event Registry
├── infra/
│   └── docker/compose.yaml  # Docker Compose (PostgreSQL, Redis, MinIO)
├── tests/
│   ├── contract/            # Contract tests giữa FE và BE
│   ├── integration/         # Integration tests đa module
│   └── failure/             # Kiểm thử tương tranh (race conditions, deadlocks)
└── .agents/
    └── skills/              # Quy chuẩn thiết kế & AI pair programming skills
```

---

## 5. Cài đặt & Khởi chạy cục bộ

### Yêu cầu hệ thống
- **Node.js**: Phiên bản $\ge 22.0.0$
- **npm**: Phiên bản $\ge 10.0.0$
- **Docker & Docker Compose**: Dành cho cơ sở dữ liệu và hạ tầng
- **Flutter SDK**: Phiên bản $\ge 3.10.0$ (dành cho `apps/player_mobile`)

### Các bước cài đặt nhanh

1. **Clone repository và cài đặt dependencies:**
   ```bash
   git clone https://github.com/Vank4/tournament-platform.git
   cd tournament-platform
   npm install
   ```

2. **Khởi chạy hạ tầng dịch vụ (PostgreSQL, Redis, MinIO):**
   ```bash
   docker compose -f infra/docker/compose.yaml up -d
   ```

3. **Kiểm tra kiểu dữ liệu và hợp đồng:**
   ```bash
   npm run typecheck
   npm run contracts:test
   ```

4. **Khởi chạy các ứng dụng phát triển (Development Mode):**
   ```bash
   # Chạy HTTP API Server
   npm run dev:api

   # Chạy Background Worker
   npm run dev:worker

   # Chạy Realtime WebSocket Gateway
   npm run dev:realtime

   # Chạy Operator Web Dashboard
   npm run dev:operator

   # Chạy Admin Web Dashboard
   npm run dev:admin
   ```

5. **Khởi chạy Player Mobile App (Flutter):**
   ```bash
   cd apps/player_mobile
   flutter pub get
   flutter run -d chrome    # hoặc chọn Android Emulator (API 35/36)
   ```

---

## 6. Lộ trình phát triển (Vertical Slices)

Dự án được triển khai song song giữa Frontend và Backend thông qua 13 lát cắt dọc (Vertical Slices):

| Slice | Tên lát cắt | Trọng tâm bàn giao Backend | Trọng tâm bàn giao Frontend | Trạng thái |
| :---: | :--- | :--- | :--- | :---: |
| **VSL-00** | **Foundation & Bootstrap** | Monorepo, DB/Redis, Auth skeleton, OpenAPI & Event lint | Flutter shell, Web shells, Design System Tokens | 🟡 In Progress |
| **VSL-01** | **Identity & Discovery** | GameAccount link, Sandbox V wallet, Queue discovery API | Login, Liên kết UID, Xem ví V, Lướt giải đấu | ⚪ Pending |
| **VSL-02** | **Team Selection & Hold V** | Create/Join OPEN/PASSWORD, Slot locking, V Hold | Card chọn đội, Nhập mật khẩu, Modal giữ phí V | ⚪ Pending |
| **VSL-03** | **Team Transfer & Consolidation**| Chuyển đội nguyên tử, Xử lý Soft/Hard deadline, Expiry | UI Đổi đội an toàn, Banner cảnh báo gom đội | ⚪ Pending |
| **VSL-04** | **Registration Lock & Tourney** | Snapshot Roster/Entries, Tạo giải, Gán Operator | Màn hình giải đấu đã chốt, Bảng phân công Operator | ⚪ Pending |
| **VSL-05** | **Check-in & No-show Protocol** | Đếm ngược check-in, Tracker liên hệ 3 lần, Xử thua DQ | Check-in tuyển thủ, Bảng theo dõi No-show của Operator| ⚪ Pending |
| **VSL-06** | **Start & Bracket Generation** | Thu phí vào quỹ giải (Captured), Tạo Match slots | Cây nhánh đấu trực quan, Thẻ trận đấu realtime | ⚪ Pending |
| **VSL-07** | **Captain-hosted Match** | Cấp quyền phòng đấu, Mã phòng Lobby, Ready check | Phòng đấu Captain, Nút copy mã phòng 1 chạm | ⚪ Pending |
| **VSL-08** | **Result & Auto Verification** | Tiếp nhận kết quả, Đối soát tự động, Trạng thái Provisional| Form nộp tỉ số/bằng chứng, Đếm ngược chốt kết quả | ⚪ Pending |
| **VSL-09** | **Conflict & Dispute Resolution**| Quản lý tranh chấp, Phán quyết L1 của Operator, Audit | Giao diện Side-by-Side đối chiếu ảnh bằng chứng | ⚪ Pending |
| **VSL-10** | **Operator-hosted Final** | Trận Chung kết do Operator host, Khóa kết quả toàn giải | Trải nghiệm trận Chung kết, Lễ vinh danh vô địch | ⚪ Pending |
| **VSL-11** | **Prize Split & Settlement** | Chia thưởng theo thành viên, Hoa hồng Operator, Sổ cái | Màn hình nhận thưởng, Lịch sử biến động ví V | ⚪ Pending |
| **VSL-12** | **Free Fire Battle Royale** | Bảng điểm sinh tồn (Placement + Kills), 1-Lobby engine | Bảng xếp hạng Battle Royale, Nhập điểm sinh tồn | ⚪ Pending |

---

## 7. Quy chuẩn đóng góp & Contract Change Request

- **Contract-First**: OpenAPI ([docs/api/openapi.yaml](docs/api/openapi.yaml)) và Event Registry ([docs/events/event-registry.yaml](docs/events/event-registry.yaml)) là hợp đồng bất biến. Tuyệt đối không sửa đổi code generated thủ công.
- **Contract Change Request (CCR)**: Bất kỳ thay đổi nào liên quan đến endpoint, field, enum hoặc event schema bắt buộc phải mở một CCR trong Pull Request và được cả Frontend Lead và Backend Lead phê duyệt trước khi merge.
- **Ràng buộc AI Agent**: Mọi AI Assistant (Codex / Antigravity / Cursor) khi tham gia lập trình phải tuân thủ nghiêm ngặt các quy định tại file [CODEX.md](CODEX.md) và tài liệu đặc tả [System Specification v1.4](docs/Tournament_Platform_System_Specification_v1.4.md). Không được tự ý thêm bớt trạng thái nghiệp vụ hoặc di chuyển thẩm quyền tính toán tài chính sang phía Client.

---

<div align="center">
  <sub>Tournament Platform © 2026. Phát triển phục vụ cộng đồng Esports Việt Nam.</sub>
</div>
