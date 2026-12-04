import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import 'pool_colors.dart';

/// Pool Dashboard theme configuration - Purple theme
class PoolTheme {
  PoolTheme._();

  static ThemeData light() {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      colorScheme: ColorScheme.light(
        primary: PoolColors.primary,
        primaryContainer: PoolColors.purple100,
        secondary: PoolColors.secondary,
        secondaryContainer: PoolColors.secondaryLight,
        surface: PoolColors.surfaceLight,
        error: PoolColors.error,
        onPrimary: Colors.white,
        onSecondary: Colors.white,
        onSurface: PoolColors.textPrimaryLight,
        onError: Colors.white,
        outline: PoolColors.border,
      ),
      scaffoldBackgroundColor: PoolColors.backgroundLight,
      textTheme: _textTheme(PoolColors.textPrimaryLight),
      appBarTheme: AppBarTheme(
        backgroundColor: PoolColors.surfaceLight,
        foregroundColor: PoolColors.heading,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: GoogleFonts.inter(
          fontSize: 20,
          fontWeight: FontWeight.w600,
          color: PoolColors.heading,
        ),
      ),
      cardTheme: CardThemeData(
        color: PoolColors.surfaceLight,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(color: PoolColors.border),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: PoolColors.border,
        thickness: 1,
      ),
      chipTheme: ChipThemeData(
        backgroundColor: PoolColors.purple50,
        selectedColor: PoolColors.purple100,
        labelStyle: GoogleFonts.inter(
          fontSize: 12,
          fontWeight: FontWeight.w500,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(8),
          side: BorderSide(color: PoolColors.border),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: PoolColors.button,
          foregroundColor: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(8),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        ).copyWith(
          overlayColor: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.hovered)) {
              return PoolColors.hover.withValues(alpha: 0.1);
            }
            return null;
          }),
          backgroundColor: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.hovered)) {
              return PoolColors.hover;
            }
            return PoolColors.button;
          }),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: PoolColors.button,
          side: BorderSide(color: PoolColors.border),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(8),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: PoolColors.link,
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: BorderSide(color: PoolColors.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: BorderSide(color: PoolColors.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: BorderSide(color: PoolColors.focusRing, width: 2),
        ),
        filled: true,
        fillColor: PoolColors.surfaceLight,
      ),
      tabBarTheme: TabBarThemeData(
        labelColor: PoolColors.primary,
        unselectedLabelColor: PoolColors.textSecondaryLight,
        indicatorColor: PoolColors.primary,
        indicator: UnderlineTabIndicator(
          borderSide: BorderSide(color: PoolColors.primary, width: 2),
        ),
      ),
      navigationRailTheme: NavigationRailThemeData(
        backgroundColor: PoolColors.surfaceLight,
        selectedIconTheme: IconThemeData(color: PoolColors.primary),
        unselectedIconTheme: IconThemeData(color: PoolColors.textSecondaryLight),
        selectedLabelTextStyle: GoogleFonts.inter(
          color: PoolColors.primary,
          fontWeight: FontWeight.w600,
        ),
        unselectedLabelTextStyle: GoogleFonts.inter(
          color: PoolColors.textSecondaryLight,
        ),
        indicatorColor: PoolColors.purple100,
      ),
    );
  }

  static ThemeData dark() {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: ColorScheme.dark(
        primary: PoolColors.primaryLight,
        primaryContainer: PoolColors.purple900,
        secondary: PoolColors.secondary,
        secondaryContainer: PoolColors.secondaryDark,
        surface: PoolColors.surfaceDark,
        error: PoolColors.error,
        onPrimary: Colors.white,
        onSecondary: Colors.white,
        onSurface: PoolColors.textPrimaryDark,
        onError: Colors.white,
        outline: PoolColors.dividerDark,
      ),
      scaffoldBackgroundColor: PoolColors.backgroundDark,
      textTheme: _textTheme(PoolColors.textPrimaryDark),
      appBarTheme: AppBarTheme(
        backgroundColor: PoolColors.surfaceDark,
        foregroundColor: PoolColors.textPrimaryDark,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: GoogleFonts.inter(
          fontSize: 20,
          fontWeight: FontWeight.w600,
          color: PoolColors.textPrimaryDark,
        ),
      ),
      cardTheme: CardThemeData(
        color: PoolColors.surfaceDark,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(color: PoolColors.dividerDark),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: PoolColors.dividerDark,
        thickness: 1,
      ),
      chipTheme: ChipThemeData(
        backgroundColor: PoolColors.surfaceDark,
        selectedColor: PoolColors.purple900,
        labelStyle: GoogleFonts.inter(
          fontSize: 12,
          fontWeight: FontWeight.w500,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(8),
          side: BorderSide(color: PoolColors.dividerDark),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: PoolColors.primaryLight,
          foregroundColor: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(8),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        ).copyWith(
          backgroundColor: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.hovered)) {
              return PoolColors.primary;
            }
            return PoolColors.primaryLight;
          }),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: PoolColors.primaryLight,
          side: BorderSide(color: PoolColors.dividerDark),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(8),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: PoolColors.primaryLight,
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: BorderSide(color: PoolColors.dividerDark),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: BorderSide(color: PoolColors.dividerDark),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: BorderSide(color: PoolColors.primaryLight, width: 2),
        ),
        filled: true,
        fillColor: PoolColors.surfaceDark,
      ),
      tabBarTheme: TabBarThemeData(
        labelColor: PoolColors.primaryLight,
        unselectedLabelColor: PoolColors.textSecondaryDark,
        indicatorColor: PoolColors.primaryLight,
        indicator: UnderlineTabIndicator(
          borderSide: BorderSide(color: PoolColors.primaryLight, width: 2),
        ),
      ),
      navigationRailTheme: NavigationRailThemeData(
        backgroundColor: PoolColors.surfaceDark,
        selectedIconTheme: IconThemeData(color: PoolColors.primaryLight),
        unselectedIconTheme: IconThemeData(color: PoolColors.textSecondaryDark),
        selectedLabelTextStyle: GoogleFonts.inter(
          color: PoolColors.primaryLight,
          fontWeight: FontWeight.w600,
        ),
        unselectedLabelTextStyle: GoogleFonts.inter(
          color: PoolColors.textSecondaryDark,
        ),
        indicatorColor: PoolColors.purple900,
      ),
    );
  }

  static TextTheme _textTheme(Color textColor) {
    return TextTheme(
      displayLarge: GoogleFonts.inter(
        fontSize: 57,
        fontWeight: FontWeight.w400,
        color: textColor,
      ),
      displayMedium: GoogleFonts.inter(
        fontSize: 45,
        fontWeight: FontWeight.w400,
        color: textColor,
      ),
      displaySmall: GoogleFonts.inter(
        fontSize: 36,
        fontWeight: FontWeight.w400,
        color: textColor,
      ),
      headlineLarge: GoogleFonts.inter(
        fontSize: 32,
        fontWeight: FontWeight.w600,
        color: PoolColors.heading,
      ),
      headlineMedium: GoogleFonts.inter(
        fontSize: 28,
        fontWeight: FontWeight.w600,
        color: PoolColors.heading,
      ),
      headlineSmall: GoogleFonts.inter(
        fontSize: 24,
        fontWeight: FontWeight.w600,
        color: PoolColors.heading,
      ),
      titleLarge: GoogleFonts.inter(
        fontSize: 22,
        fontWeight: FontWeight.w500,
        color: PoolColors.heading,
      ),
      titleMedium: GoogleFonts.inter(
        fontSize: 16,
        fontWeight: FontWeight.w500,
        color: textColor,
      ),
      titleSmall: GoogleFonts.inter(
        fontSize: 14,
        fontWeight: FontWeight.w500,
        color: textColor,
      ),
      bodyLarge: GoogleFonts.inter(
        fontSize: 16,
        fontWeight: FontWeight.w400,
        color: textColor,
      ),
      bodyMedium: GoogleFonts.inter(
        fontSize: 14,
        fontWeight: FontWeight.w400,
        color: textColor,
      ),
      bodySmall: GoogleFonts.inter(
        fontSize: 12,
        fontWeight: FontWeight.w400,
        color: textColor,
      ),
      labelLarge: GoogleFonts.inter(
        fontSize: 14,
        fontWeight: FontWeight.w500,
        color: textColor,
      ),
      labelMedium: GoogleFonts.inter(
        fontSize: 12,
        fontWeight: FontWeight.w500,
        color: textColor,
      ),
      labelSmall: GoogleFonts.inter(
        fontSize: 11,
        fontWeight: FontWeight.w500,
        color: textColor,
      ),
    );
  }
}
