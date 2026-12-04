import 'package:flutter/material.dart';

/// Pool Dashboard color palette - Purple theme
class PoolColors {
  PoolColors._();

  // Purple palette
  static const Color purple50 = Color(0xFFFAF5FF);
  static const Color purple100 = Color(0xFFF3E8FF);
  static const Color purple200 = Color(0xFFE9D5FF);
  static const Color purple300 = Color(0xFFD8B4FE);
  static const Color purple400 = Color(0xFFC084FC);
  static const Color purple500 = Color(0xFFA855F7);
  static const Color purple600 = Color(0xFF9333EA);
  static const Color purple700 = Color(0xFF7E22CE);
  static const Color purple800 = Color(0xFF6B21A8);
  static const Color purple900 = Color(0xFF581C87);

  // Primary - mapped from purple palette
  static const Color primary = purple600;
  static const Color primaryLight = purple500;
  static const Color primaryDark = purple700;
  static const Color primaryHover = purple700;

  // Semantic colors from purple
  static const Color background = purple50;
  static const Color border = purple200;
  static const Color focusRing = purple500;
  static const Color button = purple600;
  static const Color link = purple600;
  static const Color hover = purple700;
  static const Color heading = purple800;

  // Secondary - keeping green for contrast
  static const Color secondary = Color(0xFF10B981);
  static const Color secondaryLight = Color(0xFF34D399);
  static const Color secondaryDark = Color(0xFF059669);

  // Status colors
  static const Color success = Color(0xFF22C55E);
  static const Color warning = Color(0xFFF59E0B);
  static const Color error = Color(0xFFEF4444);
  static const Color info = Color(0xFF3B82F6);

  // Neutral colors - Light theme
  static const Color backgroundLight = purple50;
  static const Color surfaceLight = Color(0xFFFFFFFF);
  static const Color textPrimaryLight = purple800;
  static const Color textSecondaryLight = Color(0xFF64748B);
  static const Color dividerLight = purple200;

  // Neutral colors - Dark theme
  static const Color backgroundDark = Color(0xFF1A0A2E);
  static const Color surfaceDark = Color(0xFF2D1B4E);
  static const Color textPrimaryDark = Color(0xFFF8FAFC);
  static const Color textSecondaryDark = Color(0xFF94A3B8);
  static const Color dividerDark = purple900;

  // Online/Offline status
  static const Color online = Color(0xFF22C55E);
  static const Color offline = Color(0xFF6B7280);

  // Block status colors
  static const Color blockPending = Color(0xFFF59E0B);
  static const Color blockConfirmed = Color(0xFF22C55E);
  static const Color blockOrphaned = Color(0xFFEF4444);
}
