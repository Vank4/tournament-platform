import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';

/// Thẻ Hero hiển thị thông tin Mùa giải 3 tháng theo tiêu chuẩn v2.2.
/// Ánh xạ Section 18 & 21 (ENG.SeasonHero) trong Dev_Frontend_Work_Package_v2.2.
class SeasonHeroCard extends StatelessWidget {
  final String seasonName; // e.g. "MÙA 1: KHỞI NGUYÊN CHIẾN ĐỊA"
  final int daysRemaining;
  final int totalPoolV; // 20% Net Platform Revenue
  final String currentRankText;
  final int currentPoints;
  final VoidCallback? onExploreTap;

  const SeasonHeroCard({
    super.key,
    required this.seasonName,
    required this.daysRemaining,
    required this.totalPoolV,
    this.currentRankText = 'Hạng #14 (Kim Cương)',
    this.currentPoints = 320,
    this.onExploreTap,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        gradient: EsportsColors.seasonHeroGradient,
        borderRadius: EsportsSpacing.roundedXl,
        border: Border.all(
          color: EsportsColors.accentSecondary.withValues(alpha: 0.5),
          width: 1.5,
        ),
        boxShadow: [
          BoxShadow(
            color: EsportsColors.accentSecondary.withValues(alpha: 0.15),
            blurRadius: 24,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Stack(
        children: [
          // Background subtle ambient glow
          Positioned(
            right: -20,
            top: -20,
            child: Container(
              width: 140,
              height: 140,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: EsportsColors.accentSecondary.withValues(alpha: 0.15),
              ),
            ),
          ),

          Padding(
            padding: const EdgeInsets.all(EsportsSpacing.lg),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Top row: Season Tag & Time Remaining
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: EsportsColors.accentSecondary.withValues(alpha: 0.25),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(
                          color: EsportsColors.accentSecondary.withValues(alpha: 0.6),
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(
                            Icons.auto_awesome,
                            color: EsportsColors.accentSecondary,
                            size: 14,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            'CHÍNH THỨC • 3 THÁNG',
                            style: EsportsTypography.labelSmall.copyWith(
                              color: EsportsColors.textPrimary,
                              fontWeight: FontWeight.bold,
                              letterSpacing: 0.8,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Row(
                      children: [
                        const Icon(
                          Icons.timer_outlined,
                          color: EsportsColors.statusWarning,
                          size: 15,
                        ),
                        const SizedBox(width: 4),
                        Text(
                          'Còn $daysRemaining ngày',
                          style: EsportsTypography.labelMedium.copyWith(
                            color: EsportsColors.statusWarning,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: EsportsSpacing.md),

                // Season Title
                Text(
                  seasonName,
                  style: EsportsTypography.headlineSmall.copyWith(
                    fontWeight: FontWeight.w900,
                    letterSpacing: 0.5,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Trích 20% Doanh thu nền tảng cho Top 3 BXH • Khung VIP độc quyền',
                  style: EsportsTypography.bodySmall.copyWith(
                    color: EsportsColors.textSecondary,
                  ),
                ),
                const SizedBox(height: EsportsSpacing.lg),

                // Prize Pool & Rank summary container
                Container(
                  padding: const EdgeInsets.all(EsportsSpacing.md),
                  decoration: BoxDecoration(
                    color: EsportsColors.bgElevated.withValues(alpha: 0.8),
                    borderRadius: EsportsSpacing.roundedMd,
                    border: Border.all(color: EsportsColors.strokeSubtle),
                  ),
                  child: Row(
                    children: [
                      // Quỹ thưởng
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'QUỸ THƯỞNG MÙA GIẢI',
                              style: EsportsTypography.labelSmall.copyWith(
                                color: EsportsColors.textMuted,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Row(
                              children: [
                                const Icon(
                                  Icons.stars_rounded,
                                  color: EsportsColors.rank1Gold,
                                  size: 18,
                                ),
                                const SizedBox(width: 4),
                                Text(
                                  '$totalPoolV V',
                                  style: EsportsTypography.numericLarge.copyWith(
                                    color: EsportsColors.rank1Gold,
                                    fontWeight: FontWeight.w900,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),

                      // Divider
                      Container(
                        height: 36,
                        width: 1,
                        color: EsportsColors.strokeSubtle,
                      ),
                      const SizedBox(width: EsportsSpacing.md),

                      // Vị trí của bạn
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'VỊ TRÍ CỦA BẠN',
                              style: EsportsTypography.labelSmall.copyWith(
                                color: EsportsColors.textMuted,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              currentRankText,
                              style: EsportsTypography.titleSmall.copyWith(
                                color: EsportsColors.accentPrimary,
                                fontWeight: FontWeight.w700,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            Text(
                              '$currentPoints Điểm mùa',
                              style: EsportsTypography.labelSmall.copyWith(
                                color: EsportsColors.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: EsportsSpacing.md),

                // Action button
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    onPressed: onExploreTap,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: EsportsColors.accentSecondary,
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(
                        borderRadius: EsportsSpacing.roundedMd,
                      ),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                    icon: const Icon(Icons.leaderboard, size: 18),
                    label: Text(
                      'XEM BẢNG XẾP HẠNG & CHI TIẾT MÙA',
                      style: EsportsTypography.labelLarge.copyWith(
                        color: Colors.white,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
