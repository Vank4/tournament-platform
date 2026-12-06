import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';

/// Trạng thái sẵn sàng T-3h của từng thành viên trong đội (System v2.5 §8.3-8.6).
enum TeamMemberReadiness {
  readyConfirmed, // VĐV tự bấm xác nhận sẵn sàng
  issueReported,  // VĐV báo gặp sự cố (mất điện, mạng...)
  noResponse,     // Chưa phản hồi (Lưu ý: Không coi là bị loại/DQ)
  pending,        // Chờ đến giờ T-3h
}

/// Hàng hiển thị thành viên đội trong Team Room theo chuẩn v2.5.
/// Hiển thị vai trò Captain/Thành viên, trạng thái cọc 10V HELD, check-in và T-3h Readiness.
class TeamRosterTile extends StatelessWidget {
  final String playerName;
  final String gameUid;
  final bool isCaptain;
  final bool isCurrentUser;
  final int holdAmountV;
  final bool isCheckedIn;
  final TeamMemberReadiness readinessStatus;
  final VoidCallback? onTransferCaptain;
  final VoidCallback? onRemove;

  const TeamRosterTile({
    super.key,
    required this.playerName,
    required this.gameUid,
    this.isCaptain = false,
    this.isCurrentUser = false,
    this.holdAmountV = 10,
    this.isCheckedIn = false,
    this.readinessStatus = TeamMemberReadiness.pending,
    this.onTransferCaptain,
    this.onRemove,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: EsportsSpacing.sm),
      padding: const EdgeInsets.symmetric(
        horizontal: EsportsSpacing.md,
        vertical: EsportsSpacing.sm + 2,
      ),
      decoration: BoxDecoration(
        color: isCurrentUser
            ? EsportsColors.accentPrimary.withValues(alpha: 0.08)
            : EsportsColors.bgSurface,
        borderRadius: EsportsSpacing.roundedMd,
        border: Border.all(
          color: isCurrentUser
              ? EsportsColors.accentPrimary.withValues(alpha: 0.5)
              : EsportsColors.strokeSubtle,
        ),
      ),
      child: Row(
        children: [
          // Avatar
          CircleAvatar(
            radius: 18,
            backgroundColor: isCaptain
                ? EsportsColors.accentSecondary.withValues(alpha: 0.25)
                : EsportsColors.bgElevated,
            child: Text(
              playerName.isNotEmpty ? playerName[0].toUpperCase() : '?',
              style: TextStyle(
                color: isCaptain
                    ? EsportsColors.accentSecondary
                    : EsportsColors.textSecondary,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
          const SizedBox(width: 12),

          // Name and UID
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        playerName,
                        style: EsportsTypography.titleSmall.copyWith(
                          fontWeight: FontWeight.w700,
                          color: isCurrentUser
                              ? EsportsColors.accentPrimary
                              : EsportsColors.textPrimary,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    if (isCaptain) ...[
                      const SizedBox(width: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                        decoration: BoxDecoration(
                          color: EsportsColors.accentSecondary.withValues(alpha: 0.2),
                          borderRadius: BorderRadius.circular(4),
                          border: Border.all(
                            color: EsportsColors.accentSecondary.withValues(alpha: 0.6),
                          ),
                        ),
                        child: Text(
                          'ĐỘI TRƯỞNG',
                          style: EsportsTypography.labelSmall.copyWith(
                            color: EsportsColors.accentSecondary,
                            fontWeight: FontWeight.bold,
                            fontSize: 9,
                          ),
                        ),
                      ),
                    ],
                    if (isCurrentUser) ...[
                      const SizedBox(width: 4),
                      Text(
                        '(BẠN)',
                        style: EsportsTypography.labelSmall.copyWith(
                          color: EsportsColors.accentPrimary,
                          fontSize: 10,
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  'UID: $gameUid',
                  style: EsportsTypography.numericSmall.copyWith(
                    color: EsportsColors.textMuted,
                    fontSize: 11,
                  ),
                ),
              ],
            ),
          ),

          // Cọc phí ParticipationHold
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: EsportsColors.statusSuccess.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(4),
                  border: Border.all(
                    color: EsportsColors.statusSuccess.withValues(alpha: 0.4),
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.lock_rounded,
                      color: EsportsColors.statusSuccess,
                      size: 11,
                    ),
                    const SizedBox(width: 3),
                    Text(
                      '$holdAmountV V HELD',
                      style: EsportsTypography.labelSmall.copyWith(
                        color: EsportsColors.statusSuccess,
                        fontWeight: FontWeight.bold,
                        fontSize: 10,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 3),

              // Readiness status (T-3h v2.5)
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(_readinessIcon, size: 11, color: _readinessColor),
                  const SizedBox(width: 3),
                  Text(
                    _readinessLabel,
                    style: EsportsTypography.labelSmall.copyWith(
                      color: _readinessColor,
                      fontSize: 10,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 3),

              // Check-in status
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    isCheckedIn ? Icons.check_circle : Icons.radio_button_unchecked,
                    size: 11,
                    color: isCheckedIn
                        ? EsportsColors.statusSuccess
                        : EsportsColors.textMuted,
                  ),
                  const SizedBox(width: 3),
                  Text(
                    isCheckedIn ? 'Đã check-in' : 'Chờ check-in',
                    style: EsportsTypography.labelSmall.copyWith(
                      color: isCheckedIn
                          ? EsportsColors.statusSuccess
                          : EsportsColors.textMuted,
                      fontSize: 10,
                    ),
                  ),
                ],
              ),
            ],
          ),

          if (onRemove != null || onTransferCaptain != null) ...[
            const SizedBox(width: 4),
            PopupMenuButton<String>(
              icon: const Icon(Icons.more_vert, color: EsportsColors.textMuted, size: 18),
              color: EsportsColors.bgElevated,
              onSelected: (value) {
                if (value == 'transfer') onTransferCaptain?.call();
                if (value == 'remove') onRemove?.call();
              },
              itemBuilder: (context) => [
                if (onTransferCaptain != null)
                  const PopupMenuItem(
                    value: 'transfer',
                    child: Text('Chuyển quyền Captain'),
                  ),
                if (onRemove != null)
                  const PopupMenuItem(
                    value: 'remove',
                    child: Text('Mời ra khỏi đội', style: TextStyle(color: EsportsColors.statusDanger)),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  IconData get _readinessIcon {
    switch (readinessStatus) {
      case TeamMemberReadiness.readyConfirmed:
        return Icons.verified_user_rounded;
      case TeamMemberReadiness.issueReported:
        return Icons.warning_amber_rounded;
      case TeamMemberReadiness.noResponse:
        return Icons.help_outline_rounded;
      case TeamMemberReadiness.pending:
        return Icons.hourglass_empty_rounded;
    }
  }

  Color get _readinessColor {
    switch (readinessStatus) {
      case TeamMemberReadiness.readyConfirmed:
        return EsportsColors.statusSuccess;
      case TeamMemberReadiness.issueReported:
        return EsportsColors.stateWarning;
      case TeamMemberReadiness.noResponse:
        return EsportsColors.textMuted;
      case TeamMemberReadiness.pending:
        return EsportsColors.textSecondary;
    }
  }

  String get _readinessLabel {
    switch (readinessStatus) {
      case TeamMemberReadiness.readyConfirmed:
        return 'Sẵn sàng (T-3h)';
      case TeamMemberReadiness.issueReported:
        return 'Báo sự cố';
      case TeamMemberReadiness.noResponse:
        return 'Chưa phản hồi';
      case TeamMemberReadiness.pending:
        return 'Chờ T-3h';
    }
  }
}
