import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:design_system/design_system.dart';
import 'package:pool_domain/pool_domain.dart';
import '../stores/miner_detail_store.dart';

class MinerStatsCard extends StatelessWidget {
  final MinerDetailStore store;

  const MinerStatsCard({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    return Observer(
      builder: (_) {
        final miner = store.minerDetail;
        if (miner == null) return const SizedBox.shrink();

        return Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                MinerStatusRow(isOnline: miner.isOnline, isStealth: miner.isStealth),
                const SizedBox(height: 16),
                MinerStatsGrid(miner: miner),
              ],
            ),
          ),
        );
      },
    );
  }
}

class MinerStatusRow extends StatelessWidget {
  final bool isOnline;
  final bool isStealth;

  const MinerStatusRow({super.key, required this.isOnline, required this.isStealth});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        StatusIndicator(
          status: isOnline ? StatusType.online : StatusType.offline,
          label: isOnline ? 'Online' : 'Offline',
          showPulse: isOnline,
        ),
        const SizedBox(width: 12),
        if (isStealth)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            decoration: BoxDecoration(
              color: PoolColors.primary.withAlpha(25),
              borderRadius: BorderRadius.circular(6),
            ),
            child: Text(
              'Stealth',
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                    color: PoolColors.primary,
                    fontWeight: FontWeight.w600,
                  ),
            ),
          ),
      ],
    );
  }
}

class MinerStatsGrid extends StatelessWidget {
  final MinerDetail miner;

  const MinerStatsGrid({super.key, required this.miner});

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 24,
      runSpacing: 16,
      children: [
        MinerStatItem(
          label: 'Current Hashrate',
          value: Hashrate(miner.currentHashrate).format(),
          icon: Icons.speed,
          semanticLabel: 'Current hashrate',
          trailing: TrendIndicator(
            current: miner.currentHashrate,
            average: miner.averageHashrate24h,
          ),
          onTap: () => _copyValue(context, 'Hashrate', Hashrate(miner.currentHashrate).format()),
        ),
        MinerStatItem(
          label: 'Avg 24h',
          value: Hashrate(miner.averageHashrate24h).format(),
          icon: Icons.trending_up,
          semanticLabel: 'Average hashrate over 24 hours',
          onTap: () => _copyValue(context, 'Avg 24h', Hashrate(miner.averageHashrate24h).format()),
        ),
        MinerStatItem(
          label: 'Workers',
          value: miner.activeWorkers.toString(),
          icon: Icons.computer,
          semanticLabel: 'Active workers count',
        ),
        MinerStatItem(
          label: 'Balance',
          value: _formatBalance(miner.balance),
          icon: Icons.account_balance_wallet,
          semanticLabel: 'Current balance',
          onTap: () => _copyValue(context, 'Balance', _formatBalance(miner.balance)),
        ),
        MinerStatItem(
          label: 'Total Earned',
          value: _formatBalance(miner.totalEarned),
          icon: Icons.savings,
          semanticLabel: 'Total earnings',
          onTap: () => _copyValue(context, 'Total Earned', _formatBalance(miner.totalEarned)),
        ),
        MinerStatItem(
          label: 'Blocks Found',
          value: miner.blocksFound.toString(),
          icon: Icons.view_in_ar,
          semanticLabel: 'Blocks found count',
        ),
      ],
    );
  }

  void _copyValue(BuildContext context, String label, String value) {
    HapticFeedback.lightImpact();
    Clipboard.setData(ClipboardData(text: value));
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('$label copied'),
        duration: const Duration(seconds: 2),
      ),
    );
  }

  String _formatBalance(String sompi) {
    final value = BigInt.tryParse(sompi) ?? BigInt.zero;
    final qas = value.toDouble() / 100000000;
    return '${qas.toStringAsFixed(2)} QAS';
  }
}

class MinerStatItem extends StatelessWidget {
  final String label;
  final String value;
  final IconData icon;
  final String? semanticLabel;
  final Widget? trailing;
  final VoidCallback? onTap;

  const MinerStatItem({
    super.key,
    required this.label,
    required this.value,
    required this.icon,
    this.semanticLabel,
    this.trailing,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final content = SizedBox(
      width: 150,
      child: Row(
        children: [
          Icon(
            icon,
            size: 20,
            color: Theme.of(context).colorScheme.primary,
            semanticLabel: semanticLabel,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(label, style: Theme.of(context).textTheme.bodySmall),
                    ),
                    if (trailing != null) trailing!,
                  ],
                ),
                Text(value, style: Theme.of(context).textTheme.titleMedium),
              ],
            ),
          ),
        ],
      ),
    );

    if (onTap == null) return content;

    return Tooltip(
      message: 'Tap to copy',
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(8),
        child: Padding(
          padding: const EdgeInsets.all(4),
          child: content,
        ),
      ),
    );
  }
}

/// Shows trend indicator (up/down arrow with percentage)
class TrendIndicator extends StatelessWidget {
  final double current;
  final double average;

  const TrendIndicator({
    super.key,
    required this.current,
    required this.average,
  });

  @override
  Widget build(BuildContext context) {
    if (average == 0) return const SizedBox.shrink();

    final percentChange = ((current - average) / average) * 100;
    final isUp = percentChange >= 0;
    final absPercent = percentChange.abs();

    if (absPercent < 1) return const SizedBox.shrink();

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(
          isUp ? Icons.arrow_upward : Icons.arrow_downward,
          size: 12,
          color: isUp ? PoolColors.success : PoolColors.error,
          semanticLabel: isUp ? 'Trending up' : 'Trending down',
        ),
        Text(
          '${absPercent.toStringAsFixed(0)}%',
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: isUp ? PoolColors.success : PoolColors.error,
                fontWeight: FontWeight.w600,
              ),
        ),
      ],
    );
  }
}
