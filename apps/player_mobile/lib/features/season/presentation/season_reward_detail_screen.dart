import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';

/// Màn hình Chi Tiết Quỹ Thưởng Cuối Mùa & Cổng Tuân Thủ Pháp Chế (SEASON-REWARD-001).
/// Ánh xạ Section 17.1, 22 & Appendix B trong Dev_Frontend_Work_Package_v2.5 & System Spec v2.5 §22.
class SeasonRewardDetailScreen extends StatefulWidget {
  final bool isFinalized;
  final bool isUnderage;
  final bool isKycVerified;

  const SeasonRewardDetailScreen({
    super.key,
    this.isFinalized = false,
    this.isUnderage = false,
    this.isKycVerified = true,
  });

  @override
  State<SeasonRewardDetailScreen> createState() => _SeasonRewardDetailScreenState();
}

class _SeasonRewardDetailScreenState extends State<SeasonRewardDetailScreen> {
  late bool _isUnderage;
  late bool _isKycVerified;
  final bool _isTaxDeclared = true;

  @override
  void initState() {
    super.initState();
    _isUnderage = widget.isUnderage;
    _isKycVerified = widget.isKycVerified;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.bgCanvas,
      appBar: AppBar(
        title: Text('QUỸ THƯỞNG & TUÂN THỦ MÙA GIẢI', style: EsportsTypography.titleMedium),
        elevation: 0,
      ),
      body: SingleChildScrollView(
        padding: EsportsSpacing.screenPadding,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // 1. Estimated vs Finalized Banner (Dev §17.1, §22.1)
            _buildPoolHeroCard(),
            const SizedBox(height: EsportsSpacing.lg),

            // 2. Personal Compliance & Age Gate Checklist (Spec §22, §44)
            _buildComplianceChecklistCard(),
            const SizedBox(height: EsportsSpacing.lg),

            // 3. 20% Net Platform Revenue Breakdown Table (Spec §22.1)
            _buildRevenueBreakdownCard(),
            const SizedBox(height: EsportsSpacing.lg),

            // 4. Allocation Hierarchy: 50% - 30% - 20%
            _buildRankAllocationCard(),
            const SizedBox(height: EsportsSpacing.lg),

            // 5. Legal & Regulatory Framework Notes
            _buildLegalReferenceCard(),
            const SizedBox(height: EsportsSpacing.xl),
          ],
        ),
      ),
    );
  }

  /// 1. Pool Hero Card: Phân biệt rõ ESTIMATED vs FINALIZED
  Widget _buildPoolHeroCard() {
    final isFinal = widget.isFinalized;

    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        gradient: isFinal
            ? EsportsColors.rank1GoldGradient
            : const LinearGradient(
                colors: [Color(0xFF0F172A), Color(0xFF1E293B), Color(0xFF0284C7)],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: isFinal ? EsportsColors.rank1Gold : EsportsColors.accentPrimary.withValues(alpha: 0.5),
          width: 1.5,
        ),
        boxShadow: [
          BoxShadow(
            color: (isFinal ? EsportsColors.rank1Gold : EsportsColors.accentPrimary).withValues(alpha: 0.25),
            blurRadius: 16,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: isFinal
                      ? EsportsColors.statusSuccess.withValues(alpha: 0.2)
                      : EsportsColors.accentPrimary.withValues(alpha: 0.2),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(
                    color: isFinal ? EsportsColors.statusSuccess : EsportsColors.accentPrimary,
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      isFinal ? Icons.check_circle_rounded : Icons.hourglass_top_rounded,
                      size: 14,
                      color: isFinal ? EsportsColors.statusSuccess : EsportsColors.accentPrimary,
                    ),
                    const SizedBox(width: 6),
                    Text(
                      isFinal ? 'QUỸ CHÍNH THỨC (FINALIZED)' : 'QUỸ ƯỚC TÍNH (ESTIMATED POOL)',
                      style: EsportsTypography.labelSmall.copyWith(
                        color: isFinal ? EsportsColors.statusSuccess : EsportsColors.accentPrimary,
                        fontWeight: FontWeight.bold,
                        fontSize: 10,
                      ),
                    ),
                  ],
                ),
              ),
              Text(
                'MÙA 1: KHỞI NGUYÊN',
                style: EsportsTypography.labelSmall.copyWith(
                  color: Colors.white.withValues(alpha: 0.8),
                  fontWeight: FontWeight.bold,
                  fontSize: 10,
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),

          Text(
            'QUY MÔ QUỸ THƯỞNG HIỆN TẠI',
            style: EsportsTypography.labelSmall.copyWith(
              color: isFinal ? Colors.black.withValues(alpha: 0.7) : EsportsColors.textMuted,
              fontWeight: FontWeight.bold,
              letterSpacing: 0.5,
            ),
          ),
          const SizedBox(height: 4),
          Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Text(
                '52,000',
                style: EsportsTypography.numericLarge.copyWith(
                  fontSize: 38,
                  fontWeight: FontWeight.w900,
                  color: isFinal ? Colors.black : Colors.white,
                ),
              ),
              const SizedBox(width: 8),
              Text(
                'V-TOKEN',
                style: EsportsTypography.titleMedium.copyWith(
                  color: isFinal ? Colors.black.withValues(alpha: 0.8) : EsportsColors.rank1Gold,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),

          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: Colors.black.withValues(alpha: isFinal ? 0.2 : 0.4),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Row(
              children: [
                Icon(
                  Icons.info_outline_rounded,
                  size: 16,
                  color: isFinal ? Colors.black : EsportsColors.accentPrimary,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    isFinal
                        ? 'Đã hoàn tất đối soát tài chính và kiểm toán. Sẵn sàng phân bổ theo bảng tổng sắp chính thức.'
                        : 'Quỹ trích tự động 20% Net Platform Revenue. Con số chính thức chỉ được chốt sau khi rà soát khiếu nại cuối mùa (v2.5 §22.1).',
                    style: EsportsTypography.labelSmall.copyWith(
                      color: isFinal ? Colors.black.withValues(alpha: 0.9) : EsportsColors.textSecondary,
                      fontSize: 11,
                      height: 1.3,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  /// 2. Cổng Tuân Thủ Cá Nhân & Chính Sách Độ Tuổi 18+ (Dev §23.4)
  Widget _buildComplianceChecklistCard() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: _isUnderage ? EsportsColors.statusWarning : EsportsColors.strokeSubtle,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                _isUnderage ? Icons.shield_outlined : Icons.verified_user_rounded,
                color: _isUnderage ? EsportsColors.statusWarning : EsportsColors.accentPrimary,
                size: 20,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'ĐIỀU KIỆN TUÂN THỦ NHẬN THƯỞNG CÁ NHÂN',
                  style: EsportsTypography.titleSmall.copyWith(
                    fontWeight: FontWeight.bold,
                    color: Colors.white,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),

          // Underage Warning / Protection Callout (Dev §23.4: policy status, not workaround)
          if (_isUnderage)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: EsportsColors.statusWarning.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: EsportsColors.statusWarning.withValues(alpha: 0.5)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.warning_amber_rounded, size: 16, color: EsportsColors.statusWarning),
                      const SizedBox(width: 6),
                      Text(
                        'CHÍNH SÁCH BẢO VỆ NGƯỜI CHƯA THÀNH NIÊN (<18 TUỔI)',
                        style: EsportsTypography.labelSmall.copyWith(
                          color: EsportsColors.statusWarning,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Căn cứ Bộ luật Dân sự 2015, tài khoản thuộc nhóm dưới 18 tuổi không đủ điều kiện nhận phần thưởng quy đổi tiền mặt hoặc V-Token thực tế. Tuyển thủ vẫn nhận trọn vẹn Danh hiệu, Cúp vinh danh và Khung Avatar VIP.',
                    style: EsportsTypography.bodySmall.copyWith(
                      color: EsportsColors.textSecondary,
                      fontSize: 11,
                      height: 1.35,
                    ),
                  ),
                ],
              ),
            ),

          // Checklist Item 1: Độ tuổi 18+
          _buildChecklistRow(
            title: 'Độ tuổi tham gia nhận thưởng tiền mặt (18+)',
            description: _isUnderage ? 'Tài khoản chưa đủ 18 tuổi • Chế độ danh dự' : 'Đã xác nhận độ tuổi hợp lệ (≥ 18 tuổi)',
            isValid: !_isUnderage,
            warningText: _isUnderage ? 'HẠN CHẾ <18' : null,
          ),
          const Divider(color: EsportsColors.strokeSubtle, height: 18),

          // Checklist Item 2: eKYC / CCCD
          _buildChecklistRow(
            title: 'Xác thực định danh eKYC (CCCD gắn chip)',
            description: _isKycVerified ? 'Đã đối soát thông tin cá nhân hợp lệ' : 'Chưa xác thực CCCD • Cần hoàn tất trước khi chốt giải',
            isValid: _isKycVerified,
          ),
          const Divider(color: EsportsColors.strokeSubtle, height: 18),

          // Checklist Item 3: Mã số thuế cá nhân (PIT Withholding)
          _buildChecklistRow(
            title: 'Kê khai Mã số thuế TNCN (Luật 109/2025/QH15)',
            description: _isTaxDeclared ? 'Sẵn sàng khấu trừ 10% PIT cho phần thưởng > 10,000,000 VNĐ' : 'Chưa đăng ký MST',
            isValid: _isTaxDeclared,
          ),
        ],
      ),
    );
  }

  Widget _buildChecklistRow({
    required String title,
    required String description,
    required bool isValid,
    String? warningText,
  }) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(
          isValid ? Icons.check_circle_rounded : (warningText != null ? Icons.warning_rounded : Icons.cancel_rounded),
          color: isValid ? EsportsColors.statusSuccess : (warningText != null ? EsportsColors.statusWarning : EsportsColors.statusDanger),
          size: 20,
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: EsportsTypography.bodyMedium.copyWith(
                  fontWeight: FontWeight.bold,
                  color: Colors.white,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                description,
                style: EsportsTypography.labelSmall.copyWith(
                  color: EsportsColors.textMuted,
                  fontSize: 11,
                ),
              ),
            ],
          ),
        ),
        if (warningText != null)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
            decoration: BoxDecoration(
              color: EsportsColors.statusWarning.withValues(alpha: 0.15),
              borderRadius: BorderRadius.circular(4),
              border: Border.all(color: EsportsColors.statusWarning),
            ),
            child: Text(
              warningText,
              style: EsportsTypography.labelSmall.copyWith(
                color: EsportsColors.statusWarning,
                fontWeight: FontWeight.bold,
                fontSize: 9,
              ),
            ),
          ),
      ],
    );
  }

  /// 3. Bảng Bóc Tách 20% Net Platform Revenue (Spec §22.1)
  Widget _buildRevenueBreakdownCard() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: EsportsColors.strokeSubtle),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'CƠ CHẾ NGUỒN QUỸ (SPEC §22.1)',
                style: EsportsTypography.titleSmall.copyWith(
                  fontWeight: FontWeight.bold,
                  color: EsportsColors.accentPrimary,
                ),
              ),
              Text(
                '20% Net Platform Fee',
                style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted),
              ),
            ],
          ),
          const SizedBox(height: 12),

          _buildBreakdownRow('Tổng doanh thu phí giải đấu đủ điều kiện:', '260,000 V'),
          _buildBreakdownRow('Tỷ lệ trích lập cố định vào Season Fund:', '20.0%'),
          _buildBreakdownRow('Tổng quy mô Quỹ Thưởng Mùa giải:', '52,000 V', isHighlight: true),
          _buildBreakdownRow('Số bảng xếp hạng nhận thưởng (Rewarded Boards):', '2 Bảng'),
          _buildBreakdownRow('Ngân sách mỗi bảng xếp hạng (Chia đều):', '26,000 V', isCyan: true),

          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: EsportsColors.bgElevated,
              borderRadius: BorderRadius.circular(8),
            ),
            child: Row(
              children: [
                const Icon(Icons.lock_clock, size: 16, color: EsportsColors.statusSuccess),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Bảo toàn tài chính: Quỹ mùa giải KHÔNG bao giờ trừ vào Prize Pool của giải đấu hoặc hoa hồng Operator.',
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
    );
  }

  Widget _buildBreakdownRow(String label, String value, {bool isHighlight = false, bool isCyan = false}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Expanded(
            child: Text(
              label,
              style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textSecondary),
            ),
          ),
          Text(
            value,
            style: EsportsTypography.numericMedium.copyWith(
              color: isHighlight
                  ? EsportsColors.rank1Gold
                  : (isCyan ? EsportsColors.accentPrimary : Colors.white),
              fontWeight: FontWeight.bold,
              fontSize: 13,
            ),
          ),
        ],
      ),
    );
  }

  /// 4. Phân Bổ Thứ Hạng: 50% - 30% - 20%
  Widget _buildRankAllocationCard() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: EsportsColors.strokeSubtle),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'TỶ LỆ PHÂN BỔ THỨ HẠNG (MỖI BẢNG 26,000 V)',
            style: EsportsTypography.titleSmall.copyWith(
              fontWeight: FontWeight.bold,
              color: Colors.white,
            ),
          ),
          const SizedBox(height: 12),

          _buildRankShareTile(
            rank: 1,
            title: 'HẠNG 1 (QUÁN QUÂN MÙA)',
            sharePercent: '50%',
            amountV: '13,000 V',
            color: EsportsColors.rank1Gold,
            extras: 'Khung Gold Genesis + Danh hiệu Bá Chủ + Cúp',
          ),
          const SizedBox(height: 8),
          _buildRankShareTile(
            rank: 2,
            title: 'HẠNG 2 (Á QUÂN MÙA)',
            sharePercent: '30%',
            amountV: '7,800 V',
            color: EsportsColors.rank2Silver,
            extras: 'Khung Silver Contender + Danh hiệu Á Vương',
          ),
          const SizedBox(height: 8),
          _buildRankShareTile(
            rank: 3,
            title: 'HẠNG 3 (HẠNG BA MÙA)',
            sharePercent: '20%',
            amountV: '5,200 V',
            color: EsportsColors.rank3Bronze,
            extras: 'Khung Bronze Challenger + Danh hiệu Cao Thủ',
          ),
        ],
      ),
    );
  }

  Widget _buildRankShareTile({
    required int rank,
    required String title,
    required String sharePercent,
    required String amountV,
    required Color color,
    required String extras,
  }) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: EsportsColors.bgElevated,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: color.withValues(alpha: 0.4)),
      ),
      child: Row(
        children: [
          Container(
            width: 32,
            height: 32,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.2),
              shape: BoxShape.circle,
              border: Border.all(color: color),
            ),
            child: Text(
              '#$rank',
              style: EsportsTypography.titleSmall.copyWith(
                color: color,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: EsportsTypography.labelSmall.copyWith(
                    color: color,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                Text(
                  extras,
                  style: EsportsTypography.labelSmall.copyWith(
                    color: EsportsColors.textMuted,
                    fontSize: 10,
                  ),
                ),
              ],
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                amountV,
                style: EsportsTypography.numericMedium.copyWith(
                  color: color,
                  fontWeight: FontWeight.bold,
                ),
              ),
              Text(
                sharePercent,
                style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted, fontSize: 10),
              ),
            ],
          ),
        ],
      ),
    );
  }

  /// 5. Căn Cứ Pháp Lý & Văn Bản Tuân Thủ
  Widget _buildLegalReferenceCard() {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: EsportsColors.bgElevated,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: EsportsColors.strokeSubtle),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'CĂN CỨ PHÁP LÝ & BẢO VỆ NGƯỜI TIÊU DÙNG',
            style: EsportsTypography.labelSmall.copyWith(
              color: EsportsColors.textMuted,
              fontWeight: FontWeight.bold,
              fontSize: 10,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            '• Luật Thuế TNCN 109/2025/QH15: Khấu trừ thuế tại nguồn cho phần thưởng thi đấu vượt 10,000,000 VNĐ.\n'
            '• Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15: Bảo mật thông tin định danh eKYC và mã số thuế.\n'
            '• Bộ luật Dân sự 2015: Bảo vệ quyền và năng lực hành vi dân sự của người chưa thành niên.',
            style: EsportsTypography.labelSmall.copyWith(
              color: EsportsColors.textSecondary,
              fontSize: 10,
              height: 1.4,
            ),
          ),
        ],
      ),
    );
  }
}
