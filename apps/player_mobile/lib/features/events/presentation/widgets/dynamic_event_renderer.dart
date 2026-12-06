import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../../domain/event_model.dart';

/// Bộ máy hiển thị sự kiện động (Dynamic Event Renderer - FSL-10).
/// Tuân thủ nghiêm ngặt Dev Frontend Work Package v2.5 §17.2:
/// - Bất biến: Tuyệt đối KHÔNG có `if eventType == ...` để đổi layout.
/// - Hoàn toàn điều khiển theo generic capability / objective / reward schema + themeVariant.
class DynamicEventRenderer extends StatelessWidget {
  final EventCampaign campaign;
  final VoidCallback? onClaimRewards;
  final bool isClaiming;

  const DynamicEventRenderer({
    super.key,
    required this.campaign,
    this.onClaimRewards,
    this.isClaiming = false,
  });

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: EsportsSpacing.screenPadding,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // 1. Event Hero Banner (themeVariant, banner, countdown, status)
          _buildHeroBanner(context),
          const SizedBox(height: EsportsSpacing.lg),

          // 2. Eligibility Summary
          _buildEligibilityCard(context),
          const SizedBox(height: EsportsSpacing.lg),

          // 3. Objectives List with Progress Bars
          _buildObjectivesSection(context),
          const SizedBox(height: EsportsSpacing.lg),

          // 4. Rewards List with Claimable States
          _buildRewardsSection(context),
          const SizedBox(height: EsportsSpacing.xl),

          // 5. Sticky / Primary Claim CTA
          if (campaign.status == EventLifecycleStatus.active)
            _buildClaimActionButton(context),
          const SizedBox(height: EsportsSpacing.xxl),
        ],
      ),
    );
  }

  /// 1. Hero Banner với Gradient động theo Server Theme Variant
  Widget _buildHeroBanner(BuildContext context) {
    final theme = campaign.themeVariant;
    final status = campaign.status;

    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        gradient: theme.gradient,
        borderRadius: BorderRadius.circular(16),
        boxShadow: [
          BoxShadow(
            color: theme.primaryAccent.withValues(alpha: 0.25),
            blurRadius: 18,
            offset: const Offset(0, 4),
          ),
        ],
        border: Border.all(
          color: theme.primaryAccent.withValues(alpha: 0.5),
          width: 1.5,
        ),
      ),
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Row Status Badge & Theme Tag
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: status.color.withValues(alpha: 0.2),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: status.color),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 6,
                      height: 6,
                      decoration: BoxDecoration(
                        color: status.color,
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 6),
                    Text(
                      status.label,
                      style: EsportsTypography.labelSmall.copyWith(
                        color: status.color,
                        fontWeight: FontWeight.bold,
                        letterSpacing: 0.5,
                      ),
                    ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.4),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(
                  'CAMPAIGN ID: ${campaign.id}',
                  style: EsportsTypography.labelSmall.copyWith(
                    color: EsportsColors.textMuted,
                    fontSize: 10,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),

          // Title & Subtitle
          Text(
            campaign.title,
            style: EsportsTypography.headlineMedium.copyWith(
              color: Colors.white,
              fontWeight: FontWeight.w900,
              shadows: [
                Shadow(
                  color: Colors.black.withValues(alpha: 0.6),
                  blurRadius: 8,
                  offset: const Offset(0, 2),
                ),
              ],
            ),
          ),
          const SizedBox(height: 6),
          Text(
            campaign.subtitle,
            style: EsportsTypography.bodyMedium.copyWith(
              color: EsportsColors.textSecondary,
              fontWeight: FontWeight.w500,
            ),
          ),
          const SizedBox(height: 16),

          // Description
          Text(
            campaign.description,
            style: EsportsTypography.bodySmall.copyWith(
              color: EsportsColors.textMuted,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 16),

          // Time Timeline / Countdown
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: Colors.black.withValues(alpha: 0.35),
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: Colors.white.withValues(alpha: 0.1)),
            ),
            child: Row(
              children: [
                Icon(Icons.timer_outlined, size: 16, color: theme.primaryAccent),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    status == EventLifecycleStatus.active
                        ? 'Thời gian kết thúc: ${_formatDate(campaign.endsAt)}'
                        : 'Bắt đầu: ${_formatDate(campaign.startsAt)} - ${_formatDate(campaign.endsAt)}',
                    style: EsportsTypography.labelSmall.copyWith(
                      color: Colors.white,
                      fontWeight: FontWeight.w600,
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

  /// 2. Thẻ Điều kiện tham gia (Eligibility Summary)
  Widget _buildEligibilityCard(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: EsportsColors.strokeSubtle),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: EsportsColors.accentPrimary.withValues(alpha: 0.15),
              borderRadius: BorderRadius.circular(8),
            ),
            child: const Icon(
              Icons.verified_user_outlined,
              color: EsportsColors.accentPrimary,
              size: 20,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'ĐIỀU KIỆN THAM GIA HỢP LỆ',
                  style: EsportsTypography.labelSmall.copyWith(
                    color: EsportsColors.accentPrimary,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  campaign.eligibilitySummary,
                  style: EsportsTypography.bodySmall.copyWith(
                    color: EsportsColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  /// 3. Danh sách Mục tiêu / Nhiệm vụ (Objective List)
  Widget _buildObjectivesSection(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'NHIỆM VỤ CHIẾN DỊCH (${campaign.objectives.length})',
              style: EsportsTypography.titleSmall.copyWith(
                color: EsportsColors.textPrimary,
                fontWeight: FontWeight.bold,
                letterSpacing: 0.5,
              ),
            ),
            Text(
              'Tự động đồng bộ server',
              style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted),
            ),
          ],
        ),
        const SizedBox(height: EsportsSpacing.sm),
        ...campaign.objectives.map((obj) => _buildObjectiveTile(context, obj)),
      ],
    );
  }

  Widget _buildObjectiveTile(BuildContext context, EventObjective obj) {
    final isDone = obj.isCompleted;
    final ratio = obj.progressRatio;

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isDone ? EsportsColors.statusSuccess.withValues(alpha: 0.6) : EsportsColors.strokeSubtle,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                isDone ? Icons.check_circle_rounded : Icons.radio_button_unchecked_rounded,
                color: isDone ? EsportsColors.statusSuccess : EsportsColors.textMuted,
                size: 20,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  obj.title,
                  style: EsportsTypography.bodyMedium.copyWith(
                    fontWeight: FontWeight.bold,
                    color: isDone ? Colors.white : EsportsColors.textPrimary,
                  ),
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: isDone
                      ? EsportsColors.statusSuccess.withValues(alpha: 0.15)
                      : EsportsColors.bgElevated,
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(
                  '${obj.current} / ${obj.target} ${obj.unit}',
                  style: EsportsTypography.labelSmall.copyWith(
                    color: isDone ? EsportsColors.statusSuccess : EsportsColors.accentPrimary,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Padding(
            padding: const EdgeInsets.only(left: 30),
            child: Text(
              obj.description,
              style: EsportsTypography.labelSmall.copyWith(
                color: EsportsColors.textMuted,
              ),
            ),
          ),
          const SizedBox(height: 10),
          // Progress bar
          ClipRRect(
            borderRadius: BorderRadius.circular(4),
            child: LinearProgressIndicator(
              value: ratio,
              minHeight: 6,
              backgroundColor: EsportsColors.bgElevated,
              valueColor: AlwaysStoppedAnimation(
                isDone ? EsportsColors.statusSuccess : EsportsColors.accentPrimary,
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// 4. Danh sách Phần thưởng (Reward List)
  Widget _buildRewardsSection(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'PHẦN THƯỞNG CHIẾN DỊCH',
          style: EsportsTypography.titleSmall.copyWith(
            color: EsportsColors.textPrimary,
            fontWeight: FontWeight.bold,
            letterSpacing: 0.5,
          ),
        ),
        const SizedBox(height: EsportsSpacing.sm),
        ...campaign.rewards.map((reward) => _buildRewardCard(context, reward)),
      ],
    );
  }

  Widget _buildRewardCard(BuildContext context, EventReward reward) {
    final isUnlocked = reward.isUnlocked;
    final isClaimed = reward.isClaimed;

    Color badgeBg;
    Color badgeColor;
    String badgeText;

    if (isClaimed) {
      badgeBg = EsportsColors.bgElevated;
      badgeColor = EsportsColors.textMuted;
      badgeText = 'ĐÃ NHẬN';
    } else if (isUnlocked) {
      badgeBg = EsportsColors.rank1Gold.withValues(alpha: 0.15);
      badgeColor = EsportsColors.rank1Gold;
      badgeText = 'SẴN SÀNG NHẬN';
    } else {
      badgeBg = EsportsColors.bgElevated;
      badgeColor = EsportsColors.textDisabled;
      badgeText = 'CHƯA ĐẠT';
    }

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isUnlocked && !isClaimed
              ? EsportsColors.rank1Gold.withValues(alpha: 0.7)
              : EsportsColors.strokeSubtle,
        ),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: isUnlocked ? reward.type.color.withValues(alpha: 0.2) : EsportsColors.bgElevated,
              shape: BoxShape.circle,
            ),
            child: Icon(
              reward.type.icon,
              color: isUnlocked ? reward.type.color : EsportsColors.textMuted,
              size: 24,
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  reward.type.label,
                  style: EsportsTypography.labelSmall.copyWith(
                    color: EsportsColors.textMuted,
                    fontSize: 10,
                  ),
                ),
                Text(
                  reward.title,
                  style: EsportsTypography.bodyMedium.copyWith(
                    fontWeight: FontWeight.bold,
                    color: isClaimed ? EsportsColors.textMuted : EsportsColors.textPrimary,
                  ),
                ),
                Text(
                  reward.valueString,
                  style: EsportsTypography.labelSmall.copyWith(
                    color: EsportsColors.rank1Gold,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ],
            ),
          ),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(
              color: badgeBg,
              borderRadius: BorderRadius.circular(6),
              border: Border.all(color: badgeColor.withValues(alpha: 0.5)),
            ),
            child: Text(
              badgeText,
              style: EsportsTypography.labelSmall.copyWith(
                color: badgeColor,
                fontWeight: FontWeight.bold,
                fontSize: 11,
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// 5. Action Button Nhận thưởng (Claim All Action)
  Widget _buildClaimActionButton(BuildContext context) {
    final canClaim = campaign.canClaimAny;

    return SizedBox(
      width: double.infinity,
      height: 52,
      child: ElevatedButton(
        onPressed: canClaim && !isClaiming
            ? () {
                HapticFeedback.heavyImpact();
                onClaimRewards?.call();
              }
            : null,
        style: ElevatedButton.styleFrom(
          backgroundColor: EsportsColors.rank1Gold,
          foregroundColor: Colors.black,
          disabledBackgroundColor: EsportsColors.bgElevated,
          disabledForegroundColor: EsportsColors.textDisabled,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          elevation: canClaim ? 6 : 0,
        ),
        child: isClaiming
            ? const SizedBox(
                width: 20,
                height: 20,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  valueColor: AlwaysStoppedAnimation(Colors.black),
                ),
              )
            : Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(
                    canClaim ? Icons.card_giftcard_rounded : Icons.lock_outline_rounded,
                    size: 20,
                  ),
                  const SizedBox(width: 8),
                  Text(
                    canClaim ? 'NHẬN TẤT CẢ PHẦN THƯỞNG ĐÃ MỞ' : 'CHƯA CÓ PHẦN THƯỞNG MỚI',
                    style: EsportsTypography.titleSmall.copyWith(
                      fontWeight: FontWeight.bold,
                      letterSpacing: 0.5,
                      color: canClaim ? Colors.black : EsportsColors.textDisabled,
                    ),
                  ),
                ],
              ),
      ),
    );
  }

  String _formatDate(DateTime dt) {
    return '${dt.day.toString().padLeft(2, '0')}/${dt.month.toString().padLeft(2, '0')}/${dt.year}';
  }
}

extension on RewardType {
  Color get color {
    switch (this) {
      case RewardType.seasonPoints:
        return EsportsColors.accentPrimary;
      case RewardType.titleBadge:
        return EsportsColors.accentSecondary;
      case RewardType.cosmeticFrame:
        return EsportsColors.rank1Gold;
      case RewardType.vToken:
        return EsportsColors.statusSuccess;
    }
  }
}
