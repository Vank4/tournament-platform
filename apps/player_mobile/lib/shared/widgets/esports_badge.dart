import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';

enum EsportsBadgeVariant {
  open,
  warning,
  ready,
  live,
  provisional,
  danger,
  winner,
}

class EsportsBadge extends StatelessWidget {
  final String label;
  final IconData? icon;
  final EsportsBadgeVariant variant;

  const EsportsBadge({
    super.key,
    required this.label,
    this.icon,
    this.variant = EsportsBadgeVariant.open,
  });

  Color get _color {
    switch (variant) {
      case EsportsBadgeVariant.open:
        return EsportsColors.stateOpen;
      case EsportsBadgeVariant.warning:
        return EsportsColors.stateWarning;
      case EsportsBadgeVariant.ready:
        return EsportsColors.stateSuccess;
      case EsportsBadgeVariant.live:
        return EsportsColors.stateLive;
      case EsportsBadgeVariant.provisional:
        return EsportsColors.stateProvisional;
      case EsportsBadgeVariant.danger:
        return EsportsColors.stateDanger;
      case EsportsBadgeVariant.winner:
        return EsportsColors.goldWinner;
    }
  }

  @override
  Widget build(BuildContext context) {
    final color = _color;
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: EsportsSpacing.sm,
        vertical: EsportsSpacing.xs,
      ),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: EsportsSpacing.roundedSm,
        border: Border.all(color: color.withValues(alpha: 0.8), width: 1),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 12, color: color),
            const SizedBox(width: 4),
          ],
          Text(
            label.toUpperCase(),
            style: EsportsTypography.caption.copyWith(
              color: color,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.5,
            ),
          ),
        ],
      ),
    );
  }
}
