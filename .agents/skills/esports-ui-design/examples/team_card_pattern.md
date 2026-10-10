# Component Pattern: TournamentTeamCard (Flutter)

Mẫu chuẩn component thẻ đội trong màn hình gom quân Queue (`apps/player_mobile`).
Ánh xạ trực tiếp với mục 26 & 27 của System Specification v1.2.

---

## 1. Yêu cầu nghiệp vụ & UX
- Hiển thị: Tên đội, Tên Captain, số lượng slot `member_count / member_limit`.
- Loại đội: Badge `OPEN` (xanh ngọc) hoặc `MẬT KHẨU` (tím violet).
- Trạng thái slot: 5 chấm tròn hoặc avatar thu nhỏ (`● ● ● ○ ○`).
- Khả năng tham gia (`can_join`):
  - Nếu `can_join == true`: Card sáng viền, nút `Tham gia đội` (hoặc `Chuyển sang đội này`) màu Cyan.
  - Nếu `can_join == false` (đội đã đủ hoặc đã khóa): Card giảm độ sáng (opacity 0.6), nút disabled.
- Giai đoạn `CONSOLIDATION`: Nếu đội đang có 4/5 người, hiển thị badge cảnh báo màu Amber *"CẦN 1 NGƯỜI ĐỂ VÀO GIẢI"*.

---

## 2. Mã nguồn Flutter mẫu

```dart
import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';

class TournamentTeamCard extends StatelessWidget {
  final String teamName;
  final String captainName;
  final int memberCount;
  final int memberLimit;
  final bool isPasswordProtected;
  final bool canJoin;
  final bool isConsolidationPhase;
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
    this.onJoinPressed,
  });

  @override
  Widget build(BuildContext context) {
    final bool isAlmostFull = memberCount == memberLimit - 1;
    final bool isFull = memberCount >= memberLimit;

    return Opacity(
      opacity: canJoin ? 1.0 : 0.6,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: EsportsSpacing.sm),
        padding: EsportsSpacing.cardPadding,
        decoration: BoxDecoration(
          color: EsportsColors.surfaceZ1,
          borderRadius: EsportsSpacing.roundedLg,
          border: Border.all(
            color: canJoin ? EsportsColors.border : EsportsColors.surfaceZ2,
            width: 1,
          ),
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
                    teamName,
                    style: EsportsTypography.titleLarge,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                _buildAccessBadge(),
              ],
            ),
            const SizedBox(height: EsportsSpacing.xs),
            
            // Captain Info
            Text(
              'Đội trưởng: $captainName',
              style: EsportsTypography.bodyMedium,
            ),
            const SizedBox(height: EsportsSpacing.md),

            // Slot dots & Warning Banner
            Row(
              children: [
                ...List.generate(memberLimit, (index) {
                  final filled = index < memberCount;
                  return Container(
                    margin: const EdgeInsets.only(right: EsportsSpacing.xs),
                    width: 12,
                    height: 12,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: filled
                          ? EsportsColors.primaryCyan
                          : EsportsColors.surfaceZ2,
                      border: Border.all(
                        color: filled
                            ? EsportsColors.primaryCyan
                            : EsportsColors.border,
                      ),
                    ),
                  );
                }),
                const SizedBox(width: EsportsSpacing.sm),
                Text(
                  '($memberCount/$memberLimit)',
                  style: EsportsTypography.caption,
                ),
                const Spacer(),
                if (isConsolidationPhase && isAlmostFull && canJoin)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: EsportsSpacing.sm,
                      vertical: EsportsSpacing.xs,
                    ),
                    decoration: BoxDecoration(
                      color: EsportsColors.stateWarning.withOpacity(0.15),
                      borderRadius: EsportsSpacing.roundedSm,
                      border: Border.all(color: EsportsColors.stateWarning),
                    ),
                    child: Text(
                      'CẦN CỨU ĐỘI!',
                      style: EsportsTypography.caption.copyWith(
                        color: EsportsColors.stateWarning,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: EsportsSpacing.lg),

            // Nút hành động
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: canJoin ? onJoinPressed : null,
                style: ElevatedButton.styleFrom(
                  backgroundColor: canJoin
                      ? EsportsColors.primaryCyan
                      : EsportsColors.surfaceZ2,
                  foregroundColor: canJoin
                      ? EsportsColors.surfaceZ0
                      : EsportsColors.textDisabled,
                ),
                child: Text(
                  isFull ? 'ĐỘI ĐÃ ĐỦ CHỖ' : 'THAM GIA ĐỘI',
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildAccessBadge() {
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: EsportsSpacing.sm,
        vertical: EsportsSpacing.xs,
      ),
      decoration: BoxDecoration(
        color: isPasswordProtected
            ? EsportsColors.secondaryViolet.withOpacity(0.15)
            : EsportsColors.stateSuccess.withOpacity(0.15),
        borderRadius: EsportsSpacing.roundedSm,
        border: Border.all(
          color: isPasswordProtected
              ? EsportsColors.secondaryViolet
              : EsportsColors.stateSuccess,
        ),
      ),
      child: Text(
        isPasswordProtected ? 'MẬT KHẨU' : 'CÔNG KHAI',
        style: EsportsTypography.caption.copyWith(
          color: isPasswordProtected
              ? EsportsColors.secondaryViolet
              : EsportsColors.stateSuccess,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
```
