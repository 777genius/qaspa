import 'package:flutter/material.dart';

import '../theme/pool_colors.dart';

/// Status indicator types
enum StatusType {
  online,
  offline,
  pending,
  confirmed,
  failed,
  warning,
}

/// A small indicator showing status
class StatusIndicator extends StatelessWidget {
  final StatusType status;
  final String? label;
  final double size;
  final bool showPulse;

  const StatusIndicator({
    super.key,
    required this.status,
    this.label,
    this.size = 8,
    this.showPulse = false,
  });

  Color get _color {
    switch (status) {
      case StatusType.online:
      case StatusType.confirmed:
        return PoolColors.success;
      case StatusType.offline:
        return PoolColors.offline;
      case StatusType.pending:
      case StatusType.warning:
        return PoolColors.warning;
      case StatusType.failed:
        return PoolColors.error;
    }
  }

  @override
  Widget build(BuildContext context) {
    final indicator = Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: _color,
        shape: BoxShape.circle,
        boxShadow: showPulse && (status == StatusType.online || status == StatusType.confirmed)
            ? [
                BoxShadow(
                  color: _color.withValues(alpha: 0.4),
                  blurRadius: 8,
                  spreadRadius: 2,
                ),
              ]
            : null,
      ),
    );

    if (label == null) return indicator;

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        indicator,
        const SizedBox(width: 6),
        Text(
          label!,
          style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: _color,
                fontWeight: FontWeight.w500,
              ),
        ),
      ],
    );
  }
}

/// A chip showing status with background
class StatusChip extends StatelessWidget {
  final StatusType status;
  final String label;

  const StatusChip({
    super.key,
    required this.status,
    required this.label,
  });

  Color get _color {
    switch (status) {
      case StatusType.online:
      case StatusType.confirmed:
        return PoolColors.success;
      case StatusType.offline:
        return PoolColors.offline;
      case StatusType.pending:
      case StatusType.warning:
        return PoolColors.warning;
      case StatusType.failed:
        return PoolColors.error;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: _color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelSmall?.copyWith(
              color: _color,
              fontWeight: FontWeight.w600,
            ),
      ),
    );
  }
}
