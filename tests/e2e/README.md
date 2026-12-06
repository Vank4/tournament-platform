# E2E Testing & Integration Scenarios (v2.5)

Kịch bản kiểm thử tích hợp đầu-cuối (End-to-End) xác thực toàn diện các luồng nghiệp vụ và bất biến cốt lõi của Tournament Platform.

## Danh Mục Kịch Bản E2E

### 1. `tournament_golden_path.e2e.test.ts`
- **Mục tiêu**: Xác thực toàn bộ vòng đời giải đấu 16 đội Liên Quân Mobile từ khởi tạo đến nghiệm thu chi trả.
- **Các bước xác thực**:
  1. Hàng đợi giải đấu & Khám phá Slot (TournamentWindowService).
  2. 16 Đội đăng ký tham gia kèm ký quỹ an toàn (50 V/đội = 800 V Escrow Hold).
  3. Phê duyệt giải đấu (`APPROVE`) & Khóa đội hình (`ROSTER_LOCKED`) tại mốc T-3h.
  4. Đủ 16/16 đội check-in thành công.
  5. Thi đấu Tứ kết: Gửi kết quả kép trùng khớp (`PROVISIONAL` -> Tự động thăng hạng).
  6. Thi đấu Bán kết: Bất đồng tỉ số (`MISMATCH` -> `DISPUTED`) -> Trọng tài phân xử qua video log -> Chốt kết quả (`COMPLETED`).
  7. Trận Chung kết & Xác định Top 1, Top 2, Top 3.
  8. Nghiệm thu giải đấu (`Settlement`): Chi trả giải thưởng Top 1/2/3 và kiểm toán Sổ cái kép (Double-entry Ledger):
     - **Bất biến $\Delta = 0.00$ V**: Tổng Nợ (Debit) $\equiv$ Tổng Có (Credit).
     - **Ví ký quỹ (Escrow Vault) hoàn trả về đúng 0 V**.

### 2. `operator_admin_moderation.e2e.test.ts`
- **Mục tiêu**: Kiểm thử luồng tích hợp Cross-App giữa Operator Web và Admin Web trong kiểm duyệt đánh giá và bảo vệ uy tín Trọng tài.
- **Các bước xác thực**:
  1. Operator kết thúc điều hành giải đấu (`OP-014`).
  2. Tuyển thủ gửi đánh giá 1 sao mang tính bôi nhọ sai sự thật.
  3. Operator sử dụng tính năng *Báo Cáo Đánh Giá Lạm Dụng* (`OP-014` Report Review Abuse).
  4. **Bất biến Non-Automated Erasure**: Đánh giá không bị xóa tự động mà chuyển sang trạng thái `PENDING_MODERATION`.
  5. Hàng đợi `ADM-022` trên Admin Web tiếp nhận vụ việc.
  6. **Maker (Moderator)**: Thẩm định log phòng đấu và đề xuất phương án `HIDE_REVIEW` kèm lý giải chi tiết (*Rationale*).
  7. **Checker (Super Admin)**: Thẩm định chéo và ký duyệt thực thi cuối cùng.
  8. Ghi nhận Audit Log vĩnh viễn không thể đảo ngược.
  9. Đồng bộ lại sang `ADM-021` (Operator Trust Console): Ẩn đánh giá vu khống khỏi hồ sơ công khai, tính toán lại Rating phục hồi về 5.0★ và xét thăng hạng Tier Vàng (`GOLD`).

### 3. `concurrency_stress_peak.e2e.test.ts`
- **Mục tiêu**: Mô phỏng tải cao điểm (Peak Concurrency & Stress Testing) với 32 đội nộp kết quả và mở tranh chấp đồng thời trong cùng một giây ở phút 89 của giải đấu.
- **Các bước xác thực**:
  1. 32 Đội trưởng (16 trận đấu đồng thời) đồng loạt gửi `submitMatchResult` song song qua `Promise.all`:
     - 12 trận gửi kết quả khớp (Matching Scores) -> Tự động kích hoạt `PROVISIONAL` và khởi động cửa sổ tranh chấp 15 phút.
     - 4 trận gửi kết quả đối kháng/bất đồng (Conflict Scores) -> Tự động chuyển thẳng `DISPUTED`, khóa phòng đấu để chờ can thiệp trọng tài.
  2. Database Row Lock Ordering (`FOR UPDATE OF mr, m`):
     - Operator xử lý và finalize song song toàn bộ 16 trận mà không xuất hiện deadlock, race condition hay ghost write.
  3. Kiểm toán Sổ cái kép (Double-entry Ledger):
     - Nghiệm thu giải đấu 1.600 V Gross (16 x 100 V).
     - Phân bổ Prize Pool 1.280 V, Platform Commission 200 V, Operator Fee 120 V.
     - Xác minh đẳng thức toán học: Tổng Debit $4.800\text{ V} \equiv$ Tổng Credit $4.800\text{ V}$, Bất biến $\Delta = 0.00\text{ V}$ tuyệt đối.

### 4. Mobile Player Golden Journey (`apps/player_mobile/test/player_golden_journey_e2e_test.dart`)
- **Mục tiêu**: Xác thực trọn vẹn hành trình người dùng trên ứng dụng di động:
  - Phase 1: Khám phá giải đấu (Discovery) & Xem chi tiết giải ([TournamentDetailScreen](file:///e:/tournament/TournamentPlatform/apps/player_mobile/lib/features/tournament/presentation/tournament_detail_screen.dart)).
  - Phase 2: Chọn đội & Xác thực cọc ký quỹ 10 V/người trong phòng đội ([TournamentTeamRoomScreen](file:///e:/tournament/TournamentPlatform/apps/player_mobile/lib/features/team/presentation/tournament_team_room_screen.dart)).
  - Phase 3: Phòng đấu trực tiếp ([MatchRoomScreen](file:///e:/tournament/TournamentPlatform/apps/player_mobile/lib/features/match_room/presentation/match_room_screen.dart)) & Gửi kết quả tạm thời ([ResultSubmissionCard](file:///e:/tournament/TournamentPlatform/apps/player_mobile/lib/shared/widgets/result_submission_card.dart)).
  - Phase 4: Đánh giá Trọng tài sau trận đấu ([RateOperatorScreen](file:///e:/tournament/TournamentPlatform/apps/player_mobile/lib/features/operator/presentation/rate_operator_screen.dart) - `OPR-002`).
  - Phase 5: Thiết lập bảo mật dữ liệu nhạy cảm ([ProfilePrivacyScreen](file:///e:/tournament/TournamentPlatform/apps/player_mobile/lib/features/profile/presentation/profile_privacy_screen.dart) - `PROFILE-005` & [SensitiveDataFormatter](file:///e:/tournament/TournamentPlatform/apps/player_mobile/lib/shared/widgets/sensitive_data_masker.dart)).

## Lệnh Chạy Kiểm Thử

```bash
# Chạy toàn bộ E2E Test Suite (Node/TypeScript)
npm run test:e2e

# Chạy Mobile E2E Test Suite (Flutter)
cd apps/player_mobile && flutter test test/player_golden_journey_e2e_test.dart
```
