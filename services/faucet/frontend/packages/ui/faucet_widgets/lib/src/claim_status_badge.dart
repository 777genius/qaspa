import 'package:design_system/design_system.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:flutter/material.dart';

/// Badge displaying claim status.
class ClaimStatusBadge extends StatelessWidget {
  const ClaimStatusBadge({
    super.key,
    required this.status,
    this.size = ClaimStatusBadgeSize.medium,
  });

  final ClaimStatus status;
  final ClaimStatusBadgeSize size;

  @override
  Widget build(BuildContext context) {
    final (backgroundColor, textColor, icon) = _getStatusStyle();

    final (fontSize, iconSize, padding) = switch (size) {
      ClaimStatusBadgeSize.small => (
          11.0,
          12.0,
          const EdgeInsets.symmetric(horizontal: 6, vertical: 2)
        ),
      ClaimStatusBadgeSize.medium => (
          12.0,
          14.0,
          const EdgeInsets.symmetric(horizontal: 8, vertical: 4)
        ),
      ClaimStatusBadgeSize.large => (
          14.0,
          16.0,
          const EdgeInsets.symmetric(horizontal: 12, vertical: 6)
        ),
    };

    return Container(
      padding: padding,
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(AppRadii.sm),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, color: textColor, size: iconSize),
          const SizedBox(width: 4),
          Text(
            status.displayName,
            style: TextStyle(
              color: textColor,
              fontSize: fontSize,
              fontWeight: FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }

  (Color, Color, IconData) _getStatusStyle() {
    return switch (status) {
      ClaimStatus.pending => (
          Colors.orange.withValues(alpha: 0.1),
          Colors.orange,
          Icons.schedule,
        ),
      ClaimStatus.processing => (
          Colors.blue.withValues(alpha: 0.1),
          Colors.blue,
          Icons.sync,
        ),
      ClaimStatus.submitted => (
          Colors.blue.withValues(alpha: 0.1),
          Colors.blue,
          Icons.send,
        ),
      ClaimStatus.completed => (
          AppColors.success.withValues(alpha: 0.1),
          AppColors.success,
          Icons.check_circle,
        ),
      ClaimStatus.failed => (
          AppColors.error.withValues(alpha: 0.1),
          AppColors.error,
          Icons.error,
        ),
      ClaimStatus.rejected => (
          AppColors.error.withValues(alpha: 0.1),
          AppColors.error,
          Icons.block,
        ),
    };
  }
}

enum ClaimStatusBadgeSize { small, medium, large }
