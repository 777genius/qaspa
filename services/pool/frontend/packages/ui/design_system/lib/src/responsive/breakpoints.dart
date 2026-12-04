import 'package:flutter/widgets.dart';

/// Responsive breakpoints for the Pool Dashboard
class Breakpoints {
  Breakpoints._();

  /// Mobile: 0 - 599
  static const double mobile = 600;

  /// Tablet: 600 - 1023
  static const double tablet = 1024;

  /// Desktop: 1024+
  static const double desktop = 1024;

  /// Large desktop: 1440+
  static const double largeDesktop = 1440;
}

/// Screen size categories
enum ScreenSize {
  mobile,
  tablet,
  desktop,
  largeDesktop,
}

/// Extension to get screen size from BuildContext
extension ScreenSizeExtension on BuildContext {
  ScreenSize get screenSize {
    final width = MediaQuery.sizeOf(this).width;
    if (width < Breakpoints.mobile) return ScreenSize.mobile;
    if (width < Breakpoints.tablet) return ScreenSize.tablet;
    if (width < Breakpoints.largeDesktop) return ScreenSize.desktop;
    return ScreenSize.largeDesktop;
  }

  bool get isMobile => screenSize == ScreenSize.mobile;
  bool get isTablet => screenSize == ScreenSize.tablet;
  bool get isDesktop => screenSize == ScreenSize.desktop || screenSize == ScreenSize.largeDesktop;
  bool get isLargeDesktop => screenSize == ScreenSize.largeDesktop;

  double get screenWidth => MediaQuery.sizeOf(this).width;
  double get screenHeight => MediaQuery.sizeOf(this).height;
}

/// Responsive value selector
class ResponsiveValue<T> {
  final T mobile;
  final T? tablet;
  final T? desktop;
  final T? largeDesktop;

  const ResponsiveValue({
    required this.mobile,
    this.tablet,
    this.desktop,
    this.largeDesktop,
  });

  T resolve(BuildContext context) {
    switch (context.screenSize) {
      case ScreenSize.mobile:
        return mobile;
      case ScreenSize.tablet:
        return tablet ?? mobile;
      case ScreenSize.desktop:
        return desktop ?? tablet ?? mobile;
      case ScreenSize.largeDesktop:
        return largeDesktop ?? desktop ?? tablet ?? mobile;
    }
  }
}
