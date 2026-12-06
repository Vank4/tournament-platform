import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';

class WalletSummaryChip extends StatelessWidget {
  final int availableV;
  final int heldV;
  final VoidCallback? onTap;

  const WalletSummaryChip({
    super.key,
    required this.availableV,
    required this.heldV,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: EsportsSpacing.roundedFull,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: EsportsColors.surfaceZ1,
          borderRadius: EsportsSpacing.roundedFull,
          border: Border.all(color: EsportsColors.border),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.account_balance_wallet, size: 16, color: EsportsColors.goldWinner),
            const SizedBox(width: 6),
            Text(
              '$availableV V',
              style: EsportsTypography.monoCurrency.copyWith(fontSize: 14),
            ),
            if (heldV > 0) ...[
              const SizedBox(width: 8),
              Container(width: 1, height: 12, color: EsportsColors.border),
              const SizedBox(width: 8),
              Text(
                '($heldV Held)',
                style: EsportsTypography.caption.copyWith(
                  color: EsportsColors.stateWarning,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
