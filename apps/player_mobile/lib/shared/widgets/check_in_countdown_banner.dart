import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';

class CheckInCountdownBanner extends StatelessWidget {
  final String remainingTimeText; // Ví dụ: "04:32"
  final int checkedInPlayers;
  final int totalRequiredPlayers;
  final bool hasCheckedIn;
  final VoidCallback? onCheckInPressed;

  const CheckInCountdownBanner({
    super.key,
    required this.remainingTimeText,
    required this.checkedInPlayers,
    this.totalRequiredPlayers = 5,
    this.hasCheckedIn = false,
    this.onCheckInPressed,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.symmetric(vertical: EsportsSpacing.sm),
      padding: EsportsSpacing.cardPadding,
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: [
            hasCheckedIn
                ? EsportsColors.stateSuccess.withValues(alpha: 0.15)
                : EsportsColors.stateWarning.withValues(alpha: 0.15),
            EsportsColors.surfaceZ1,
          ],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: EsportsSpacing.roundedLg,
        border: Border.all(
          color: hasCheckedIn ? EsportsColors.stateSuccess : EsportsColors.stateWarning,
          width: 1.5,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header: Icon + Trạng thái
          Row(
            children: [
              Icon(
                hasCheckedIn ? Icons.verified : Icons.timer_outlined,
                color: hasCheckedIn ? EsportsColors.stateSuccess : EsportsColors.stateWarning,
                size: 20,
              ),
              const SizedBox(width: 8),
              Text(
                hasCheckedIn ? 'BẠN ĐÃ CHECK-IN THÀNH CÔNG' : 'CỔNG CHECK-IN ĐANG MỞ',
                style: EsportsTypography.titleMedium.copyWith(
                  color: hasCheckedIn ? EsportsColors.stateSuccess : EsportsColors.stateWarning,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const Spacer(),
              if (!hasCheckedIn)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: EsportsColors.surfaceZ0,
                    borderRadius: EsportsSpacing.roundedSm,
                    border: Border.all(color: EsportsColors.border),
                  ),
                  child: Text(
                    remainingTimeText,
                    style: EsportsTypography.monoTimer.copyWith(
                      color: EsportsColors.stateWarning,
                      fontSize: 16,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: EsportsSpacing.md),

          // Team Member Check-In Status
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('Tuyển thủ đội đã Check-in:', style: EsportsTypography.bodyMedium),
              Text(
                '$checkedInPlayers / $totalRequiredPlayers Đã sẵn sàng',
                style: EsportsTypography.bodyMedium.copyWith(
                  color: checkedInPlayers == totalRequiredPlayers
                      ? EsportsColors.stateSuccess
                      : EsportsColors.textPrimary,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: EsportsSpacing.roundedFull,
            child: LinearProgressIndicator(
              value: checkedInPlayers / totalRequiredPlayers,
              minHeight: 6,
              backgroundColor: EsportsColors.surfaceZ2,
              valueColor: AlwaysStoppedAnimation<Color>(
                checkedInPlayers == totalRequiredPlayers
                    ? EsportsColors.stateSuccess
                    : EsportsColors.stateWarning,
              ),
            ),
          ),
          const SizedBox(height: EsportsSpacing.lg),

          // Action Button
          SizedBox(
            width: double.infinity,
            child: ElevatedButton.icon(
              onPressed: hasCheckedIn ? null : onCheckInPressed,
              icon: Icon(hasCheckedIn ? Icons.check : Icons.touch_app, size: 20),
              label: Text(
                hasCheckedIn ? 'ĐÃ SẴN SÀNG THI ĐẤU' : 'XÁC NHẬN CHECK-IN NGAY',
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              style: ElevatedButton.styleFrom(
                backgroundColor: hasCheckedIn
                    ? EsportsColors.surfaceZ2
                    : EsportsColors.primaryCyan,
                foregroundColor: hasCheckedIn
                    ? EsportsColors.stateSuccess
                    : EsportsColors.surfaceZ0,
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
