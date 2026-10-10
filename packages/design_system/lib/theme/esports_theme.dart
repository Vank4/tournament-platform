import 'package:flutter/material.dart';
import '../tokens/colors.dart';
import '../tokens/typography.dart';
import '../tokens/spacing.dart';

/// Chủ đề (Theme) chính thức cho toàn bộ ứng dụng Flutter trong hệ sinh thái.
class EsportsTheme {
  EsportsTheme._();

  static ThemeData get darkTheme {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      scaffoldBackgroundColor: EsportsColors.surfaceZ0,
      primaryColor: EsportsColors.primaryCyan,
      
      // Color Scheme
      colorScheme: const ColorScheme.dark(
        primary: EsportsColors.primaryCyan,
        secondary: EsportsColors.secondaryViolet,
        surface: EsportsColors.surfaceZ1,
        background: EsportsColors.surfaceZ0,
        error: EsportsColors.stateDanger,
        onPrimary: EsportsColors.surfaceZ0,
        onSecondary: Colors.white,
        onSurface: EsportsColors.textPrimary,
        onBackground: EsportsColors.textPrimary,
        onError: Colors.white,
      ),

      // AppBar Theme
      appBarTheme: AppBarTheme(
        backgroundColor: EsportsColors.surfaceZ0,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: EsportsTypography.titleLarge,
        iconTheme: const IconThemeData(color: EsportsColors.textPrimary),
      ),

      // Card Theme
      cardTheme: CardTheme(
        color: EsportsColors.surfaceZ1,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: EsportsSpacing.roundedLg,
          side: const BorderSide(color: EsportsColors.border, width: 1),
        ),
        margin: const EdgeInsets.symmetric(vertical: EsportsSpacing.sm),
      ),

      // ElevatedButton (CTA chính)
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: EsportsColors.primaryCyan,
          foregroundColor: EsportsColors.surfaceZ0,
          textStyle: EsportsTypography.titleMedium.copyWith(
            color: EsportsColors.surfaceZ0,
            fontWeight: FontWeight.w700,
          ),
          padding: const EdgeInsets.symmetric(
            horizontal: EsportsSpacing.xl,
            vertical: EsportsSpacing.md,
          ),
          shape: RoundedRectangleBorder(
            borderRadius: EsportsSpacing.roundedMd,
          ),
          elevation: 0,
        ),
      ),

      // OutlinedButton
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: EsportsColors.textPrimary,
          side: const BorderSide(color: EsportsColors.border, width: 1.5),
          textStyle: EsportsTypography.titleMedium,
          padding: const EdgeInsets.symmetric(
            horizontal: EsportsSpacing.xl,
            vertical: EsportsSpacing.md,
          ),
          shape: RoundedRectangleBorder(
            borderRadius: EsportsSpacing.roundedMd,
          ),
        ),
      ),

      // BottomSheet Theme (Z2 Elevated)
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: EsportsColors.surfaceZ2,
        modalBackgroundColor: EsportsColors.surfaceZ2,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(EsportsSpacing.radiusXl)),
        ),
        elevation: 10,
      ),

      // Divider Theme
      dividerTheme: const DividerThemeData(
        color: EsportsColors.border,
        thickness: 1,
        space: EsportsSpacing.lg,
      ),
    );
  }
}
