import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';
import '../domain/leaderboard_model.dart';
import '../../../shared/widgets/avatar_with_prestige_frame.dart';

/// Danh Sảnh Vinh Danh Nhà Vô Địch (Hall of Fame - LB-003).
/// Ánh xạ Section 18.2 trong Dev_Frontend_Work_Package_v2.5.
class HallOfFameScreen extends StatelessWidget {
  const HallOfFameScreen({super.key});

  final List<HallOfFameSeason> _hallOfFameSeasons = const [
    HallOfFameSeason(
      seasonId: 'SEASON-PRE-00',
      seasonName: 'TIỀN MÙA GIẢI: KHAI MỞ CHIẾN TRƯỜNG',
      timeline: 'Tháng 08/2026 - Tháng 09/2026 (Hoàn Tất)',
      championTeamName: 'VGM GAMING (V Gaming)',
      mvpPlayerName: 'QuangHai VGM',
      mvpRole: 'Tuyển Thủ Đi Rừng Xuất Sắc Nhất',
      totalPoolV: 85000,
      trophyName: 'Cúp Hoàng Kim Khởi Nguyên 2026',
      highlightText: 'Vô địch toàn bộ 14 trận chung kết tuần mà không để thua bất kỳ ván đấu nào.',
    ),
    HallOfFameSeason(
      seasonId: 'SEASON-BETA-01',
      seasonName: 'THỬ NGHIỆM ĐẤU TRƯỜNG TỐC CHIẾN',
      timeline: 'Tháng 07/2026 (Hoàn Tất)',
      championTeamName: 'TEAM FLASH (FL)',
      mvpPlayerName: 'Elly Flash',
      mvpRole: 'Xạ Thủ Toàn Năng',
      totalPoolV: 42000,
      trophyName: 'Kỷ Niệm Chương Chiến Binh Alpha',
      highlightText: 'Chiến thắng thuyết phục loạt trận BO5 nghẹt thở tại Chung kết Alpha.',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.bgCanvas,
      appBar: AppBar(
        title: Text('DANH SẢNH VINH DANH (HALL OF FAME)', style: EsportsTypography.titleMedium),
      ),
      body: ListView.builder(
        padding: EsportsSpacing.screenPadding,
        itemCount: _hallOfFameSeasons.length,
        itemBuilder: (context, index) {
          final item = _hallOfFameSeasons[index];

          return Container(
            margin: const EdgeInsets.only(bottom: 20),
            decoration: BoxDecoration(
              gradient: EsportsColors.rank1GoldGradient,
              borderRadius: BorderRadius.circular(16),
              boxShadow: [
                BoxShadow(
                  color: EsportsColors.rank1Gold.withValues(alpha: 0.25),
                  blurRadius: 14,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            padding: const EdgeInsets.all(1.5),
            child: Container(
              decoration: BoxDecoration(
                color: EsportsColors.bgSurface,
                borderRadius: BorderRadius.circular(15),
              ),
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Season Badge & Year
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: EsportsColors.rank1Gold.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(color: EsportsColors.rank1Gold),
                        ),
                        child: Row(
                          children: [
                            const Icon(Icons.emoji_events, size: 14, color: EsportsColors.rank1Gold),
                            const SizedBox(width: 4),
                            Text(
                              'QUÁN QUÂN LỊCH SỬ',
                              style: EsportsTypography.labelSmall.copyWith(
                                color: EsportsColors.rank1Gold,
                                fontWeight: FontWeight.bold,
                                fontSize: 10,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Text(
                        item.seasonId,
                        style: EsportsTypography.labelSmall.copyWith(
                          color: EsportsColors.textMuted,
                          fontSize: 10,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),

                  // Season Title
                  Text(
                    item.seasonName,
                    style: EsportsTypography.titleMedium.copyWith(
                      color: Colors.white,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    item.timeline,
                    style: EsportsTypography.bodySmall.copyWith(
                      color: EsportsColors.textMuted,
                    ),
                  ),
                  const SizedBox(height: 16),

                  // Champion Team & Trophy
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: EsportsColors.bgElevated,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: EsportsColors.strokeSubtle),
                    ),
                    child: Row(
                      children: [
                        const AvatarWithPrestigeFrame(
                          size: 44,
                          initials: 'VGM',
                          borderGradient: EsportsColors.rank1GoldGradient,
                          glowColor: EsportsColors.rank1Gold,
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'ĐỘI TUYỂN VÔ ĐỊCH MÙA',
                                style: EsportsTypography.labelSmall.copyWith(
                                  color: EsportsColors.rank1Gold,
                                  fontWeight: FontWeight.bold,
                                  fontSize: 10,
                                ),
                              ),
                              Text(
                                item.championTeamName,
                                style: EsportsTypography.titleSmall.copyWith(
                                  color: Colors.white,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                              Text(
                                'Chiến tích: ${item.highlightText}',
                                style: EsportsTypography.labelSmall.copyWith(
                                  color: EsportsColors.textSecondary,
                                  fontSize: 11,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),

                  // MVP Player & Prize
                  Row(
                    children: [
                      Expanded(
                        child: Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: EsportsColors.bgCanvas,
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: EsportsColors.strokeSubtle),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'MVP MÙA GIẢI',
                                style: EsportsTypography.labelSmall.copyWith(
                                  color: EsportsColors.accentPrimary,
                                  fontSize: 10,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                              Text(
                                item.mvpPlayerName,
                                style: EsportsTypography.bodyMedium.copyWith(
                                  color: Colors.white,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                              Text(
                                item.mvpRole,
                                style: EsportsTypography.labelSmall.copyWith(
                                  color: EsportsColors.textMuted,
                                  fontSize: 10,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: EsportsColors.bgCanvas,
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: EsportsColors.strokeSubtle),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'TỔNG QUỸ THƯỞNG ĐÃ KẾT TOÁN',
                                style: EsportsTypography.labelSmall.copyWith(
                                  color: EsportsColors.rank1Gold,
                                  fontSize: 10,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                              Text(
                                '${item.totalPoolV} V',
                                style: EsportsTypography.numericMedium.copyWith(
                                  color: EsportsColors.rank1Gold,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                              Text(
                                '100% Final Ledger',
                                style: EsportsTypography.labelSmall.copyWith(
                                  color: EsportsColors.statusSuccess,
                                  fontSize: 10,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
