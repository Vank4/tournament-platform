import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';

/// Widget Avatar hiển thị Khung Viền Danh Vọng VIP (Prestige Frame) phát sáng động.
/// Ánh xạ Section 18.3 trong Dev_Frontend_Work_Package_v2.5.
class AvatarWithPrestigeFrame extends StatelessWidget {
  final double size;
  final String? avatarUrl;
  final String initials;
  final LinearGradient? borderGradient;
  final Color? glowColor;
  final int? rankBadge;

  const AvatarWithPrestigeFrame({
    super.key,
    this.size = 56,
    this.avatarUrl,
    this.initials = 'VK',
    this.borderGradient,
    this.glowColor,
    this.rankBadge,
  });

  @override
  Widget build(BuildContext context) {
    final effectiveGradient = borderGradient ??
        const LinearGradient(
          colors: [EsportsColors.accentPrimary, EsportsColors.accentSecondary],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        );

    final effectiveGlow = glowColor ?? EsportsColors.accentPrimary;

    return Stack(
      clipBehavior: Clip.none,
      alignment: Alignment.center,
      children: [
        // Glow Effect
        Container(
          width: size + 6,
          height: size + 6,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            boxShadow: [
              BoxShadow(
                color: effectiveGlow.withValues(alpha: 0.35),
                blurRadius: 10,
                spreadRadius: 1,
              ),
            ],
          ),
        ),

        // Outer Frame Ring (VIP Border)
        Container(
          width: size + 4,
          height: size + 4,
          padding: const EdgeInsets.all(2.5),
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: effectiveGradient,
          ),
          child: Container(
            decoration: const BoxDecoration(
              shape: BoxShape.circle,
              color: EsportsColors.bgCanvas,
            ),
            padding: const EdgeInsets.all(1.5),
            child: CircleAvatar(
              radius: (size - 4) / 2,
              backgroundColor: EsportsColors.bgElevated,
              backgroundImage: avatarUrl != null ? NetworkImage(avatarUrl!) : null,
              child: avatarUrl == null
                  ? Text(
                      initials,
                      style: EsportsTypography.titleSmall.copyWith(
                        fontWeight: FontWeight.bold,
                        color: EsportsColors.accentPrimary,
                        fontSize: size * 0.32,
                      ),
                    )
                  : null,
            ),
          ),
        ),

        // Optional Rank Crown / Number Badge
        if (rankBadge != null)
          Positioned(
            bottom: -3,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
              decoration: BoxDecoration(
                color: _getRankBadgeColor(rankBadge!),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: Colors.white, width: 1),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.5),
                    blurRadius: 4,
                  ),
                ],
              ),
              child: Text(
                '#$rankBadge',
                style: EsportsTypography.labelSmall.copyWith(
                  color: Colors.black,
                  fontWeight: FontWeight.w900,
                  fontSize: 9,
                ),
              ),
            ),
          ),
      ],
    );
  }

  Color _getRankBadgeColor(int rank) {
    switch (rank) {
      case 1:
        return EsportsColors.rank1Gold;
      case 2:
        return EsportsColors.rank2Silver;
      case 3:
        return EsportsColors.rank3Bronze;
      default:
        return EsportsColors.accentPrimary;
    }
  }
}
