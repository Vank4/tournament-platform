import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../../community/presentation/widgets/report_safety_dialog.dart';

/// Màn hình Đánh Giá Trọng Tài / Điều Hành Giải Đấu (OPR-002: Rate Operator).
/// Ánh xạ Section 35, Screen Registry B trong Dev_Frontend_Work_Package_v2.5.
class RateOperatorScreen extends StatefulWidget {
  final String tournamentId;
  final String tournamentTitle;
  final String operatorId;
  final String operatorName;
  final bool isEligibleParticipant;

  const RateOperatorScreen({
    super.key,
    this.tournamentId = 'tour-genesis-01',
    this.tournamentTitle = 'Genesis Open Championship 2026',
    this.operatorId = 'op-alex-01',
    this.operatorName = 'Trọng tài Hoàng Nam (Alex_Ref)',
    this.isEligibleParticipant = true,
  });

  @override
  State<RateOperatorScreen> createState() => _RateOperatorScreenState();
}

class _RateOperatorScreenState extends State<RateOperatorScreen> {
  int _rating = 5;
  final Set<String> _selectedTags = {'Đúng giờ', 'Phán quyết công tâm'};
  final TextEditingController _commentController = TextEditingController();
  bool _isSubmitting = false;
  bool _hasReviewed = false;

  final List<String> _positiveTags = [
    'Đúng giờ',
    'Phán quyết công tâm',
    'Hỗ trợ kịp thời',
    'Giao tiếp lịch sự',
    'Xử lý tranh chấp nhanh',
  ];

  final List<String> _negativeTags = [
    'Vào phòng muộn',
    'Phản hồi chậm trễ',
    'Giải thích chưa rõ ràng',
    'Thái độ chưa chuyên nghiệp',
  ];

  @override
  void dispose() {
    _commentController.dispose();
    super.dispose();
  }

  void _handleStarTap(int star) {
    if (_hasReviewed) return;
    HapticFeedback.selectionClick();
    setState(() {
      _rating = star;
      _selectedTags.clear();
      if (_rating >= 4) {
        _selectedTags.add('Đúng giờ');
      } else {
        _selectedTags.add('Phản hồi chậm trễ');
      }
    });
  }

  void _toggleTag(String tag) {
    if (_hasReviewed) return;
    HapticFeedback.selectionClick();
    setState(() {
      if (_selectedTags.contains(tag)) {
        _selectedTags.remove(tag);
      } else {
        _selectedTags.add(tag);
      }
    });
  }

  Future<void> _handleSubmitReview() async {
    if (!widget.isEligibleParticipant) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Chỉ tuyển thủ đã hoàn thành thi đấu giải này mới được phép đánh giá Trọng tài!'),
          backgroundColor: EsportsColors.stateDanger,
        ),
      );
      return;
    }

    if (_hasReviewed) return;

    HapticFeedback.heavyImpact();
    setState(() => _isSubmitting = true);
    await Future.delayed(const Duration(milliseconds: 600));

    if (!mounted) return;
    setState(() {
      _isSubmitting = false;
      _hasReviewed = true;
    });

    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Row(
          children: [
            Icon(Icons.check_circle_rounded, color: Colors.white, size: 20),
            SizedBox(width: 10),
            Expanded(
              child: Text('✓ Gửi đánh giá Trọng tài thành công! Hệ thống đã ghi nhận điểm uy tín.'),
            ),
          ],
        ),
        backgroundColor: EsportsColors.stateSuccess,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.surfaceZ0,
      appBar: AppBar(
        title: Text('ĐÁNH GIÁ TRỌNG TÀI (OPR-002)', style: EsportsTypography.titleSmall),
        actions: [
          IconButton(
            icon: const Icon(Icons.flag_outlined, color: EsportsColors.textMuted),
            tooltip: 'Báo cáo sai phạm',
            onPressed: () {
              ReportSafetyDialog.show(
                context,
                targetName: widget.operatorName,
                targetType: 'Trọng tài / Operator',
              );
            },
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: EsportsSpacing.screenPadding,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Thông tin giải đấu & Operator
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: EsportsColors.surfaceZ1,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: EsportsColors.border),
              ),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: EsportsColors.secondaryViolet.withValues(alpha: 0.15),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(Icons.sports_esports_rounded, color: EsportsColors.secondaryViolet, size: 24),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          widget.tournamentTitle,
                          style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.primaryCyan),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          widget.operatorName,
                          style: EsportsTypography.bodyMedium.copyWith(
                            fontWeight: FontWeight.bold,
                            color: Colors.white,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Row(
                          children: [
                            const Icon(Icons.verified, size: 12, color: EsportsColors.primaryCyan),
                            const SizedBox(width: 4),
                            Text(
                              'Trọng tài cấp 2 • 98.5% Độ tin cậy',
                              style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted, fontSize: 10),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            // Invariant Notice Box
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: EsportsColors.surfaceZ2,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: EsportsColors.border),
              ),
              child: Row(
                children: [
                  const Icon(Icons.info_outline_rounded, size: 16, color: EsportsColors.textMuted),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'Bất biến FSL-06 & §19: Tuyển thủ đã hoàn thành giải được đánh giá 1 lần duy nhất để chống lạm dụng & dìm uy tín.',
                      style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textSecondary, fontSize: 10),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            // Chọn số sao
            Center(
              child: Column(
                children: [
                  Text(
                    'MỨC ĐỘ HÀI LÒNG CỦA BẠN',
                    style: EsportsTypography.labelSmall.copyWith(
                      color: EsportsColors.textMuted,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: List.generate(5, (index) {
                      final star = index + 1;
                      final isFilled = star <= _rating;

                      return Semantics(
                        button: true,
                        label: 'Đánh giá $star sao',
                        child: InkWell(
                          onTap: () => _handleStarTap(star),
                          borderRadius: BorderRadius.circular(20),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                            child: Icon(
                              isFilled ? Icons.star_rounded : Icons.star_outline_rounded,
                              size: 38,
                              color: isFilled ? EsportsColors.goldWinner : EsportsColors.textDisabled,
                            ),
                          ),
                        ),
                      );
                    }),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    _getRatingLabel(),
                    style: EsportsTypography.bodyMedium.copyWith(
                      color: _rating >= 4 ? EsportsColors.goldWinner : EsportsColors.stateWarning,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),

            // Tag tiêu chí phản hồi
            Text(
              'TIÊU CHÍ ĐÁNH GIÁ (CHỌN NHIỀU)',
              style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: (_rating >= 3 ? _positiveTags : _negativeTags).map((tag) {
                final isSelected = _selectedTags.contains(tag);

                return FilterChip(
                  label: Text(tag),
                  selected: isSelected,
                  onSelected: _hasReviewed ? null : (_) => _toggleTag(tag),
                  backgroundColor: EsportsColors.surfaceZ1,
                  selectedColor: EsportsColors.primaryCyan.withValues(alpha: 0.25),
                  labelStyle: EsportsTypography.labelSmall.copyWith(
                    color: isSelected ? EsportsColors.primaryCyan : EsportsColors.textSecondary,
                    fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
                  ),
                  side: BorderSide(
                    color: isSelected ? EsportsColors.primaryCyan : EsportsColors.border,
                  ),
                );
              }).toList(),
            ),
            const SizedBox(height: 20),

            // Ý kiến đóng góp bổ sung
            Text(
              'NHẬN XÉT CHI TIẾT (TÙY CHỌN)',
              style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _commentController,
              maxLines: 3,
              maxLength: 250,
              enabled: !_hasReviewed,
              style: const TextStyle(color: Colors.white, fontSize: 13),
              decoration: InputDecoration(
                hintText: 'Nhập cảm nhận của bạn về sự hỗ trợ của Trọng tài trong giải đấu...',
                hintStyle: TextStyle(color: EsportsColors.textDisabled),
                filled: true,
                fillColor: EsportsColors.surfaceZ1,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(10),
                  borderSide: const BorderSide(color: EsportsColors.border),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(10),
                  borderSide: const BorderSide(color: EsportsColors.primaryCyan),
                ),
              ),
            ),

            const SizedBox(height: 24),

            // Submit Button
            SizedBox(
              width: double.infinity,
              height: 48,
              child: ElevatedButton(
                onPressed: (_isSubmitting || _hasReviewed) ? null : _handleSubmitReview,
                style: ElevatedButton.styleFrom(
                  backgroundColor: EsportsColors.primaryCyan,
                  foregroundColor: Colors.black,
                  disabledBackgroundColor: EsportsColors.surfaceZ2,
                  disabledForegroundColor: EsportsColors.textDisabled,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                ),
                child: _isSubmitting
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(strokeWidth: 2, valueColor: AlwaysStoppedAnimation(Colors.black)),
                      )
                    : Text(
                        _hasReviewed ? '✓ BẠN ĐÃ ĐÁNH GIÁ GIẢI ĐẤU NÀY' : 'GỬI ĐÁNH GIÁ CHÍNH THỨC',
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
              ),
            ),
            const SizedBox(height: 20),
          ],
        ),
      ),
    );
  }

  String _getRatingLabel() {
    switch (_rating) {
      case 5:
        return '5 Sao • Xuất sắc, tác phong chuẩn Esports';
      case 4:
        return '4 Sao • Tốt, hỗ trợ nhiệt tình';
      case 3:
        return '3 Sao • Đạt yêu cầu cơ bản';
      case 2:
        return '2 Sao • Phản hồi chậm, chưa hài lòng';
      case 1:
        return '1 Sao • Kém, cần cải thiện nghiệp vụ';
      default:
        return '';
    }
  }
}
