import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';
import 'esports_badge.dart';

class MatchVsPanel extends StatelessWidget {
  final String roundName; // Ví dụ: "TỨ KẾT 1 • BO3"
  final String teamAName;
  final String teamBName;
  final String? teamACaptain;
  final String? teamBCaptain;
  final int teamAScore;
  final int teamBScore;
  final EsportsBadgeVariant matchStatusVariant;
  final String matchStatusLabel;
  final bool isLive;

  const MatchVsPanel({
    super.key,
    required this.roundName,
    required this.teamAName,
    required this.teamBName,
    this.teamACaptain,
    this.teamBCaptain,
    required this.teamAScore,
    required this.teamBScore,
    this.matchStatusVariant = EsportsBadgeVariant.live,
    this.matchStatusLabel = 'ĐANG THI ĐẤU',
    this.isLive = true,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.symmetric(vertical: EsportsSpacing.sm),
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: EsportsSpacing.roundedLg,
        border: Border.all(
          color: isLive ? EsportsColors.primaryCyan.withValues(alpha: 0.5) : EsportsColors.border,
          width: 1.5,
        ),
        boxShadow: isLive
            ? [
                BoxShadow(
                  color: EsportsColors.primaryCyan.withValues(alpha: 0.08),
                  blurRadius: 16,
                  spreadRadius: 2,
                ),
              ]
            : null,
      ),
      child: Column(
        children: [
          // Header: Round Info & State Badge
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            decoration: BoxDecoration(
              color: EsportsColors.surfaceZ0,
              borderRadius: const BorderRadius.vertical(top: Radius.circular(EsportsSpacing.radiusLg)),
              border: Border(bottom: BorderSide(color: EsportsColors.border.withValues(alpha: 0.5))),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  roundName.toUpperCase(),
                  style: EsportsTypography.caption.copyWith(fontWeight: FontWeight.w700),
                ),
                EsportsBadge(
                  label: matchStatusLabel,
                  variant: matchStatusVariant,
                  icon: isLive ? Icons.bolt : Icons.schedule,
                ),
              ],
            ),
          ),

          // Central VS Battle Layout
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 20),
            child: Row(
              children: [
                // Team A (Left)
                Expanded(
                  child: Column(
                    children: [
                      Container(
                        width: 48,
                        height: 48,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: EsportsColors.surfaceZ2,
                          border: Border.all(color: EsportsColors.primaryCyan, width: 2),
                        ),
                        child: const Icon(Icons.shield, color: EsportsColors.primaryCyan, size: 24),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        teamAName,
                        style: EsportsTypography.titleMedium,
                        textAlign: TextAlign.center,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      if (teamACaptain != null)
                        Text(
                          'C: $teamACaptain',
                          style: EsportsTypography.caption,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                    ],
                  ),
                ),

                // Center Score & VS Emblem
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  child: Column(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                        decoration: BoxDecoration(
                          color: EsportsColors.surfaceZ0,
                          borderRadius: EsportsSpacing.roundedSm,
                          border: Border.all(color: EsportsColors.border),
                        ),
                        child: Text(
                          '$teamAScore - $teamBScore',
                          style: EsportsTypography.monoScore.copyWith(
                            color: isLive ? EsportsColors.primaryCyan : EsportsColors.textPrimary,
                          ),
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'VS',
                        style: EsportsTypography.caption.copyWith(
                          fontWeight: FontWeight.w900,
                          color: EsportsColors.textMuted,
                          letterSpacing: 2,
                        ),
                      ),
                    ],
                  ),
                ),

                // Team B (Right)
                Expanded(
                  child: Column(
                    children: [
                      Container(
                        width: 48,
                        height: 48,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: EsportsColors.surfaceZ2,
                          border: Border.all(color: EsportsColors.secondaryViolet, width: 2),
                        ),
                        child: const Icon(Icons.shield, color: EsportsColors.secondaryViolet, size: 24),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        teamBName,
                        style: EsportsTypography.titleMedium,
                        textAlign: TextAlign.center,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      if (teamBCaptain != null)
                        Text(
                          'C: $teamBCaptain',
                          style: EsportsTypography.caption,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                    ],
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
