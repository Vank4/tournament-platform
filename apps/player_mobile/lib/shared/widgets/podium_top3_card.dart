import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import 'esports_shimmer.dart';

/// Thẻ vinh danh Top 3 Podium chuẩn Esports cao cấp theo v2.2.
/// Ánh xạ Section 21 & Appendix D (RANK.Podium) trong Dev_Frontend_Work_Package_v2.2.
class PodiumTop3Card extends StatefulWidget {
  final int rank; // 1, 2, or 3
  final String participantName;
  final String teamTag;
  final int scorePoints;
  final int prizeRewardV;
  final String avatarUrl;
  final VoidCallback? onTap;

  const PodiumTop3Card({
    super.key,
    required this.rank,
    required this.participantName,
    this.teamTag = '',
    required this.scorePoints,
    required this.prizeRewardV,
    this.avatarUrl = '',
    this.onTap,
  });

  @override
  State<PodiumTop3Card> createState() => _PodiumTop3CardState();
}

class _PodiumTop3CardState extends State<PodiumTop3Card> {
  bool _isPressed = false;

  @override
  Widget build(BuildContext context) {
    final (borderColor, gradient, rankTitle, rankPercent) = switch (widget.rank) {
      1 => (
          EsportsColors.rank1Gold,
          EsportsColors.rank1GoldGradient,
          'QUÁN QUÂN',
          '50% QUỸ THƯỞNG',
        ),
      2 => (
          EsportsColors.rank2Silver,
          EsportsColors.rank2SilverGradient,
          'Á QUÂN',
          '30% QUỸ THƯỞNG',
        ),
      _ => (
          EsportsColors.rank3Bronze,
          EsportsColors.rank3BronzeGradient,
          'HẠNG BA',
          '20% QUỸ THƯỞNG',
        ),
    };

    final isRank1 = widget.rank == 1;

    final cardContent = AnimatedScale(
      scale: _isPressed ? 0.97 : 1.0,
      duration: const Duration(milliseconds: 120),
      curve: Curves.easeOutCubic,
      child: GestureDetector(
        onTapDown: (_) => setState(() => _isPressed = true),
        onTapUp: (_) => setState(() => _isPressed = false),
        onTapCancel: () => setState(() => _isPressed = false),
        child: InkWell(
          onTap: () {
            HapticFeedback.lightImpact();
            widget.onTap?.call();
          },
          borderRadius: EsportsSpacing.roundedLg,
          child: Container(
            decoration: BoxDecoration(
              color: EsportsColors.bgSurface,
              borderRadius: EsportsSpacing.roundedLg,
              border: Border.all(
                color: borderColor.withValues(alpha: isRank1 ? 0.9 : 0.6),
                width: isRank1 ? 2.0 : 1.2,
              ),
              boxShadow: [
                BoxShadow(
                  color: borderColor.withValues(alpha: isRank1 ? 0.25 : 0.1),
                  blurRadius: isRank1 ? 20 : 12,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                // Header vinh danh
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.symmetric(
                    vertical: EsportsSpacing.xs + 2,
                    horizontal: EsportsSpacing.sm,
                  ),
                  decoration: BoxDecoration(
                    gradient: gradient,
                    borderRadius: const BorderRadius.vertical(
                      top: Radius.circular(EsportsSpacing.radiusLg - 1),
                    ),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(
                        isRank1 ? Icons.emoji_events : Icons.military_tech,
                        size: 16,
                        color: Colors.black,
                      ),
                      const SizedBox(width: 4),
                      Text(
                        rankTitle,
                        style: EsportsTypography.labelMedium.copyWith(
                          color: Colors.black,
                          fontWeight: FontWeight.w900,
                          letterSpacing: 1.2,
                        ),
                      ),
                    ],
                  ),
                ),

                Padding(
                  padding: const EdgeInsets.all(EsportsSpacing.md),
                  child: Column(
                    children: [
                      // Avatar với khung VIP Frame độc quyền
                      Stack(
                        alignment: Alignment.center,
                        children: [
                          Container(
                            width: isRank1 ? 64 : 52,
                            height: isRank1 ? 64 : 52,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: borderColor,
                                width: isRank1 ? 3 : 2,
                              ),
                              boxShadow: [
                                BoxShadow(
                                  color: borderColor.withValues(alpha: 0.4),
                                  blurRadius: 10,
                                ),
                              ],
                            ),
                            child: CircleAvatar(
                              backgroundColor: EsportsColors.bgElevated,
                              child: Text(
                                widget.participantName.isNotEmpty
                                    ? widget.participantName.substring(0, 1).toUpperCase()
                                    : '?',
                                style: TextStyle(
                                  color: borderColor,
                                  fontWeight: FontWeight.bold,
                                  fontSize: isRank1 ? 24 : 18,
                                ),
                              ),
                            ),
                          ),
                          Positioned(
                            bottom: 0,
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                              decoration: BoxDecoration(
                                color: Colors.black,
                                borderRadius: BorderRadius.circular(8),
                                border: Border.all(color: borderColor, width: 1),
                              ),
                              child: Text(
                                '#${widget.rank}',
                                style: EsportsTypography.labelSmall.copyWith(
                                  color: borderColor,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: EsportsSpacing.sm),

                      // Tên người chơi / Team
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          if (widget.teamTag.isNotEmpty) ...[
                            Text(
                              '[${widget.teamTag}] ',
                              style: EsportsTypography.labelMedium.copyWith(
                                color: EsportsColors.accentPrimary,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ],
                          Flexible(
                            child: Text(
                              widget.participantName,
                              style: EsportsTypography.titleSmall.copyWith(
                                fontWeight: FontWeight.w700,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: EsportsSpacing.xs),

                      // Điểm số mùa giải
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: EsportsColors.bgElevated,
                          borderRadius: EsportsSpacing.roundedSm,
                          border: Border.all(color: EsportsColors.strokeSubtle),
                        ),
                        child: Text(
                          '${widget.scorePoints} ĐIỂM',
                          style: EsportsTypography.numericMedium.copyWith(
                            color: EsportsColors.textSecondary,
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      const SizedBox(height: EsportsSpacing.sm),

                      // Tiền thưởng V ước tính
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(vertical: 4, horizontal: 6),
                        decoration: BoxDecoration(
                          color: borderColor.withValues(alpha: 0.12),
                          borderRadius: EsportsSpacing.roundedSm,
                        ),
                        child: Column(
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Icon(Icons.stars_rounded, color: borderColor, size: 14),
                                const SizedBox(width: 4),
                                Text(
                                  '+${widget.prizeRewardV} V',
                                  style: EsportsTypography.numericMedium.copyWith(
                                    color: borderColor,
                                    fontWeight: FontWeight.w900,
                                  ),
                                ),
                              ],
                            ),
                            Text(
                              rankPercent,
                              style: EsportsTypography.labelSmall.copyWith(
                                color: EsportsColors.textMuted,
                                fontSize: 9,
                                letterSpacing: 0.5,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );

    if (isRank1) {
      return EsportsPulseGlow(
        glowColor: EsportsColors.rank1Gold,
        minOpacity: 0.15,
        maxOpacity: 0.65,
        duration: const Duration(milliseconds: 1600),
        child: cardContent,
      );
    }

    return cardContent;
  }
}
