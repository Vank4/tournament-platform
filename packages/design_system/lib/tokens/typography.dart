import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'colors.dart';

/// Quy chuẩn phông chữ Esports cho Tournament Platform.
/// - Giao diện chung: Phông Sans hình học thể thao (Outfit / Plus Jakarta Sans).
/// - Số liệu, mã phòng, timer: BẮT BUỘC dùng Monospace (JetBrains Mono) để chống layout shift.
class EsportsTypography {
  EsportsTypography._();

  // --- Headings & Display ---
  static TextStyle get displayLarge => GoogleFonts.outfit(
        fontSize: 32,
        fontWeight: FontWeight.w800,
        letterSpacing: -0.5,
        color: EsportsColors.textPrimary,
      );

  static TextStyle get displayMedium => GoogleFonts.outfit(
        fontSize: 24,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.3,
        color: EsportsColors.textPrimary,
      );

  static TextStyle get headlineMedium => GoogleFonts.outfit(
        fontSize: 22,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.2,
        color: EsportsColors.textPrimary,
      );

  static TextStyle get headlineSmall => GoogleFonts.outfit(
        fontSize: 20,
        fontWeight: FontWeight.w700,
        color: EsportsColors.textPrimary,
      );

  static TextStyle get titleLarge => GoogleFonts.outfit(
        fontSize: 18,
        fontWeight: FontWeight.w700,
        color: EsportsColors.textPrimary,
      );

  static TextStyle get titleMedium => GoogleFonts.outfit(
        fontSize: 16,
        fontWeight: FontWeight.w600,
        color: EsportsColors.textPrimary,
      );

  static TextStyle get titleSmall => GoogleFonts.outfit(
        fontSize: 14,
        fontWeight: FontWeight.w600,
        color: EsportsColors.textPrimary,
      );

  // --- Body Text ---
  static TextStyle get bodyLarge => GoogleFonts.plusJakartaSans(
        fontSize: 15,
        fontWeight: FontWeight.w500,
        color: EsportsColors.textPrimary,
        height: 1.5,
      );

  static TextStyle get bodyMedium => GoogleFonts.plusJakartaSans(
        fontSize: 13,
        fontWeight: FontWeight.w400,
        color: EsportsColors.textSecondary,
        height: 1.4,
      );

  static TextStyle get bodySmall => GoogleFonts.plusJakartaSans(
        fontSize: 12,
        fontWeight: FontWeight.w400,
        color: EsportsColors.textMuted,
        height: 1.3,
      );

  static TextStyle get caption => GoogleFonts.plusJakartaSans(
        fontSize: 11,
        fontWeight: FontWeight.w500,
        color: EsportsColors.textMuted,
      );

  // --- Labels & Badges ---
  static TextStyle get labelLarge => GoogleFonts.plusJakartaSans(
        fontSize: 13,
        fontWeight: FontWeight.w700,
        letterSpacing: 0.5,
        color: EsportsColors.textPrimary,
      );

  static TextStyle get labelMedium => GoogleFonts.plusJakartaSans(
        fontSize: 11,
        fontWeight: FontWeight.w600,
        letterSpacing: 0.5,
        color: EsportsColors.textPrimary,
      );

  static TextStyle get labelSmall => GoogleFonts.plusJakartaSans(
        fontSize: 10,
        fontWeight: FontWeight.w600,
        letterSpacing: 0.3,
        color: EsportsColors.textSecondary,
      );

  // --- Monospace Data Styles (BẮT BUỘC CHO COUNTDOWN, VÍ V, ROOM ID, SCORE) ---
  /// Dùng cho số liệu lớn (Ví dụ: "52,000 V")
  static TextStyle get numericLarge => GoogleFonts.jetBrainsMono(
        fontSize: 22,
        fontWeight: FontWeight.w800,
        letterSpacing: 0.5,
        color: EsportsColors.textPrimary,
      );

  /// Dùng cho số liệu vừa (Ví dụ: "400 V", "14/16")
  static TextStyle get numericMedium => GoogleFonts.jetBrainsMono(
        fontSize: 14,
        fontWeight: FontWeight.w700,
        color: EsportsColors.textPrimary,
      );

  /// Dùng cho số liệu nhỏ (UID, metadata)
  static TextStyle get numericSmall => GoogleFonts.jetBrainsMono(
        fontSize: 12,
        fontWeight: FontWeight.w600,
        color: EsportsColors.textMuted,
      );

  /// Dùng cho đồng hồ đếm ngược (Check-in countdown, Dispute window)
  static TextStyle get monoTimer => GoogleFonts.jetBrainsMono(
        fontSize: 20,
        fontWeight: FontWeight.w700,
        letterSpacing: 1.5,
        color: EsportsColors.primaryCyan,
      );

  /// Dùng cho số dư Ví V (ví dụ: "1.500 V", "50 V Held")
  static TextStyle get monoCurrency => GoogleFonts.jetBrainsMono(
        fontSize: 16,
        fontWeight: FontWeight.w700,
        color: EsportsColors.goldWinner,
      );

  /// Dùng cho Room ID và mật khẩu phòng Lobby
  static TextStyle get monoCode => GoogleFonts.jetBrainsMono(
        fontSize: 15,
        fontWeight: FontWeight.w600,
        letterSpacing: 2.0,
        color: EsportsColors.textPrimary,
      );

  /// Dùng cho tỉ số trận đấu (ví dụ: "2 - 1")
  static TextStyle get monoScore => GoogleFonts.jetBrainsMono(
        fontSize: 28,
        fontWeight: FontWeight.w800,
        color: EsportsColors.textPrimary,
      );
}
