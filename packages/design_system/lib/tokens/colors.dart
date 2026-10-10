import 'package:flutter/material.dart';

/// Bảng mã màu tiêu chuẩn Esports cao cấp cho Tournament Platform.
/// Ánh xạ 1:1 với State Machine và Design Tokens trong System Specification v1.2.
class EsportsColors {
  EsportsColors._();

  // --- Surfaces & Backgrounds (Phân lớp độ sâu Z-index) ---
  /// Z0: Nền sâu nhất toàn ứng dụng (Deep Space Obsidian)
  static const Color surfaceZ0 = Color(0xFF0B0E14);

  /// Z1: Bề mặt thẻ card, item trong danh sách (Slate Navy)
  static const Color surfaceZ1 = Color(0xFF121721);

  /// Z2: Bề mặt nổi (dialog, bottom sheet, floating action)
  static const Color surfaceZ2 = Color(0xFF1C2333);

  /// Viền thẻ và đường phân cách sắc nét (Subtle Slate)
  static const Color border = Color(0xFF263045);

  /// Viền sáng khi active hoặc focus
  static const Color borderActive = Color(0xFF38BDF8);

  // --- Brand & Accents ---
  /// Màu tương tác chính, nút CTA, viền sáng (Esports Cyan)
  static const Color primaryCyan = Color(0xFF00F2FE);

  /// Màu thương hiệu phụ, huy hiệu Captain (Cyber Violet)
  static const Color secondaryViolet = Color(0xFF8B5CF6);

  // --- Semantic State Tokens (Ánh xạ State Machine v1.2) ---
  /// FORMATION_OPEN: Giai đoạn tạo đội / vào đội tự do
  static const Color stateOpen = Color(0xFF6366F1);

  /// CONSOLIDATION: Cảnh báo sắp hết giờ gom đội, grace period
  static const Color stateWarning = Color(0xFFF59E0B);

  /// READY / CHECKED_IN: Đội hợp lệ, đã check-in thành công
  static const Color stateSuccess = Color(0xFF10B981);

  /// PLAYING: Trận đấu đang diễn ra
  static const Color stateLive = Color(0xFF06B6D4);

  /// PROVISIONAL: Kết quả tạm tính, đếm ngược dispute window
  static const Color stateProvisional = Color(0xFFA855F7);

  /// DISPUTED / ACTION_REQUIRED / No-show: Tranh chấp, cần can thiệp
  static const Color stateDanger = Color(0xFFEF4444);

  /// FINAL / COMPLETED: Đội vô địch, vinh danh giải thưởng
  static const Color goldWinner = Color(0xFFFBBF24);

  // --- Typography Colors ---
  static const Color textPrimary = Color(0xFFF8FAFC);
  static const Color textSecondary = Color(0xFF94A3B8);
  static const Color textMuted = Color(0xFF64748B);
  static const Color textDisabled = Color(0xFF475569);

  // --- Gradients ---
  static const LinearGradient primaryGradient = LinearGradient(
    colors: [Color(0xFF00F2FE), Color(0xFF4FACFE)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient cardGradient = LinearGradient(
    colors: [Color(0xFF121721), Color(0xFF181F2C)],
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
  );

  static const LinearGradient winnerGradient = LinearGradient(
    colors: [Color(0xFFF59E0B), Color(0xFFFBBF24)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
}
