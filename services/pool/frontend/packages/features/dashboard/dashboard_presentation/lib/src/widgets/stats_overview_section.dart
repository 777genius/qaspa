import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:design_system/design_system.dart';
import '../stores/dashboard_store.dart';

class StatsOverviewSection extends StatelessWidget {
  final DashboardStore store;

  const StatsOverviewSection({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    final isDesktop = context.isDesktop;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Pool Statistics',
          style: Theme.of(context).textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.bold,
              ),
        ),
        const SizedBox(height: 16),
        isDesktop
            ? _DesktopStatsGrid(store: store)
            : _MobileStatsGrid(store: store),
      ],
    );
  }
}

class _DesktopStatsGrid extends StatelessWidget {
  final DashboardStore store;

  const _DesktopStatsGrid({required this.store});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(child: _HashrateCard(store: store)),
        const SizedBox(width: 16),
        Expanded(child: _MinersCard(store: store)),
        const SizedBox(width: 16),
        Expanded(child: _BlocksCard(store: store)),
        const SizedBox(width: 16),
        Expanded(child: _SharesCard(store: store)),
      ],
    );
  }
}

class _MobileStatsGrid extends StatelessWidget {
  final DashboardStore store;

  const _MobileStatsGrid({required this.store});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Row(
          children: [
            Expanded(child: _HashrateCard(store: store)),
            const SizedBox(width: 12),
            Expanded(child: _MinersCard(store: store)),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(child: _BlocksCard(store: store)),
            const SizedBox(width: 12),
            Expanded(child: _SharesCard(store: store)),
          ],
        ),
      ],
    );
  }
}

class _HashrateCard extends StatelessWidget {
  final DashboardStore store;

  const _HashrateCard({required this.store});

  @override
  Widget build(BuildContext context) {
    return Observer(
      builder: (_) => StatCard(
        label: 'Pool Hashrate',
        value: store.poolHashrate.format(),
        icon: Icons.speed,
        iconColor: PoolColors.primary,
      ),
    );
  }
}

class _MinersCard extends StatelessWidget {
  final DashboardStore store;

  const _MinersCard({required this.store});

  @override
  Widget build(BuildContext context) {
    return Observer(
      builder: (_) => StatCard(
        label: 'Connected Miners',
        value: '${store.connectedMiners}',
        icon: Icons.people,
        iconColor: PoolColors.secondary,
      ),
    );
  }
}

class _BlocksCard extends StatelessWidget {
  final DashboardStore store;

  const _BlocksCard({required this.store});

  @override
  Widget build(BuildContext context) {
    return Observer(
      builder: (_) => StatCard(
        label: 'Blocks Found',
        value: '${store.blocksFound}',
        icon: Icons.view_in_ar,
        iconColor: PoolColors.success,
      ),
    );
  }
}

class _SharesCard extends StatelessWidget {
  final DashboardStore store;

  const _SharesCard({required this.store});

  @override
  Widget build(BuildContext context) {
    return Observer(
      builder: (_) {
        final stats = store.stats;
        final accepted = stats?.sharesAccepted ?? 0;
        final rejected = stats?.sharesRejected ?? 0;
        final total = accepted + rejected;
        final rate = total > 0 ? (accepted / total * 100).toStringAsFixed(1) : '0';

        return StatCard(
          label: 'Share Rate',
          value: '$rate%',
          icon: Icons.check_circle_outline,
          iconColor: PoolColors.info,
          trailing: Text(
            '$accepted / $total',
            style: Theme.of(context).textTheme.bodySmall,
          ),
        );
      },
    );
  }
}
