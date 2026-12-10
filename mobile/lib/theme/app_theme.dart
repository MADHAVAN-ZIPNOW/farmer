import 'package:flutter/material.dart';

/// Brand colors of FarmerApp. The product spec gives none, so they are
/// defined here once and every screen reads them through [AppTheme].
abstract final class AppColors {
  /// Field green: primary actions and app bar accents.
  static const Color primary = Color(0xFF2E7D32);

  /// Harvest amber: secondary highlights.
  static const Color secondary = Color(0xFFB26A00);

  /// Soil red: error messages and invalid fields.
  static const Color error = Color(0xFFB3261E);

  /// Warm off-white page background.
  static const Color background = Color(0xFFF7F8F2);
}

/// Material 3 theme shared by all screens.
abstract final class AppTheme {
  static ThemeData light() {
    final ColorScheme scheme = ColorScheme.fromSeed(
      seedColor: AppColors.primary,
      secondary: AppColors.secondary,
      error: AppColors.error,
      surface: AppColors.background,
    );
    return ThemeData(
      colorScheme: scheme,
      scaffoldBackgroundColor: AppColors.background,
      useMaterial3: true,
      inputDecorationTheme: const InputDecorationTheme(
        border: OutlineInputBorder(),
      ),
    );
  }
}
