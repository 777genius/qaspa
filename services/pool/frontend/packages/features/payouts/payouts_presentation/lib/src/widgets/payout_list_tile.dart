import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import 'package:pool_domain/pool_domain.dart';

class PayoutListTile extends StatelessWidget {
  final Payout payout;

  const PayoutListTile({super.key, required this.payout});

  @override
  Widget build(BuildContext context) {
    final statusColor = switch (payout.status) {
      PayoutStatus.pending => PoolColors.warning,
      PayoutStatus.broadcasting => PoolColors.info,
      PayoutStatus.confirmed => PoolColors.success,
      PayoutStatus.failed => PoolColors.error,
    };

    final amount = Amount.fromSompiString(payout.amount);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(
                  payout.type == PayoutType.stealth
                      ? Icons.visibility_off
                      : Icons.payments,
                  color: PoolColors.primary,
                  size: 20,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    payout.workerName ?? payout.minerId,
                    style: Theme.of(context).textTheme.titleMedium,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: statusColor.withAlpha(30),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    payout.status.name.toUpperCase(),
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                          color: statusColor,
                          fontWeight: FontWeight.bold,
                        ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Icon(
                  Icons.monetization_on,
                  size: 16,
                  color: PoolColors.success,
                ),
                const SizedBox(width: 4),
                Text(
                  amount.formatKas(),
                  style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                        fontWeight: FontWeight.bold,
                        color: PoolColors.success,
                      ),
                ),
                const Spacer(),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                    color: PoolColors.secondary.withAlpha(30),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    payout.type == PayoutType.stealth ? 'Stealth' : 'Regular',
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                          color: PoolColors.secondary,
                        ),
                  ),
                ),
              ],
            ),
            if (payout.transactionId != null) ...[
              const SizedBox(height: 8),
              GestureDetector(
                onTap: () => _copyTxId(context),
                child: Row(
                  children: [
                    Icon(
                      Icons.receipt_long,
                      size: 14,
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Text(
                        'TX: ${payout.shortTxId}',
                        style:
                            Theme.of(context).textTheme.bodySmall?.copyWith(
                                  fontFamily: 'monospace',
                                  color: PoolColors.info,
                                ),
                      ),
                    ),
                    Icon(
                      Icons.copy,
                      size: 14,
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 8),
            Row(
              children: [
                Icon(
                  Icons.access_time,
                  size: 14,
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
                const SizedBox(width: 4),
                Text(
                  _formatDate(payout.createdAtDateTime),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  void _copyTxId(BuildContext context) {
    if (payout.transactionId != null) {
      Clipboard.setData(ClipboardData(text: payout.transactionId!));
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Transaction ID copied'),
          duration: Duration(seconds: 2),
        ),
      );
    }
  }

  String _formatDate(DateTime date) {
    final now = DateTime.now();
    final diff = now.difference(date);

    if (diff.inMinutes < 1) return 'Just now';
    if (diff.inHours < 1) return '${diff.inMinutes}m ago';
    if (diff.inDays < 1) return '${diff.inHours}h ago';
    if (diff.inDays < 7) return '${diff.inDays}d ago';

    return '${date.day}/${date.month}/${date.year}';
  }
}
