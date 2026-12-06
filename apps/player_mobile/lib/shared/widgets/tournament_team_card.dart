import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import 'esports_badge.dart';
import 'esports_shimmer.dart';

class TournamentTeamCard extends StatefulWidget {
  final String teamName;
  final String captainName;
  final int memberCount;
  final int memberLimit;
  final bool isPasswordProtected;
  final bool canJoin;
  final bool isConsolidationPhase;
  final bool isLoading;
  final VoidCallback? onJoinPressed;

  const TournamentTeamCard({
    super.key,
    required this.teamName,
    required this.captainName,
    required this.memberCount,
    this.memberLimit = 5,
    this.isPasswordProtected = false,
    this.canJoin = true,
    this.isConsolidationPhase = false,
    this.isLoading = false,
    this.onJoinPressed,
  });

  @override
  State<TournamentTeamCard> createState() => _TournamentTeamCardState();
}

class _TournamentTeamCardState extends State<TournamentTeamCard> {
  bool _isPressed = false;

  @override
  Widget build(BuildContext context) {
    final bool isAlmostFull = widget.memberCount == widget.memberLimit - 1;
    final bool isFull = widget.memberCount >= widget.memberLimit;
    final bool isUrgent = widget.isConsolidationPhase && isAlmostFull && widget.canJoin;

    final cardContent = AnimatedScale(
      scale: _isPressed ? 0.985 : 1.0,
      duration: const Duration(milliseconds: 120),
      curve: Curves.easeOutCubic,
      child: GestureDetector(
        onTapDown: widget.canJoin ? (_) => setState(() => _isPressed = true) : null,
        onTapUp: widget.canJoin ? (_) => setState(() => _isPressed = false) : null,
        onTapCancel: widget.canJoin ? () => setState(() => _isPressed = false) : null,
        child: Container(
          margin: const EdgeInsets.symmetric(vertical: EsportsSpacing.sm),
          padding: EsportsSpacing.cardPadding,
          decoration: BoxDecoration(
            color: EsportsColors.surfaceZ1,
            borderRadius: EsportsSpacing.roundedLg,
            border: Border.all(
              color: isUrgent
                  ? EsportsColors.statusWarning.withValues(alpha: 0.7)
                  : (widget.canJoin ? EsportsColors.border : EsportsColors.surfaceZ2),
              width: isUrgent ? 1.5 : 1.0,
            ),
            boxShadow: widget.canJoin
                ? [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.3),
                      blurRadius: 8,
                      offset: const Offset(0, 4),
                    ),
                  ]
                : null,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Header: Tên đội & Badge Access Type
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      widget.teamName,
                      style: EsportsTypography.titleLarge,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  EsportsBadge(
                    label: widget.isPasswordProtected ? 'MẬT KHẨU' : 'CÔNG KHAI',
                    icon: widget.isPasswordProtected ? Icons.lock : Icons.public,
                    variant: widget.isPasswordProtected
                        ? EsportsBadgeVariant.provisional
                        : EsportsBadgeVariant.ready,
                  ),
                ],
              ),
              const SizedBox(height: EsportsSpacing.xs),

              // Captain Info
              Text(
                'Đội trưởng: ${widget.captainName}',
                style: EsportsTypography.bodyMedium,
              ),
              const SizedBox(height: EsportsSpacing.md),

              // Member Slot dots & Warning Banner
              Row(
                children: [
                  ...List.generate(widget.memberLimit, (index) {
                    final filled = index < widget.memberCount;
                    final isNextEmpty = index == widget.memberCount && !isFull && widget.canJoin;

                    final dotWidget = Container(
                      margin: const EdgeInsets.only(right: EsportsSpacing.xs),
                      width: 14,
                      height: 14,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: filled
                            ? EsportsColors.primaryCyan
                            : (isNextEmpty
                                ? EsportsColors.primaryCyan.withValues(alpha: 0.25)
                                : EsportsColors.surfaceZ2),
                        border: Border.all(
                          color: filled
                              ? EsportsColors.primaryCyan
                              : (isNextEmpty
                                  ? EsportsColors.primaryCyan
                                  : EsportsColors.border),
                          width: 1.5,
                        ),
                      ),
                    );

                    if (isNextEmpty) {
                      return EsportsPulseGlow(
                        glowColor: EsportsColors.primaryCyan,
                        minOpacity: 0.2,
                        maxOpacity: 0.85,
                        duration: const Duration(milliseconds: 1200),
                        child: dotWidget,
                      );
                    }

                    return dotWidget;
                  }),
                  const SizedBox(width: EsportsSpacing.sm),
                  Text(
                    '(${widget.memberCount}/${widget.memberLimit})',
                    style: EsportsTypography.caption,
                  ),
                  const Spacer(),
                  if (isUrgent)
                    const EsportsBadge(
                      label: 'CẦN CỨU ĐỘI!',
                      icon: Icons.warning_amber_rounded,
                      variant: EsportsBadgeVariant.warning,
                    ),
                ],
              ),
              const SizedBox(height: EsportsSpacing.lg),

              // Nút hành động với EsportsLoadingButton
              EsportsLoadingButton(
                label: isFull ? 'ĐỘI ĐÃ ĐỦ CHỖ' : 'THAM GIA ĐỘI',
                isLoading: widget.isLoading,
                height: 44,
                width: double.infinity,
                backgroundColor: widget.canJoin && !isFull
                    ? EsportsColors.primaryCyan
                    : EsportsColors.surfaceZ2,
                textColor: widget.canJoin && !isFull
                    ? EsportsColors.surfaceZ0
                    : EsportsColors.textDisabled,
                onPressed: widget.canJoin && !isFull
                    ? () {
                        HapticFeedback.lightImpact();
                        widget.onJoinPressed?.call();
                      }
                    : null,
              ),
            ],
          ),
        ),
      ),
    );

    return Opacity(
      opacity: widget.canJoin ? 1.0 : 0.6,
      child: isUrgent
          ? EsportsPulseGlow(
              glowColor: EsportsColors.statusWarning,
              minOpacity: 0.1,
              maxOpacity: 0.5,
              duration: const Duration(milliseconds: 1800),
              child: cardContent,
            )
          : cardContent,
    );
  }
}
