# Component Pattern: MatchRoomLobbyWidget (Flutter)

Mẫu chuẩn component phòng thi đấu & hiển thị mã Lobby cho Player & Captain (`apps/player_mobile`).
Ánh xạ trực tiếp với mục 9 & 11 của System Specification v1.2.

---

## 1. Yêu cầu nghiệp vụ & UX
- **Bảo mật mã phòng**: Mật khẩu phòng có nút toggle ẩn/hiện (`***` vs `123456`).
- **Sao chép 1 chạm (One-tap Copy)**: Nút sao chép to, rõ. Khi bấm phải kích hoạt **Haptic feedback (rung phản hồi)** và hiển thị Toast/SnackBar tức thì.
- **Phông chữ Monospace**: BẮT BUỘC dùng `EsportsTypography.monoCode` cho Room ID và Password.
- **Bộ đếm thời gian**: Đếm ngược chuẩn bị vào trận sử dụng `EsportsTypography.monoTimer`.

---

## 2. Mã nguồn Flutter mẫu

```dart
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';

class MatchRoomLobbyWidget extends StatefulWidget {
  final String roomId;
  final String roomPassword;
  final String remainingTimeText; // Ví dụ "04:59"
  final VoidCallback? onLaunchGame;

  const MatchRoomLobbyWidget({
    super.key,
    required this.roomId,
    required this.roomPassword,
    required this.remainingTimeText,
    this.onLaunchGame,
  });

  @override
  State<MatchRoomLobbyWidget> createState() => _MatchRoomLobbyWidgetState();
}

class _MatchRoomLobbyWidgetState extends State<MatchRoomLobbyWidget> {
  bool _obscurePassword = true;

  void _copyToClipboard(String label, String value) {
    Clipboard.setData(ClipboardData(text: value));
    HapticFeedback.mediumImpact(); // Rung phản hồi thao tác
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Đã sao chép $label: $value'),
        backgroundColor: EsportsColors.surfaceZ2,
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 2),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EsportsSpacing.cardPadding,
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: EsportsSpacing.roundedLg,
        border: Border.all(color: EsportsColors.primaryCyan.withOpacity(0.3), width: 1.5),
        boxShadow: [
          BoxShadow(
            color: EsportsColors.primaryCyan.withOpacity(0.08),
            blurRadius: 16,
            spreadRadius: 2,
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Tiêu đề & Đồng hồ đếm ngược
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('THÔNG TIN PHÒNG ĐẤU', style: EsportsTypography.titleLarge),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: EsportsColors.surfaceZ0,
                  borderRadius: EsportsSpacing.roundedSm,
                  border: Border.all(color: EsportsColors.border),
                ),
                child: Text(
                  widget.remainingTimeText,
                  style: EsportsTypography.monoTimer.copyWith(fontSize: 16),
                ),
              ),
            ],
          ),
          const SizedBox(height: EsportsSpacing.lg),

          // Room ID Row
          _buildCredentialRow(
            label: 'MÃ PHÒNG (ROOM ID)',
            value: widget.roomId,
            onCopy: () => _copyToClipboard('Mã phòng', widget.roomId),
          ),
          const SizedBox(height: EsportsSpacing.md),

          // Password Row
          _buildCredentialRow(
            label: 'MẬT KHẨU',
            value: _obscurePassword ? '••••••••' : widget.roomPassword,
            onCopy: () => _copyToClipboard('Mật khẩu', widget.roomPassword),
            trailingAction: IconButton(
              icon: Icon(
                _obscurePassword ? Icons.visibility_off : Icons.visibility,
                color: EsportsColors.textSecondary,
                size: 20,
              ),
              onPressed: () {
                setState(() {
                  _obscurePassword = !_obscurePassword;
                });
              },
            ),
          ),
          const SizedBox(height: EsportsSpacing.xl),

          // Nút hành động chính: Sao chép tất cả & Vào game
          SizedBox(
            width: double.infinity,
            child: ElevatedButton.icon(
              onPressed: () {
                _copyToClipboard('Thông tin phòng', 'Room: ${widget.roomId} | Pass: ${widget.roomPassword}');
                if (widget.onLaunchGame != null) {
                  widget.onLaunchGame!();
                }
              },
              icon: const Icon(Icons.copy_all, size: 20),
              label: const Text('SAO CHÉP & VÀO GAME'),
              style: ElevatedButton.styleFrom(
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCredentialRow({
    required String label,
    required String value,
    required VoidCallback onCopy,
    Widget? trailingAction,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ0,
        borderRadius: EsportsSpacing.roundedMd,
        border: Border.all(color: EsportsColors.border),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: EsportsTypography.caption),
                const SizedBox(height: 2),
                Text(value, style: EsportsTypography.monoCode),
              ],
            ),
          ),
          if (trailingAction != null) trailingAction,
          IconButton(
            icon: const Icon(Icons.copy, color: EsportsColors.primaryCyan, size: 20),
            onPressed: onCopy,
          ),
        ],
      ),
    );
  }
}
```
