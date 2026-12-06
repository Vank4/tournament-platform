import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import 'esports_shimmer.dart';

/// Thẻ hiển thị mã phòng & mật khẩu trận đấu (MATCH-001 & MATCH-002).
/// Hỗ trợ sao chép 1 chạm có Haptic Feedback, Animated Copy Icon và mở game nhanh.
class MatchRoomLobbyCard extends StatefulWidget {
  final String roomId;
  final String roomPassword;
  final String remainingTimeText; // Ví dụ: "14:59"
  final String gameName;
  final VoidCallback? onLaunchGame;

  const MatchRoomLobbyCard({
    super.key,
    required this.roomId,
    required this.roomPassword,
    required this.remainingTimeText,
    this.gameName = 'Liên Quân Mobile',
    this.onLaunchGame,
  });

  @override
  State<MatchRoomLobbyCard> createState() => _MatchRoomLobbyCardState();
}

class _MatchRoomLobbyCardState extends State<MatchRoomLobbyCard> {
  bool _obscurePassword = true;
  bool _copiedRoomId = false;
  bool _copiedPassword = false;
  bool _isLaunching = false;

  void _copyToClipboard(String label, String value, bool isRoomId) {
    Clipboard.setData(ClipboardData(text: value));
    HapticFeedback.mediumImpact();

    setState(() {
      if (isRoomId) {
        _copiedRoomId = true;
      } else {
        _copiedPassword = true;
      }
    });

    Future.delayed(const Duration(seconds: 2), () {
      if (mounted) {
        setState(() {
          if (isRoomId) {
            _copiedRoomId = false;
          } else {
            _copiedPassword = false;
          }
        });
      }
    });

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Row(
          children: [
            const Icon(Icons.check_circle_outline, color: EsportsColors.accentPrimary, size: 20),
            const SizedBox(width: 8),
            Text('Đã sao chép $label: $value'),
          ],
        ),
        backgroundColor: EsportsColors.bgElevated,
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 2),
        shape: RoundedRectangleBorder(
          borderRadius: EsportsSpacing.roundedSm,
          side: const BorderSide(color: EsportsColors.accentPrimary),
        ),
      ),
    );
  }

  void _copyAllAndLaunch() {
    setState(() => _isLaunching = true);
    final fullText = 'Room: ${widget.roomId} | Pass: ${widget.roomPassword}';
    Clipboard.setData(ClipboardData(text: fullText));
    HapticFeedback.heavyImpact();

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Row(
          children: [
            const Icon(Icons.copy_all, color: EsportsColors.accentPrimary, size: 20),
            const SizedBox(width: 8),
            Expanded(
              child: Text('Đã sao chép toàn bộ thông tin phòng! Đang khởi động ${widget.gameName}...'),
            ),
          ],
        ),
        backgroundColor: EsportsColors.bgElevated,
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 3),
      ),
    );

    Future.delayed(const Duration(milliseconds: 1200), () {
      if (mounted) {
        setState(() => _isLaunching = false);
        if (widget.onLaunchGame != null) {
          widget.onLaunchGame!();
        }
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return EsportsPulseGlow(
      glowColor: EsportsColors.accentPrimary,
      minOpacity: 0.1,
      maxOpacity: 0.35,
      duration: const Duration(milliseconds: 2000),
      child: Container(
        padding: EsportsSpacing.cardPadding,
        decoration: BoxDecoration(
          color: EsportsColors.surfaceZ1,
          borderRadius: EsportsSpacing.roundedLg,
          border: Border.all(color: EsportsColors.accentPrimary.withValues(alpha: 0.5), width: 1.5),
          boxShadow: [
            BoxShadow(
              color: EsportsColors.accentPrimary.withValues(alpha: 0.1),
              blurRadius: 18,
              spreadRadius: 2,
            ),
          ],
        ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Tiêu đề & Đồng hồ đếm ngược Monospace
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  const Icon(Icons.meeting_room, color: EsportsColors.accentPrimary, size: 20),
                  const SizedBox(width: 8),
                  Text('PHÒNG THI ĐẤU CUSTOM', style: EsportsTypography.titleMedium),
                ],
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: EsportsColors.surfaceZ0,
                  borderRadius: EsportsSpacing.roundedSm,
                  border: Border.all(color: EsportsColors.strokeSubtle),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.timer_outlined, color: EsportsColors.accentPrimary, size: 14),
                    const SizedBox(width: 4),
                    Text(
                      widget.remainingTimeText,
                      style: EsportsTypography.monoTimer.copyWith(fontSize: 14),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: EsportsSpacing.lg),

          // Room ID Row
          _buildCredentialRow(
            label: 'MÃ PHÒNG (ROOM ID)',
            value: widget.roomId,
            isCopied: _copiedRoomId,
            onCopy: () => _copyToClipboard('Mã phòng', widget.roomId, true),
          ),
          const SizedBox(height: EsportsSpacing.md),

          // Password Row với toggle ẩn/hiện
          _buildCredentialRow(
            label: 'MẬT KHẨU PHÒNG (PASSWORD)',
            value: _obscurePassword ? '••••••••' : widget.roomPassword,
            isCopied: _copiedPassword,
            onCopy: () => _copyToClipboard('Mật khẩu', widget.roomPassword, false),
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
          const SizedBox(height: EsportsSpacing.lg),

          // Nút hành động chính - 1 chạm Copy All & Vào Game
          SizedBox(
            width: double.infinity,
            height: 48,
            child: ElevatedButton(
              onPressed: _isLaunching ? null : _copyAllAndLaunch,
              style: ElevatedButton.styleFrom(
                backgroundColor: EsportsColors.accentPrimary,
                disabledBackgroundColor: EsportsColors.accentPrimary.withValues(alpha: 0.6),
                padding: const EdgeInsets.symmetric(vertical: 14),
                elevation: _isLaunching ? 0 : 4,
                shadowColor: EsportsColors.accentPrimary.withValues(alpha: 0.4),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
              ),
              child: AnimatedSwitcher(
                duration: const Duration(milliseconds: 250),
                child: _isLaunching
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2.2,
                          valueColor: AlwaysStoppedAnimation<Color>(Colors.black),
                        ),
                      )
                    : Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Icon(Icons.login, size: 20, color: Colors.black),
                          const SizedBox(width: 8),
                          Text(
                            'SAO CHÉP TẤT CẢ & VÀO GAME',
                            style: EsportsTypography.labelLarge.copyWith(
                              fontWeight: FontWeight.w800,
                              color: Colors.black,
                              letterSpacing: 0.5,
                            ),
                          ),
                        ],
                      ),
              ),
            ),
          ),
        ],
      ),
    ),
    );
  }

  Widget _buildCredentialRow({
    required String label,
    required String value,
    required bool isCopied,
    required VoidCallback onCopy,
    Widget? trailingAction,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ0,
        borderRadius: EsportsSpacing.roundedMd,
        border: Border.all(color: EsportsColors.strokeSubtle),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted),
                ),
                const SizedBox(height: 2),
                Text(
                  value,
                  style: EsportsTypography.monoCode.copyWith(
                    fontSize: 16,
                    color: EsportsColors.textPrimary,
                  ),
                ),
              ],
            ),
          ),
          if (trailingAction != null) trailingAction,
          IconButton(
            tooltip: 'Sao chép',
            onPressed: onCopy,
            icon: AnimatedSwitcher(
              duration: const Duration(milliseconds: 250),
              transitionBuilder: (child, anim) => ScaleTransition(scale: anim, child: child),
              child: isCopied
                  ? const Icon(
                      Icons.check_circle,
                      key: ValueKey('copied'),
                      size: 20,
                      color: EsportsColors.stateSuccess,
                    )
                  : const Icon(
                      Icons.copy,
                      key: ValueKey('copy'),
                      size: 18,
                      color: EsportsColors.accentPrimary,
                    ),
            ),
          ),
        ],
      ),
    );
  }
}

