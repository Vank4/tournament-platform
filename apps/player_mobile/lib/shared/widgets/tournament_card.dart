import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import 'esports_badge.dart';
import 'esports_shimmer.dart';

class TournamentCard extends StatefulWidget {
  final String title;
  final String gameName;
  final String formatText;
  final int prizePoolV;
  final int entryFeeV;
  final int currentEntries;
  final int maxEntries;
  final EsportsBadgeVariant statusVariant;
  final String statusLabel;
  final String startsAtText;
  final VoidCallback? onTap;

  const TournamentCard({
    super.key,
    required this.title,
    this.gameName = 'Liên Quân Mobile',
    this.formatText = '5v5 • Single Elimination',
    required this.prizePoolV,
    required this.entryFeeV,
    required this.currentEntries,
    required this.maxEntries,
    this.statusVariant = EsportsBadgeVariant.open,
    this.statusLabel = 'ĐANG ĐĂNG KÝ',
    required this.startsAtText,
    this.onTap,
  });

  @override
  State<TournamentCard> createState() => _TournamentCardState();
}

class _TournamentCardState extends State<TournamentCard> {
  bool _isPressed = false;

  bool get _isLiveOrUrgent =>
      widget.statusVariant == EsportsBadgeVariant.live ||
      widget.statusVariant == EsportsBadgeVariant.warning ||
      widget.statusLabel.contains('CONSOLIDATION');

  @override
  Widget build(BuildContext context) {
    final double fillPercentage =
        (widget.currentEntries / widget.maxEntries).clamp(0.0, 1.0);

    final cardContent = AnimatedScale(
      scale: _isPressed ? 0.98 : 1.0,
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
            margin: const EdgeInsets.symmetric(vertical: EsportsSpacing.sm),
            decoration: BoxDecoration(
              color: EsportsColors.surfaceZ1,
              borderRadius: EsportsSpacing.roundedLg,
              border: Border.all(
                color: _isLiveOrUrgent
                    ? EsportsColors.primaryCyan.withValues(alpha: 0.6)
                    : EsportsColors.border,
                width: _isLiveOrUrgent ? 1.5 : 1.0,
              ),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.35),
                  blurRadius: 12,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Top Hero Banner Gradient
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      colors: [
                        _isLiveOrUrgent
                            ? EsportsColors.primaryCyan.withValues(alpha: 0.18)
                            : EsportsColors.primaryCyan.withValues(alpha: 0.12),
                        EsportsColors.secondaryViolet.withValues(alpha: 0.08),
                      ],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    borderRadius: const BorderRadius.vertical(
                      top: Radius.circular(EsportsSpacing.radiusLg),
                    ),
                    border: Border(
                      bottom: BorderSide(
                        color: EsportsColors.border.withValues(alpha: 0.6),
                      ),
                    ),
                  ),
                  child: Row(
                    children: [
                      EsportsBadge(
                        label: widget.statusLabel,
                        variant: widget.statusVariant,
                        icon: Icons.circle,
                      ),
                      const Spacer(),
                      const Icon(Icons.schedule,
                          size: 14, color: EsportsColors.textMuted),
                      const SizedBox(width: 4),
                      Text(widget.startsAtText, style: EsportsTypography.caption),
                    ],
                  ),
                ),

                // Main Content Area
                Padding(
                  padding: EsportsSpacing.cardPadding,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Game & Format Info
                      Row(
                        children: [
                          const Icon(Icons.sports_esports,
                              size: 16, color: EsportsColors.primaryCyan),
                          const SizedBox(width: 6),
                          Text(
                            '${widget.gameName} • ${widget.formatText}',
                            style: EsportsTypography.caption
                                .copyWith(color: EsportsColors.primaryCyan),
                          ),
                        ],
                      ),
                      const SizedBox(height: EsportsSpacing.xs),

                      // Tournament Title
                      Text(
                        widget.title,
                        style: EsportsTypography.titleLarge,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: EsportsSpacing.md),

                      // Stats Row: Prize Pool & Entry Fee
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 12, vertical: 8),
                        decoration: BoxDecoration(
                          color: EsportsColors.surfaceZ0,
                          borderRadius: EsportsSpacing.roundedMd,
                          border: Border.all(color: EsportsColors.border),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceAround,
                          children: [
                            _buildStatColumn('QUỸ THƯỞNG',
                                '${widget.prizePoolV} V', EsportsColors.goldWinner),
                            Container(
                                width: 1, height: 24, color: EsportsColors.border),
                            _buildStatColumn('PHÍ THAM GIA',
                                '${widget.entryFeeV} V', EsportsColors.textPrimary),
                            Container(
                                width: 1, height: 24, color: EsportsColors.border),
                            _buildStatColumn(
                                'QUY MÔ',
                                '${widget.currentEntries}/${widget.maxEntries} Đội',
                                EsportsColors.primaryCyan),
                          ],
                        ),
                      ),
                      const SizedBox(height: EsportsSpacing.md),

                      // Progress Bar số lượng đội
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text('Tiến độ gom đội',
                                  style: EsportsTypography.caption),
                              Text(
                                '${widget.currentEntries} / ${widget.maxEntries}',
                                style: EsportsTypography.caption
                                    .copyWith(fontWeight: FontWeight.w700),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          ClipRRect(
                            borderRadius: EsportsSpacing.roundedFull,
                            child: LinearProgressIndicator(
                              value: fillPercentage,
                              minHeight: 6,
                              backgroundColor: EsportsColors.surfaceZ2,
                              valueColor: const AlwaysStoppedAnimation<Color>(
                                  EsportsColors.primaryCyan),
                            ),
                          ),
                        ],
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

    if (_isLiveOrUrgent) {
      return EsportsPulseGlow(
        glowColor: widget.statusVariant == EsportsBadgeVariant.warning
            ? EsportsColors.statusWarning
            : EsportsColors.primaryCyan,
        minOpacity: 0.15,
        maxOpacity: 0.65,
        duration: const Duration(milliseconds: 1800),
        child: cardContent,
      );
    }

    return cardContent;
  }

  Widget _buildStatColumn(String label, String value, Color valueColor) {
    return Column(
      children: [
        Text(label, style: EsportsTypography.caption),
        const SizedBox(height: 2),
        Text(
          value,
          style: EsportsTypography.monoCode.copyWith(
            color: valueColor,
            fontSize: 14,
            fontWeight: FontWeight.w700,
          ),
        ),
      ],
    );
  }
}
