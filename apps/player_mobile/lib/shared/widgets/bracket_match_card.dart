import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';
import 'esports_shimmer.dart';

class BracketMatchCard extends StatefulWidget {
  final String matchCode; // Ví dụ: "M01 • R16"
  final String teamAName;
  final String teamBName;
  final int? teamAScore;
  final int? teamBScore;
  final bool isTeamAWinner;
  final bool isTeamBWinner;
  final bool isLive;
  final bool isFinal;
  final bool isProvisional;
  final bool isWalkover;
  final VoidCallback? onTap;

  const BracketMatchCard({
    super.key,
    required this.matchCode,
    required this.teamAName,
    required this.teamBName,
    this.teamAScore,
    this.teamBScore,
    this.isTeamAWinner = false,
    this.isTeamBWinner = false,
    this.isLive = false,
    this.isFinal = false,
    this.isProvisional = false,
    this.isWalkover = false,
    this.onTap,
  });

  @override
  State<BracketMatchCard> createState() => _BracketMatchCardState();
}

class _BracketMatchCardState extends State<BracketMatchCard> {
  bool _isPressed = false;

  @override
  Widget build(BuildContext context) {
    final cardContent = AnimatedScale(
      scale: _isPressed ? 0.97 : 1.0,
      duration: const Duration(milliseconds: 120),
      curve: Curves.easeOutCubic,
      child: InkWell(
        onTap: widget.onTap,
        onTapDown: (_) => setState(() => _isPressed = true),
        onTapUp: (_) => setState(() => _isPressed = false),
        onTapCancel: () => setState(() => _isPressed = false),
        borderRadius: EsportsSpacing.roundedMd,
        child: Container(
          width: 230,
          margin: const EdgeInsets.symmetric(vertical: 6, horizontal: 4),
          decoration: BoxDecoration(
            color: EsportsColors.surfaceZ1,
            borderRadius: EsportsSpacing.roundedMd,
            border: Border.all(
              color: widget.isLive
                  ? EsportsColors.primaryCyan
                  : (widget.isFinal ? EsportsColors.borderActive : EsportsColors.border),
              width: widget.isLive ? 1.5 : 1,
            ),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.25),
                blurRadius: 6,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Header Bar
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: EsportsColors.surfaceZ0,
                  borderRadius: const BorderRadius.vertical(top: Radius.circular(EsportsSpacing.radiusMd - 1)),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Text(
                        widget.matchCode,
                        style: EsportsTypography.caption.copyWith(fontWeight: FontWeight.w700),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    if (widget.isLive)
                      Row(
                        children: [
                          Container(
                            width: 6,
                            height: 6,
                            decoration: const BoxDecoration(
                              shape: BoxShape.circle,
                              color: EsportsColors.primaryCyan,
                            ),
                          ),
                          const SizedBox(width: 4),
                          Text(
                            'LIVE',
                            style: EsportsTypography.caption.copyWith(
                              color: EsportsColors.primaryCyan,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ],
                      )
                    else if (widget.isProvisional)
                      Text(
                        'TẠM TÍNH',
                        style: EsportsTypography.caption.copyWith(
                          color: EsportsColors.stateProvisional,
                          fontWeight: FontWeight.w800,
                        ),
                      )
                    else if (widget.isWalkover)
                      Text(
                        'WALKOVER',
                        style: EsportsTypography.caption.copyWith(
                          color: EsportsColors.stateWarning,
                          fontWeight: FontWeight.w800,
                        ),
                      )
                    else if (widget.isFinal)
                      Text('FINAL', style: EsportsTypography.caption.copyWith(color: EsportsColors.stateSuccess, fontWeight: FontWeight.w800)),
                  ],
                ),
              ),

              // Team A Row
              _buildTeamRow(
                teamName: widget.teamAName,
                score: widget.teamAScore,
                isWinner: widget.isTeamAWinner,
              ),
              const Divider(height: 1, thickness: 1, color: EsportsColors.border),

              // Team B Row
              _buildTeamRow(
                teamName: widget.teamBName,
                score: widget.teamBScore,
                isWinner: widget.isTeamBWinner,
              ),
            ],
          ),
        ),
      ),
    );

    if (widget.isLive) {
      return EsportsPulseGlow(
        glowColor: EsportsColors.primaryCyan,
        child: cardContent,
      );
    }

    return cardContent;
  }

  Widget _buildTeamRow({
    required String teamName,
    required int? score,
    required bool isWinner,
  }) {
    final bool showWinnerStyle = isWinner && widget.isFinal;
    final bool showLoserStyle = !isWinner && widget.isFinal;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      color: showWinnerStyle ? EsportsColors.stateSuccess.withValues(alpha: 0.08) : Colors.transparent,
      child: Row(
        children: [
          Expanded(
            child: Text(
              teamName,
              style: EsportsTypography.bodyMedium.copyWith(
                fontWeight: showWinnerStyle ? FontWeight.w700 : FontWeight.w500,
                color: showWinnerStyle
                    ? EsportsColors.textPrimary
                    : (showLoserStyle ? EsportsColors.textMuted.withValues(alpha: 0.6) : EsportsColors.textSecondary),
              ),
              overflow: TextOverflow.ellipsis,
            ),
          ),
          if (score != null)
            Text(
              '$score',
              style: EsportsTypography.monoCode.copyWith(
                fontWeight: showWinnerStyle ? FontWeight.w800 : FontWeight.w500,
                color: showWinnerStyle
                    ? EsportsColors.primaryCyan
                    : (showLoserStyle ? EsportsColors.textMuted.withValues(alpha: 0.5) : EsportsColors.textMuted),
              ),
            ),
        ],
      ),
    );
  }
}
