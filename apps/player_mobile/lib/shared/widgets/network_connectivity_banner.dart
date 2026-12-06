import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';

/// Trạng thái kết nối mạng của ứng dụng (FSL-14 Hardening).
enum NetworkStatus {
  online,
  reconnecting,
  offline,
}

/// Controller quản lý trạng thái kết nối mạng phục vụ Resilience & Hardening.
class NetworkConnectivityController extends ChangeNotifier {
  NetworkStatus _status;

  NetworkConnectivityController({NetworkStatus initialStatus = NetworkStatus.online})
      : _status = initialStatus;

  NetworkStatus get status => _status;
  bool get isOffline => _status == NetworkStatus.offline;
  bool get isReconnecting => _status == NetworkStatus.reconnecting;
  bool get isOnline => _status == NetworkStatus.online;

  void setStatus(NetworkStatus newStatus) {
    if (_status != newStatus) {
      _status = newStatus;
      notifyListeners();
    }
  }

  void simulateOffline() => setStatus(NetworkStatus.offline);
  void simulateReconnecting() => setStatus(NetworkStatus.reconnecting);
  void simulateOnline() => setStatus(NetworkStatus.online);
}

/// Banner hiển thị trạng thái kết nối mạng chuẩn phong cách Esports (FSL-14 Hardening).
/// Bảo đảm người chơi luôn nhận biết trạng thái mạng mà không làm crash màn hình thi đấu.
class NetworkConnectivityBanner extends StatelessWidget {
  final NetworkStatus status;
  final VoidCallback? onRetry;
  final bool compact;

  const NetworkConnectivityBanner({
    super.key,
    required this.status,
    this.onRetry,
    this.compact = false,
  });

  @override
  Widget build(BuildContext context) {
    if (status == NetworkStatus.online && compact) {
      return const SizedBox.shrink();
    }

    final config = _getBannerConfig();

    return AnimatedContainer(
      duration: const Duration(milliseconds: 300),
      curve: Curves.easeInOut,
      width: double.infinity,
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 12 : 16,
        vertical: compact ? 6 : 10,
      ),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: config.gradientColors,
          begin: Alignment.centerLeft,
          end: Alignment.centerRight,
        ),
        border: Border(
          bottom: BorderSide(color: config.borderColor, width: 1),
        ),
        boxShadow: [
          BoxShadow(
            color: config.borderColor.withValues(alpha: 0.2),
            blurRadius: 8,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: SafeArea(
        top: false,
        bottom: false,
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: config.iconColor.withValues(alpha: 0.15),
                shape: BoxShape.circle,
              ),
              child: Icon(config.icon, color: config.iconColor, size: compact ? 16 : 18),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    config.title,
                    style: EsportsTypography.labelSmall.copyWith(
                      color: Colors.white,
                      fontWeight: FontWeight.bold,
                      fontSize: compact ? 10 : 11,
                      letterSpacing: 0.5,
                    ),
                  ),
                  if (!compact && config.subtitle != null) ...[
                    const SizedBox(height: 2),
                    Text(
                      config.subtitle!,
                      style: EsportsTypography.labelSmall.copyWith(
                        color: Colors.white70,
                        fontSize: 10,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            if (status == NetworkStatus.offline && onRetry != null) ...[
              const SizedBox(width: 8),
              Semantics(
                button: true,
                label: 'Thử kết nối lại mạng',
                child: SizedBox(
                  height: 32,
                  child: OutlinedButton(
                    onPressed: () {
                      HapticFeedback.lightImpact();
                      onRetry?.call();
                    },
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.white,
                      side: const BorderSide(color: Colors.white54),
                      padding: const EdgeInsets.symmetric(horizontal: 10),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(6),
                      ),
                      minimumSize: const Size(48, 32),
                    ),
                    child: const Text('THỬ LẠI', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold)),
                  ),
                ),
              ),
            ] else if (status == NetworkStatus.reconnecting) ...[
              const SizedBox(width: 8),
              const SizedBox(
                width: 14,
                height: 14,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  valueColor: AlwaysStoppedAnimation(EsportsColors.stateWarning),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  _BannerVisualConfig _getBannerConfig() {
    switch (status) {
      case NetworkStatus.offline:
        return const _BannerVisualConfig(
          icon: Icons.wifi_off_rounded,
          iconColor: EsportsColors.stateDanger,
          borderColor: EsportsColors.stateDanger,
          gradientColors: [Color(0xFF2A0F11), Color(0xFF451317)],
          title: 'MẤT KẾT NỐI MẠNG',
          subtitle: 'Dữ liệu cục bộ được bảo vệ an toàn. Đang chờ kết nối...',
        );
      case NetworkStatus.reconnecting:
        return const _BannerVisualConfig(
          icon: Icons.sync_rounded,
          iconColor: EsportsColors.stateWarning,
          borderColor: EsportsColors.stateWarning,
          gradientColors: [Color(0xFF291A07), Color(0xFF4A2F0F)],
          title: 'ĐANG KHÔI PHỤC PHIÊN KẾT NỐI...',
          subtitle: 'Hệ thống đang đồng bộ lại trạng thái phòng thi đấu.',
        );
      case NetworkStatus.online:
        return const _BannerVisualConfig(
          icon: Icons.check_circle_outline_rounded,
          iconColor: EsportsColors.stateSuccess,
          borderColor: EsportsColors.stateSuccess,
          gradientColors: [Color(0xFF072418), Color(0xFF0F422D)],
          title: 'KẾT NỐI ỔN ĐỊNH',
          subtitle: 'Đã sẵn sàng nhận lệnh thi đấu và cập nhật tỉ số.',
        );
    }
  }
}

class _BannerVisualConfig {
  final IconData icon;
  final Color iconColor;
  final Color borderColor;
  final List<Color> gradientColors;
  final String title;
  final String? subtitle;

  const _BannerVisualConfig({
    required this.icon,
    required this.iconColor,
    required this.borderColor,
    required this.gradientColors,
    required this.title,
    this.subtitle,
  });
}
