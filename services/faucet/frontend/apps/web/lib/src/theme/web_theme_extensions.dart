import 'package:design_system/design_system.dart';
import 'package:flutter/material.dart';

/// Web-specific theme extensions.
extension WebThemeExtensions on ThemeData {
  /// Apply web-specific adjustments.
  ThemeData withWebAdjustments() {
    return copyWith(
      // Larger tap targets for mouse
      materialTapTargetSize: MaterialTapTargetSize.padded,

      // Scrollbar theme
      scrollbarTheme: ScrollbarThemeData(
        thumbVisibility: WidgetStateProperty.all(true),
        thickness: WidgetStateProperty.all(8),
        thumbColor: WidgetStateProperty.all(
          AppColors.primary.withValues(alpha: 0.5),
        ),
        radius: const Radius.circular(4),
      ),

      // Text selection
      textSelectionTheme: TextSelectionThemeData(
        cursorColor: AppColors.primary,
        selectionColor: AppColors.primary.withValues(alpha: 0.3),
        selectionHandleColor: AppColors.primary,
      ),
    );
  }
}
