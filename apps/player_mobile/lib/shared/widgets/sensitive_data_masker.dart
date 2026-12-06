import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';

/// Các định dạng dữ liệu nhạy cảm cần Masking / Redaction (Spec §19, §35 & Dev §14).
enum SensitiveDataType {
  phoneNumber,
  email,
  nationalId,
  bankAccount,
  secretToken,
  gameUid,
}

/// Helper tiện ích làm mờ / che giấu dữ liệu nhạy cảm.
class SensitiveDataFormatter {
  static String mask(String raw, SensitiveDataType type) {
    if (raw.trim().isEmpty) return '—';

    switch (type) {
      case SensitiveDataType.phoneNumber:
        if (raw.length < 7) return '***';
        return '${raw.substring(0, 3)}****${raw.substring(raw.length - 3)}';

      case SensitiveDataType.email:
        final atIndex = raw.indexOf('@');
        if (atIndex <= 2) return '***${raw.substring(atIndex)}';
        final user = raw.substring(0, atIndex);
        final domain = raw.substring(atIndex);
        return '${user[0]}***${user[user.length - 1]}$domain';

      case SensitiveDataType.nationalId:
        if (raw.length < 6) return '******';
        return '${raw.substring(0, 4)}********';

      case SensitiveDataType.bankAccount:
        if (raw.length < 4) return '****';
        return '**** **** ${raw.substring(raw.length - 4)}';

      case SensitiveDataType.secretToken:
        if (raw.length < 8) return '****';
        return '${raw.substring(0, 4)}***${raw.substring(raw.length - 4)}';

      case SensitiveDataType.gameUid:
        if (raw.length < 6) return '***';
        return '${raw.substring(0, 2)}****${raw.substring(raw.length - 2)}';
    }
  }
}

/// Component hiển thị dữ liệu nhạy cảm kèm nút ẩn/hiện an toàn (FSL-14 Hardening).
/// Tuân thủ nghiêm ngặt nguyên tắc Privacy Redaction trong Esports Architecture.
class SensitiveDataMasker extends StatefulWidget {
  final String rawValue;
  final SensitiveDataType type;
  final String? label;
  final bool canToggle;
  final bool initialRevealed;
  final TextStyle? style;

  const SensitiveDataMasker({
    super.key,
    required this.rawValue,
    required this.type,
    this.label,
    this.canToggle = true,
    this.initialRevealed = false,
    this.style,
  });

  @override
  State<SensitiveDataMasker> createState() => _SensitiveDataMaskerState();
}

class _SensitiveDataMaskerState extends State<SensitiveDataMasker> {
  late bool _isRevealed;

  @override
  void initState() {
    super.initState();
    _isRevealed = widget.initialRevealed;
  }

  void _toggleReveal() {
    if (!widget.canToggle) return;
    HapticFeedback.selectionClick();
    setState(() => _isRevealed = !_isRevealed);
  }

  @override
  Widget build(BuildContext context) {
    final displayText = _isRevealed
        ? widget.rawValue
        : SensitiveDataFormatter.mask(widget.rawValue, widget.type);

    final textStyle = widget.style ??
        EsportsTypography.bodyMedium.copyWith(
          color: Colors.white,
          fontFamily: (widget.type == SensitiveDataType.bankAccount ||
                  widget.type == SensitiveDataType.nationalId ||
                  widget.type == SensitiveDataType.secretToken)
              ? 'monospace'
              : null,
        );

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: EsportsColors.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (widget.label != null) ...[
            Text(
              '${widget.label}: ',
              style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted),
            ),
          ],
          Flexible(
            child: Text(
              displayText,
              style: textStyle,
              overflow: TextOverflow.ellipsis,
            ),
          ),
          if (widget.canToggle) ...[
            const SizedBox(width: 8),
            Semantics(
              button: true,
              label: _isRevealed ? 'Ẩn thông tin nhạy cảm' : 'Hiện thông tin nhạy cảm',
              child: InkWell(
                onTap: _toggleReveal,
                borderRadius: BorderRadius.circular(4),
                child: Padding(
                  padding: const EdgeInsets.all(2.0),
                  child: Icon(
                    _isRevealed ? Icons.visibility_off_outlined : Icons.visibility_outlined,
                    size: 16,
                    color: _isRevealed ? EsportsColors.primaryCyan : EsportsColors.textMuted,
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
