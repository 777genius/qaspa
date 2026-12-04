import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:design_system/design_system.dart';
import 'package:pool_domain/pool_domain.dart';
import '../stores/dashboard_store.dart';

class HealthStatusSection extends StatelessWidget {
  final DashboardStore store;

  const HealthStatusSection({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'System Health',
          style: Theme.of(context).textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.bold,
              ),
        ),
        const SizedBox(height: 16),
        Observer(
          builder: (_) {
            final health = store.health;
            if (health == null) {
              return const SizedBox.shrink();
            }

            return Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  children: [
                    _HealthRow(
                      label: 'Node Connection',
                      check: health.checks.node,
                    ),
                    const Divider(height: 24),
                    _HealthRow(
                      label: 'Database',
                      check: health.checks.database,
                    ),
                    const Divider(height: 24),
                    _HealthRow(
                      label: 'Redis',
                      check: health.checks.redis,
                    ),
                    const Divider(height: 24),
                    _HealthRow(
                      label: 'Block Templates',
                      check: health.checks.templates,
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ],
    );
  }
}

class _HealthRow extends StatelessWidget {
  final String label;
  final HealthCheck check;

  const _HealthRow({
    required this.label,
    required this.check,
  });

  @override
  Widget build(BuildContext context) {
    final statusType = switch (check.status) {
      CheckStatus.ok => StatusType.confirmed,
      CheckStatus.warning => StatusType.warning,
      CheckStatus.error => StatusType.failed,
    };

    final statusLabel = switch (check.status) {
      CheckStatus.ok => 'Healthy',
      CheckStatus.warning => 'Warning',
      CheckStatus.error => 'Error',
    };

    final statusColor = switch (check.status) {
      CheckStatus.ok => PoolColors.success,
      CheckStatus.warning => PoolColors.warning,
      CheckStatus.error => PoolColors.error,
    };

    String? message = check.message;
    if (check.latencyMs != null) {
      message = 'Latency: ${check.latencyMs}ms';
    }

    return Row(
      children: [
        StatusIndicator(status: statusType),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: Theme.of(context).textTheme.bodyLarge,
              ),
              if (message != null)
                Text(
                  message,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                ),
            ],
          ),
        ),
        Text(
          statusLabel,
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: statusColor,
                fontWeight: FontWeight.w500,
              ),
        ),
      ],
    );
  }
}
