import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import 'package:pool_domain/pool_domain.dart';

class BlockListTile extends StatelessWidget {
  final PoolBlock block;

  const BlockListTile({super.key, required this.block});

  @override
  Widget build(BuildContext context) {
    final statusColor = switch (block.status) {
      BlockStatus.pending => PoolColors.warning,
      BlockStatus.confirmed => PoolColors.success,
      BlockStatus.orphaned => PoolColors.error,
      BlockStatus.rejected => PoolColors.error,
    };

    final reward = Amount.fromSompiString(block.reward);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.view_in_ar, color: statusColor, size: 20),
                const SizedBox(width: 8),
                Expanded(
                  child: GestureDetector(
                    onTap: () => _copyHash(context),
                    child: Text(
                      block.shortHash,
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                            fontFamily: 'monospace',
                          ),
                    ),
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
                    block.status.name.toUpperCase(),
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
                _InfoChip(
                  icon: Icons.numbers,
                  label: 'DAA',
                  value: block.daaScore,
                ),
                const SizedBox(width: 16),
                _InfoChip(
                  icon: Icons.monetization_on,
                  label: 'Reward',
                  value: reward.formatCompact(),
                ),
                const SizedBox(width: 16),
                _InfoChip(
                  icon: Icons.verified,
                  label: 'Confirmations',
                  value: '${block.confirmations}',
                ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Icon(
                  Icons.person,
                  size: 14,
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
                const SizedBox(width: 4),
                Text(
                  block.workerName ?? block.minerId,
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                const Spacer(),
                Icon(
                  Icons.access_time,
                  size: 14,
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
                const SizedBox(width: 4),
                Text(
                  _formatDate(block.foundAtDateTime),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  void _copyHash(BuildContext context) {
    Clipboard.setData(ClipboardData(text: block.hash));
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Block hash copied'),
        duration: Duration(seconds: 2),
      ),
    );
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

class _InfoChip extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;

  const _InfoChip({
    required this.icon,
    required this.label,
    required this.value,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(
          icon,
          size: 14,
          color: Theme.of(context).colorScheme.onSurfaceVariant,
        ),
        const SizedBox(width: 4),
        Text(
          value,
          style: Theme.of(context).textTheme.bodySmall?.copyWith(
                fontWeight: FontWeight.w500,
              ),
        ),
      ],
    );
  }
}
