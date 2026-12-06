import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';
import 'esports_badge.dart';
import 'esports_shimmer.dart';

enum ResultSubmissionStatus {
  pending,      // Chờ nhập điểm
  provisional,  // Hai bên khớp điểm, đang đếm ngược dispute window
  conflict,     // Lệch điểm, đang tranh chấp
  finalized,    // Đã chốt chính thức
}

/// Thẻ hiển thị và xác nhận kết quả trận đấu (MATCH-002 & MATCH-003).
/// Hỗ trợ đếm ngược cửa sổ khiếu nại (Dispute Window Progress Bar) và đối soát OCR.
class ResultSubmissionCard extends StatelessWidget {
  final ResultSubmissionStatus status;
  final String myClaimedScore;
  final String opponentClaimedScore;
  final String? disputeCountdownText; // Ví dụ: "14:59"
  final double disputeProgress; // Giá trị từ 1.0 (mới nộp) về 0.0 (hết giờ)
  final String? uploadedScreenshotName;
  final double? ocrConfidenceScore; // Ví dụ: 98.4%
  final bool isSubmitting;
  final VoidCallback? onSubmitScore;
  final VoidCallback? onReportDispute;
  final VoidCallback? onViewScreenshot;

  const ResultSubmissionCard({
    super.key,
    this.status = ResultSubmissionStatus.pending,
    required this.myClaimedScore,
    required this.opponentClaimedScore,
    this.disputeCountdownText,
    this.disputeProgress = 0.85,
    this.uploadedScreenshotName = 'victory_screenshot_r16_01.png',
    this.ocrConfidenceScore = 98.4,
    this.isSubmitting = false,
    this.onSubmitScore,
    this.onReportDispute,
    this.onViewScreenshot,
  });

  @override
  Widget build(BuildContext context) {
    final isPulseActive = status == ResultSubmissionStatus.conflict || status == ResultSubmissionStatus.provisional;
    final pulseColor = status == ResultSubmissionStatus.conflict
        ? EsportsColors.stateDanger
        : EsportsColors.stateProvisional;

    final cardContent = Container(
      margin: const EdgeInsets.symmetric(vertical: EsportsSpacing.sm),
      padding: EsportsSpacing.cardPadding,
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: EsportsSpacing.roundedLg,
        border: Border.all(color: _borderColor, width: 1.5),
        boxShadow: [
          if (status == ResultSubmissionStatus.provisional)
            BoxShadow(
              color: EsportsColors.stateProvisional.withValues(alpha: 0.15),
              blurRadius: 16,
              spreadRadius: 1,
            ),
          if (status == ResultSubmissionStatus.conflict)
            BoxShadow(
              color: EsportsColors.stateDanger.withValues(alpha: 0.2),
              blurRadius: 16,
              spreadRadius: 1,
            ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header Status
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  const Icon(Icons.sports_esports, color: EsportsColors.accentPrimary, size: 20),
                  const SizedBox(width: 8),
                  Text('KẾT QUẢ TRẬN ĐẤU (MATCH-002/003)', style: EsportsTypography.titleMedium),
                ],
              ),
              _buildBadge(),
            ],
          ),
          const SizedBox(height: EsportsSpacing.md),

          // Provisional Countdown Alert & Dynamic Progress Bar
          if (status == ResultSubmissionStatus.provisional && disputeCountdownText != null) ...[
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: EsportsColors.surfaceZ0,
                borderRadius: EsportsSpacing.roundedMd,
                border: Border.all(color: EsportsColors.stateProvisional.withValues(alpha: 0.5)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          const Icon(Icons.hourglass_top, color: EsportsColors.stateProvisional, size: 20),
                          const SizedBox(width: 8),
                          Text(
                            'CỬA SỔ KHIẾU NẠI (DISPUTE WINDOW):',
                            style: EsportsTypography.labelSmall.copyWith(
                              color: EsportsColors.textSecondary,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ],
                      ),
                      Text(
                        disputeCountdownText!,
                        style: EsportsTypography.monoTimer.copyWith(
                          fontSize: 18,
                          color: _disputeTimerColor,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),

                  // Thanh tiến trình đếm ngược thời gian thực
                  ClipRRect(
                    borderRadius: BorderRadius.circular(999),
                    child: LinearProgressIndicator(
                      value: disputeProgress.clamp(0.0, 1.0),
                      minHeight: 6,
                      backgroundColor: EsportsColors.strokeSubtle,
                      valueColor: AlwaysStoppedAnimation<Color>(_disputeTimerColor),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Hai đội trưởng đã khớp tỉ số! Kết quả sẽ tự động chốt FINAL sau khi hết đếm ngược nếu không có khiếu nại.',
                    style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textMuted),
                  ),
                ],
              ),
            ),
            const SizedBox(height: EsportsSpacing.md),
          ],

          // Conflict Alert
          if (status == ResultSubmissionStatus.conflict) ...[
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: EsportsColors.stateDanger.withValues(alpha: 0.12),
                borderRadius: EsportsSpacing.roundedMd,
                border: Border.all(color: EsportsColors.stateDanger),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.warning, color: EsportsColors.stateDanger, size: 22),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'XUNG ĐỘT KẾT QUẢ (DISPUTED)',
                          style: EsportsTypography.labelMedium.copyWith(
                            color: EsportsColors.stateDanger,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Tỉ số khai báo giữa 2 bên không khớp. Trận đấu đã được chuyển tới Operator Tuấn Minh (Lv.4) để đối chiếu ảnh chụp màn hình và nhật ký trận đấu.',
                    style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textPrimary),
                  ),
                ],
              ),
            ),
            const SizedBox(height: EsportsSpacing.md),
          ],

          // Comparison Grid
          Container(
            padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 16),
            decoration: BoxDecoration(
              color: EsportsColors.surfaceZ0,
              borderRadius: EsportsSpacing.roundedMd,
              border: Border.all(color: EsportsColors.strokeSubtle),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                _buildScoreTile('ĐỘI BẠN KHAI BÁO', myClaimedScore, isWinner: myClaimedScore == '2'),
                Container(width: 1, height: 42, color: EsportsColors.strokeSubtle),
                _buildScoreTile('ĐỐI THỦ KHAI BÁO', opponentClaimedScore, isWinner: opponentClaimedScore == '2'),
              ],
            ),
          ),
          const SizedBox(height: EsportsSpacing.md),

          // OCR & Evidence Badge
          if (uploadedScreenshotName != null) ...[
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: EsportsColors.surfaceZ0,
                borderRadius: EsportsSpacing.roundedSm,
                border: Border.all(color: EsportsColors.statusSuccess.withValues(alpha: 0.4)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.verified_outlined, color: EsportsColors.statusSuccess, size: 20),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '✓ Đã gửi vào Official Match Thread (Private)',
                          style: EsportsTypography.labelSmall.copyWith(
                            color: EsportsColors.statusSuccess,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Bằng chứng: $uploadedScreenshotName • SHA-256: 7f4a... (Signed URL)',
                          style: EsportsTypography.caption.copyWith(
                            color: EsportsColors.textSecondary,
                            fontSize: 10,
                          ),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                  if (onViewScreenshot != null)
                    InkWell(
                      onTap: onViewScreenshot,
                      child: Text(
                        'Xem ảnh',
                        style: EsportsTypography.labelSmall.copyWith(
                          color: EsportsColors.accentPrimary,
                          decoration: TextDecoration.underline,
                        ),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: EsportsSpacing.md),
          ],

          // Actions
          if (status == ResultSubmissionStatus.pending) ...[
            EsportsLoadingButton(
              label: 'CHỤP KẾT QUẢ (MATCH COMPANION)',
              icon: Icons.camera_alt_outlined,
              isLoading: isSubmitting,
              onPressed: onSubmitScore,
              width: double.infinity,
              height: 48,
            ),
            const SizedBox(height: 6),
            Center(
              child: TextButton.icon(
                onPressed: onSubmitScore,
                icon: const Icon(Icons.file_upload_outlined, size: 14, color: EsportsColors.textMuted),
                label: Text(
                  'Tải ảnh thủ công (fallback khi không có overlay)',
                  style: EsportsTypography.caption.copyWith(color: EsportsColors.textMuted, fontSize: 11),
                ),
              ),
            ),
          ] else if (status == ResultSubmissionStatus.provisional) ...[
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: onReportDispute,
                    icon: const Icon(Icons.report_problem, size: 18),
                    label: const Text('KHIẾU NẠI KẾT QUẢ'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: EsportsColors.stateDanger,
                      side: const BorderSide(color: EsportsColors.stateDanger),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );

    if (isPulseActive) {
      return EsportsPulseGlow(
        glowColor: pulseColor,
        minOpacity: 0.15,
        maxOpacity: 0.45,
        duration: const Duration(milliseconds: 1400),
        child: cardContent,
      );
    }

    return cardContent;
  }

  Color get _borderColor {
    switch (status) {
      case ResultSubmissionStatus.pending:
        return EsportsColors.strokeSubtle;
      case ResultSubmissionStatus.provisional:
        return EsportsColors.stateProvisional;
      case ResultSubmissionStatus.conflict:
        return EsportsColors.stateDanger;
      case ResultSubmissionStatus.finalized:
        return EsportsColors.stateSuccess;
    }
  }

  Color get _disputeTimerColor {
    if (disputeProgress < 0.2) return EsportsColors.statusDanger;
    if (disputeProgress < 0.5) return EsportsColors.statusWarning;
    return EsportsColors.stateProvisional;
  }

  Widget _buildBadge() {
    switch (status) {
      case ResultSubmissionStatus.pending:
        return const EsportsBadge(label: 'CHỜ BÁO ĐIỂM', variant: EsportsBadgeVariant.open);
      case ResultSubmissionStatus.provisional:
        return const EsportsBadge(label: 'PROVISIONAL', variant: EsportsBadgeVariant.provisional);
      case ResultSubmissionStatus.conflict:
        return const EsportsBadge(label: 'TRANH CHẤP', variant: EsportsBadgeVariant.danger);
      case ResultSubmissionStatus.finalized:
        return const EsportsBadge(label: 'ĐÃ CHỐT FINAL', variant: EsportsBadgeVariant.ready);
    }
  }

  Widget _buildScoreTile(String label, String score, {bool isWinner = false}) {
    return Column(
      children: [
        Text(label, style: EsportsTypography.caption),
        const SizedBox(height: 4),
        Text(
          score,
          style: EsportsTypography.monoScore.copyWith(
            fontSize: 26,
            color: isWinner ? EsportsColors.rank1Gold : EsportsColors.textPrimary,
          ),
        ),
      ],
    );
  }
}
