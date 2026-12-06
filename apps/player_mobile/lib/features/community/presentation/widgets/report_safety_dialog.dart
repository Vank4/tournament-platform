import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../../domain/community_model.dart';

/// Modal Hộp Thoại Báo Cáo Vi Phạm An Toàn (SAFE-001).
/// Ánh xạ Section 19 trong Dev_Frontend_Work_Package_v2.5.
class ReportSafetyDialog extends StatefulWidget {
  final String targetName;
  final String targetType; // 'Người dùng' | 'Chiến đội' | 'Bài đăng'

  const ReportSafetyDialog({
    super.key,
    required this.targetName,
    this.targetType = 'Người dùng',
  });

  static Future<void> show(BuildContext context, {required String targetName, String targetType = 'Người dùng'}) {
    return showDialog(
      context: context,
      builder: (ctx) => ReportSafetyDialog(targetName: targetName, targetType: targetType),
    );
  }

  @override
  State<ReportSafetyDialog> createState() => _ReportSafetyDialogState();
}

class _ReportSafetyDialogState extends State<ReportSafetyDialog> {
  ReportViolationReason _selectedReason = ReportViolationReason.toxicLanguage;
  final TextEditingController _detailController = TextEditingController();
  bool _isSubmitting = false;

  @override
  void dispose() {
    _detailController.dispose();
    super.dispose();
  }

  Future<void> _handleSubmitReport() async {
    setState(() => _isSubmitting = true);
    await Future.delayed(const Duration(milliseconds: 600));

    if (!mounted) return;

    Navigator.pop(context);
    HapticFeedback.heavyImpact();

    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Row(
          children: [
            Icon(Icons.shield_rounded, color: Colors.white),
            SizedBox(width: 10),
            Expanded(
              child: Text('✓ Đã ghi nhận báo cáo an toàn. Ban Kiểm Duyệt sẽ thẩm định hồ sơ theo quy trình.'),
            ),
          ],
        ),
        backgroundColor: EsportsColors.statusSuccess,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      backgroundColor: EsportsColors.bgElevated,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: EsportsColors.strokeSubtle),
      ),
      title: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(
              color: EsportsColors.statusDanger.withValues(alpha: 0.15),
              shape: BoxShape.circle,
            ),
            child: const Icon(Icons.flag_rounded, color: EsportsColors.statusDanger, size: 20),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              'BÁO CÁO VI PHẠM AN TOÀN',
              style: EsportsTypography.titleSmall.copyWith(
                fontWeight: FontWeight.bold,
                color: Colors.white,
              ),
            ),
          ),
        ],
      ),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Đối tượng bị báo cáo
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: EsportsColors.bgSurface,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: EsportsColors.strokeSubtle),
              ),
              child: Row(
                children: [
                  Text(
                    '${widget.targetType}: ',
                    style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted),
                  ),
                  Text(
                    widget.targetName,
                    style: EsportsTypography.bodyMedium.copyWith(
                      fontWeight: FontWeight.bold,
                      color: EsportsColors.accentPrimary,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Chọn lý do
            Text(
              'LÝ DO VI PHẠM (CHỌN 1)',
              style: EsportsTypography.labelSmall.copyWith(
                color: EsportsColors.textMuted,
                fontWeight: FontWeight.bold,
                fontSize: 10,
              ),
            ),
            const SizedBox(height: 6),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              decoration: BoxDecoration(
                color: EsportsColors.bgSurface,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: EsportsColors.strokeSubtle),
              ),
              child: DropdownButtonHideUnderline(
                child: DropdownButton<ReportViolationReason>(
                  value: _selectedReason,
                  isExpanded: true,
                  dropdownColor: EsportsColors.bgElevated,
                  style: EsportsTypography.bodySmall.copyWith(color: Colors.white),
                  items: ReportViolationReason.values.map((reason) {
                    return DropdownMenuItem(
                      value: reason,
                      child: Text(reason.label),
                    );
                  }).toList(),
                  onChanged: (val) {
                    if (val != null) setState(() => _selectedReason = val);
                  },
                ),
              ),
            ),
            const SizedBox(height: 14),

            // Mô tả chi tiết
            Text(
              'MÔ TẢ CHI TIẾT BẰNG CHỨNG (TÙY CHỌN)',
              style: EsportsTypography.labelSmall.copyWith(
                color: EsportsColors.textMuted,
                fontWeight: FontWeight.bold,
                fontSize: 10,
              ),
            ),
            const SizedBox(height: 6),
            TextField(
              controller: _detailController,
              maxLines: 3,
              style: EsportsTypography.bodySmall.copyWith(color: Colors.white),
              decoration: InputDecoration(
                hintText: 'Nhập thông tin vi phạm, thời điểm xảy ra...',
                hintStyle: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textDisabled),
                filled: true,
                fillColor: EsportsColors.bgSurface,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(8),
                  borderSide: const BorderSide(color: EsportsColors.strokeSubtle),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(8),
                  borderSide: const BorderSide(color: EsportsColors.accentPrimary),
                ),
              ),
            ),
            const SizedBox(height: 12),

            // Bất biến an toàn Dev §19
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: EsportsColors.accentPrimary.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(6),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(Icons.info_outline_rounded, size: 14, color: EsportsColors.accentPrimary),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      'Lưu ý: Báo cáo an toàn mạng xã hội tuyệt đối KHÔNG làm gián đoạn kênh lệnh thi đấu giải chính thức (Spec §19).',
                      style: EsportsTypography.labelSmall.copyWith(
                        color: EsportsColors.textSecondary,
                        fontSize: 10,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('HỦY BỎ', style: TextStyle(color: EsportsColors.textMuted)),
        ),
        ElevatedButton(
          onPressed: _isSubmitting ? null : _handleSubmitReport,
          style: ElevatedButton.styleFrom(
            backgroundColor: EsportsColors.statusDanger,
            foregroundColor: Colors.white,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
          ),
          child: _isSubmitting
              ? const SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2, valueColor: AlwaysStoppedAnimation(Colors.white)),
                )
              : const Text('GỬI BÁO CÁO', style: TextStyle(fontWeight: FontWeight.bold)),
        ),
      ],
    );
  }
}
