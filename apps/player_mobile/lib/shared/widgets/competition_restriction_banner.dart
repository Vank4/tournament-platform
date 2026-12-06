import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';

/// Banner cảnh báo hạn chế tham gia giải đấu do vi phạm No-show (Spec v2.5 §16.3 & §9.4).
/// Hiển thị khi người dùng có nghĩa vụ phạt chưa thanh toán (PenaltyObligation).
class CompetitionRestrictionBanner extends StatefulWidget {
  final String reason;
  final String tournamentTitle;
  final int remainingPenaltyV;
  final int totalLiabilityV;
  final int forfeitedFeeV;
  final int additionalPenaltyV;
  final String? deadlineStr;
  final VoidCallback? onPay;
  final VoidCallback? onAppeal;
  final bool isCompact;

  const CompetitionRestrictionBanner({
    super.key,
    this.reason = 'VI PHẠM NO-SHOW (VẮNG MẶT TRẬN ĐẤU)',
    this.tournamentTitle = 'Liên Quân S1 • Vòng Tứ Kết QF-04',
    this.remainingPenaltyV = 40,
    this.totalLiabilityV = 50,
    this.forfeitedFeeV = 10,
    this.additionalPenaltyV = 40,
    this.deadlineStr = 'Hạn chót: 23:59 hôm nay',
    this.onPay,
    this.onAppeal,
    this.isCompact = false,
  });

  @override
  State<CompetitionRestrictionBanner> createState() => _CompetitionRestrictionBannerState();
}

class _CompetitionRestrictionBannerState extends State<CompetitionRestrictionBanner> {
  bool _isExpanded = false;

  @override
  Widget build(BuildContext context) {
    if (widget.isCompact) {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
          color: EsportsColors.stateDanger.withValues(alpha: 0.12),
          borderRadius: EsportsSpacing.roundedMd,
          border: Border.all(color: EsportsColors.stateDanger.withValues(alpha: 0.5)),
        ),
        child: Row(
          children: [
            const Icon(Icons.gavel_rounded, color: EsportsColors.stateDanger, size: 20),
            const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    'TÀI KHOẢN ĐANG BỊ HẠN CHẾ (RESTRICTED)',
                    style: EsportsTypography.labelSmall.copyWith(
                      color: EsportsColors.stateDanger,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  Text(
                    'Còn nợ ${widget.remainingPenaltyV} V phạt no-show • Cần thanh toán để mở khóa tạo/vào đội.',
                    style: EsportsTypography.caption.copyWith(color: EsportsColors.textSecondary, fontSize: 11),
                  ),
                ],
              ),
            ),
            if (widget.onPay != null)
              TextButton(
                onPressed: widget.onPay,
                style: TextButton.styleFrom(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  minimumSize: Size.zero,
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
                child: Text(
                  'NỘP PHẠT',
                  style: EsportsTypography.labelSmall.copyWith(
                    color: EsportsColors.primaryCyan,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
          ],
        ),
      );
    }

    return Container(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            EsportsColors.stateDanger.withValues(alpha: 0.18),
            EsportsColors.surfaceZ1,
          ],
        ),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: EsportsColors.stateDanger.withValues(alpha: 0.5)),
        boxShadow: [
          BoxShadow(
            color: EsportsColors.stateDanger.withValues(alpha: 0.15),
            blurRadius: 16,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header Bar
          Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: EsportsColors.stateDanger.withValues(alpha: 0.2),
                    shape: BoxShape.circle,
                    border: Border.all(color: EsportsColors.stateDanger),
                  ),
                  child: const Icon(Icons.gavel_rounded, color: EsportsColors.stateDanger, size: 22),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                            decoration: BoxDecoration(
                              color: EsportsColors.stateDanger,
                              borderRadius: BorderRadius.circular(4),
                            ),
                            child: Text(
                              'HẠN CHẾ THAM GIA GIẢI',
                              style: EsportsTypography.caption.copyWith(
                                color: Colors.white,
                                fontWeight: FontWeight.bold,
                                fontSize: 10,
                              ),
                            ),
                          ),
                          const SizedBox(width: 6),
                          Text(
                            'v2.5 §16.3',
                            style: EsportsTypography.monoCode.copyWith(
                              color: EsportsColors.textMuted,
                              fontSize: 10,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        widget.reason,
                        style: EsportsTypography.titleSmall.copyWith(
                          color: Colors.white,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'Giải: ${widget.tournamentTitle}',
                        style: EsportsTypography.caption.copyWith(
                          color: EsportsColors.textSecondary,
                          fontSize: 11,
                        ),
                      ),
                    ],
                  ),
                ),
                // Số tiền phạt còn lại
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      'CÒN NỢ',
                      style: EsportsTypography.caption.copyWith(
                        color: EsportsColors.textMuted,
                        fontSize: 10,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    Text(
                      '${widget.remainingPenaltyV} V',
                      style: EsportsTypography.numericMedium.copyWith(
                        color: EsportsColors.stateDanger,
                        fontWeight: FontWeight.w900,
                        fontSize: 18,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          // Divider
          Container(
            height: 1,
            color: EsportsColors.strokeSubtle,
          ),

          // Consequence Notice
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            child: Row(
              children: [
                const Icon(Icons.lock_outline_rounded, color: EsportsColors.stateWarning, size: 16),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    'Quyền tạo đội và vào giải mới bị tạm khóa cho đến khi hoàn tất nghĩa vụ nộp phạt.',
                    style: EsportsTypography.caption.copyWith(
                      color: EsportsColors.stateWarning,
                      fontSize: 11,
                    ),
                  ),
                ),
                InkWell(
                  onTap: () => setState(() => _isExpanded = !_isExpanded),
                  borderRadius: BorderRadius.circular(4),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    child: Row(
                      children: [
                        Text(
                          _isExpanded ? 'Thu gọn' : 'Chi tiết',
                          style: EsportsTypography.caption.copyWith(
                            color: EsportsColors.primaryCyan,
                            fontSize: 11,
                          ),
                        ),
                        Icon(
                          _isExpanded ? Icons.keyboard_arrow_up : Icons.keyboard_arrow_down,
                          color: EsportsColors.primaryCyan,
                          size: 16,
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),

          // Expandable Breakdown
          if (_isExpanded)
            Container(
              margin: const EdgeInsets.fromLTRB(14, 0, 14, 10),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: EsportsColors.bgCanvas,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: EsportsColors.strokeSubtle),
              ),
              child: Column(
                children: [
                  _buildDetailRow('Cọc cá nhân đã bị tịch thu:', '-${widget.forfeitedFeeV} V', EsportsColors.textMuted),
                  const SizedBox(height: 6),
                  _buildDetailRow('Phạt bổ sung vi phạm no-show:', '-${widget.additionalPenaltyV} V', EsportsColors.stateDanger),
                  const SizedBox(height: 6),
                  _buildDetailRow('Tổng nghĩa vụ bồi hoàn (Total Liability):', '${widget.totalLiabilityV} V', EsportsColors.goldWinner, isBold: true),
                  if (widget.deadlineStr != null) ...[
                    const SizedBox(height: 8),
                    Container(height: 1, color: EsportsColors.strokeSubtle),
                    const SizedBox(height: 8),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text('Thời hạn thanh toán:', style: EsportsTypography.caption.copyWith(fontSize: 11)),
                        Text(
                          widget.deadlineStr!,
                          style: EsportsTypography.monoCode.copyWith(
                            color: EsportsColors.stateWarning,
                            fontSize: 11,
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),

          // Action Buttons
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
            child: Row(
              children: [
                if (widget.onAppeal != null) ...[
                  Expanded(
                    flex: 4,
                    child: OutlinedButton.icon(
                      icon: const Icon(Icons.balance_rounded, size: 16, color: EsportsColors.goldWinner),
                      label: Text(
                        'KHÁNG CÁO',
                        style: EsportsTypography.labelSmall.copyWith(
                          color: EsportsColors.goldWinner,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      style: OutlinedButton.styleFrom(
                        side: const BorderSide(color: EsportsColors.goldWinner),
                        padding: const EdgeInsets.symmetric(vertical: 10),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                      ),
                      onPressed: widget.onAppeal,
                    ),
                  ),
                  const SizedBox(width: 10),
                ],
                if (widget.onPay != null)
                  Expanded(
                    flex: 6,
                    child: ElevatedButton.icon(
                      icon: const Icon(Icons.payment_rounded, size: 16, color: Colors.white),
                      label: Text(
                        'NỘP PHẠT (${widget.remainingPenaltyV} V)',
                        style: EsportsTypography.labelSmall.copyWith(
                          color: Colors.white,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: EsportsColors.stateDanger,
                        padding: const EdgeInsets.symmetric(vertical: 10),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                      ),
                      onPressed: widget.onPay,
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDetailRow(String label, String value, Color color, {bool isBold = false}) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          label,
          style: EsportsTypography.caption.copyWith(
            color: EsportsColors.textSecondary,
            fontSize: 11,
          ),
        ),
        Text(
          value,
          style: EsportsTypography.monoCode.copyWith(
            color: color,
            fontWeight: isBold ? FontWeight.bold : FontWeight.normal,
            fontSize: 12,
          ),
        ),
      ],
    );
  }
}
