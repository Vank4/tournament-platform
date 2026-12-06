import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';

/// Hộp thoại xác nhận snapshot điều lệ giải và cam kết cọc giữ chỗ ParticipationHold.
/// Ánh xạ Section 2.5, 8 & 10 trong Tournament_Platform_System_Specification_v2.2.
class RuleTermsDialog extends StatefulWidget {
  final String tournamentTitle;
  final int entryFeeV;
  final VoidCallback onAccept;

  const RuleTermsDialog({
    super.key,
    required this.tournamentTitle,
    required this.entryFeeV,
    required this.onAccept,
  });

  static Future<bool?> show(
    BuildContext context, {
    required String tournamentTitle,
    required int entryFeeV,
  }) {
    return showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (context) => RuleTermsDialog(
        tournamentTitle: tournamentTitle,
        entryFeeV: entryFeeV,
        onAccept: () => Navigator.of(context).pop(true),
      ),
    );
  }

  @override
  State<RuleTermsDialog> createState() => _RuleTermsDialogState();
}

class _RuleTermsDialogState extends State<RuleTermsDialog> {
  bool _isTermsChecked = false;
  bool _isCodeOfConductChecked = false;

  bool get _canProceed => _isTermsChecked && _isCodeOfConductChecked;

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: EsportsColors.bgElevated,
      shape: RoundedRectangleBorder(
        borderRadius: EsportsSpacing.roundedXl,
        side: const BorderSide(color: EsportsColors.strokeSubtle, width: 1.5),
      ),
      insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
      child: Padding(
        padding: const EdgeInsets.all(EsportsSpacing.lg),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Header
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: EsportsColors.accentPrimary.withValues(alpha: 0.15),
                    borderRadius: EsportsSpacing.roundedSm,
                  ),
                  child: const Icon(
                    Icons.gavel_rounded,
                    color: EsportsColors.accentPrimary,
                    size: 22,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'ĐIỀU LỆ & CAM KẾT THI ĐẤU',
                        style: EsportsTypography.titleSmall.copyWith(
                          color: EsportsColors.accentPrimary,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      Text(
                        widget.tournamentTitle,
                        style: EsportsTypography.labelMedium.copyWith(
                          color: EsportsColors.textPrimary,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: EsportsSpacing.md),
            const Divider(color: EsportsColors.strokeSubtle),
            const SizedBox(height: EsportsSpacing.sm),

            // Policy Highlights
            Text(
              'Các cam kết bất biến (Invariants v2.2):',
              style: EsportsTypography.labelLarge.copyWith(
                fontWeight: FontWeight.bold,
                color: EsportsColors.textPrimary,
              ),
            ),
            const SizedBox(height: EsportsSpacing.sm),

            _buildPolicyItem(
              icon: Icons.lock_clock,
              title: 'Cọc giữ chỗ ParticipationHold (${widget.entryFeeV} V)',
              description:
                  'Tiền chuyển từ AVAILABLE sang HELD. Được hoàn trả 100% nếu hủy trước mốc T-3h hoặc giải bị hủy.',
            ),
            const SizedBox(height: EsportsSpacing.sm),

            _buildPolicyItem(
              icon: Icons.timer,
              title: 'Mốc khóa T-3h (Hard Lock)',
              description:
                  'Sau T-3h, đội hình khóa bất biến. Không được rời đội hoặc chuyển đội. Thiếu người hoặc no-show sẽ mất cọc.',
            ),
            const SizedBox(height: EsportsSpacing.sm),

            _buildPolicyItem(
              icon: Icons.how_to_reg,
              title: 'Điểm danh cá nhân (Check-in T-30m)',
              description:
                  'Mỗi thành viên phải tự điểm danh trên máy cá nhân trước giờ đấu. Captain không thể điểm danh hộ.',
            ),
            const SizedBox(height: EsportsSpacing.md),

            // Checkbox 1
            CheckboxListTile(
              value: _isTermsChecked,
              onChanged: (val) => setState(() => _isTermsChecked = val ?? false),
              activeColor: EsportsColors.accentPrimary,
              checkColor: EsportsColors.bgCanvas,
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              title: Text(
                'Tôi đồng ý với snapshot Điều lệ & Chính sách phí cọc của giải đấu này.',
                style: EsportsTypography.bodySmall.copyWith(
                  color: EsportsColors.textSecondary,
                ),
              ),
            ),

            // Checkbox 2
            CheckboxListTile(
              value: _isCodeOfConductChecked,
              onChanged: (val) => setState(() => _isCodeOfConductChecked = val ?? false),
              activeColor: EsportsColors.accentPrimary,
              checkColor: EsportsColors.bgCanvas,
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              title: Text(
                'Tôi cam kết tuân thủ Quy tắc ứng xử (Player Code of Conduct), không gian lận, không bỏ giải.',
                style: EsportsTypography.bodySmall.copyWith(
                  color: EsportsColors.textSecondary,
                ),
              ),
            ),
            const SizedBox(height: EsportsSpacing.lg),

            // Buttons
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.of(context).pop(false),
                    style: OutlinedButton.styleFrom(
                      side: const BorderSide(color: EsportsColors.strokeSubtle),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                    child: Text(
                      'HỦY BỎ',
                      style: EsportsTypography.labelMedium.copyWith(
                        color: EsportsColors.textSecondary,
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: EsportsSpacing.md),
                Expanded(
                  flex: 2,
                  child: ElevatedButton(
                    onPressed: _canProceed ? widget.onAccept : null,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: EsportsColors.accentPrimary,
                      foregroundColor: EsportsColors.bgCanvas,
                      disabledBackgroundColor: EsportsColors.textDisabled.withValues(alpha: 0.3),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                    child: Text(
                      'XÁC NHẬN & GIỮ CỌC',
                      style: EsportsTypography.labelMedium.copyWith(
                        fontWeight: FontWeight.bold,
                        color: _canProceed ? EsportsColors.bgCanvas : EsportsColors.textMuted,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildPolicyItem({
    required IconData icon,
    required String title,
    required String description,
  }) {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        borderRadius: EsportsSpacing.roundedSm,
        border: Border.all(color: EsportsColors.strokeSubtle.withValues(alpha: 0.6)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: EsportsColors.accentPrimary, size: 18),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: EsportsTypography.labelMedium.copyWith(
                    fontWeight: FontWeight.bold,
                    color: EsportsColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  description,
                  style: EsportsTypography.bodySmall.copyWith(
                    color: EsportsColors.textMuted,
                    fontSize: 11,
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
