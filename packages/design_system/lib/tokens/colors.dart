import 'package:flutter/material.dart';

/// Bảng mã màu tiêu chuẩn Esports cao cấp cho Tournament Platform.
/// Ánh xạ 1:1 với Section 6.1 trong Dev_Frontend_Work_Package_v2.2.
class EsportsColors {
  EsportsColors._();

  // --- v2.2 Foundation & Surfaces (Phân tầng depth) ---
  /// bg.canvas (#060913): Global dark canvas nền sâu nhất
  static const Color bgCanvas = Color(0xFF060913);

  /// bg.surface (#0B1220): Main panels / cards thẻ nội dung
  static const Color bgSurface = Color(0xFF0B1220);

  /// bg.elevated (#111A2E): Modal / dropdown / elevated containers
  static const Color bgElevated = Color(0xFF111A2E);

  /// stroke.subtle (#22304A): Viền thẻ, đường kẻ phân cách
  static const Color strokeSubtle = Color(0xFF22304A);

  /// Viền sáng khi active, focus hoặc chọn thẻ
  static const Color borderActive = Color(0xFF22D3EE);

  // --- v2.2 Brand & Accents ---
  /// accent.primary (#22D3EE): Primary CTA / năng lượng thi đấu chính (Cyber Cyan)
  static const Color accentPrimary = Color(0xFF22D3EE);

  /// accent.secondary (#8B5CF6): Competitive / Event accent (Neon Violet)
  static const Color accentSecondary = Color(0xFF8B5CF6);

  // --- v2.2 Status & Feedback ---
  /// status.success (#22C55E): Hợp lệ, đã check-in, kết quả Final
  static const Color statusSuccess = Color(0xFF22C55E);

  /// status.warning (#F59E0B): Chú ý, sắp hết giờ T-3h, consolidation
  static const Color statusWarning = Color(0xFFF59E0B);

  /// status.danger (#EF4444): Tranh chấp (disputed), lỗi, hủy giải, cấm thi đấu
  static const Color statusDanger = Color(0xFFEF4444);

  // --- v2.2 Competitive Prestige (Podium & Vinh danh) ---
  /// rank.1 (#F6C453): Top 1 Gold prestige (50% Quỹ thưởng)
  static const Color rank1Gold = Color(0xFFF6C453);

  /// rank.2 (#C7D2E0): Top 2 Silver prestige (30% Quỹ thưởng)
  static const Color rank2Silver = Color(0xFFC7D2E0);

  /// rank.3 (#C8875A): Top 3 Bronze prestige (20% Quỹ thưởng)
  static const Color rank3Bronze = Color(0xFFC8875A);

  // --- v2.2 Typography Colors ---
  /// text.primary (#F8FAFC)
  static const Color textPrimary = Color(0xFFF8FAFC);

  /// text.secondary (#CBD5E1)
  static const Color textSecondary = Color(0xFFCBD5E1);

  /// text.muted (#94A3B8)
  static const Color textMuted = Color(0xFF94A3B8);

  /// text.disabled (#475569)
  static const Color textDisabled = Color(0xFF475569);

  // --- Backward Compatibility Aliases (tương thích code cũ) ---
  static const Color surfaceZ0 = bgCanvas;
  static const Color surfaceZ1 = bgSurface;
  static const Color surfaceZ2 = bgElevated;
  static const Color border = strokeSubtle;
  static const Color primaryCyan = accentPrimary;
  static const Color secondaryViolet = accentSecondary;
  static const Color stateOpen = Color(0xFF6366F1);
  static const Color stateWarning = statusWarning;
  static const Color stateSuccess = statusSuccess;
  static const Color stateLive = Color(0xFF06B6D4);
  static const Color stateProvisional = Color(0xFFA855F7);
  static const Color stateDanger = statusDanger;
  static const Color goldWinner = rank1Gold;

  // --- Gradients Thể Thao Điện Tử Đỉnh Cao ---
  static const LinearGradient primaryGradient = LinearGradient(
    colors: [Color(0xFF22D3EE), Color(0xFF0284C7)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient cardGradient = LinearGradient(
    colors: [Color(0xFF0B1220), Color(0xFF111A2E)],
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
  );

  static const LinearGradient rank1GoldGradient = LinearGradient(
    colors: [Color(0xFFFDE68A), Color(0xFFF6C453), Color(0xFFD97706)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient rank2SilverGradient = LinearGradient(
    colors: [Color(0xFFF1F5F9), Color(0xFFC7D2E0), Color(0xFF64748B)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient rank3BronzeGradient = LinearGradient(
    colors: [Color(0xFFFED7AA), Color(0xFFC8875A), Color(0xFF9A3412)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient seasonHeroGradient = LinearGradient(
    colors: [Color(0xFF1E1B4B), Color(0xFF0F172A), Color(0xFF060913)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient winnerGradient = rank1GoldGradient;
}
