import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:design_system/design_system.dart';
import 'package:pool_domain/pool_domain.dart';

class MinerListTile extends StatelessWidget {
  final Miner miner;

  const MinerListTile({super.key, required this.miner});

  @override
  Widget build(BuildContext context) {
    final balance = Amount.fromSompiString(miner.balance);

    return Card(
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: miner.isOnline
              ? PoolColors.success.withAlpha(30)
              : PoolColors.error.withAlpha(30),
          child: Icon(
            miner.isOnline ? Icons.person : Icons.person_outline,
            color: miner.isOnline ? PoolColors.success : PoolColors.error,
          ),
        ),
        title: Row(
          children: [
            Expanded(
              child: Text(
                miner.workerName,
                overflow: TextOverflow.ellipsis,
              ),
            ),
            if (miner.isStealth)
              Container(
                margin: const EdgeInsets.only(left: 8),
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: PoolColors.info.withAlpha(30),
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Text(
                  'Stealth',
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        color: PoolColors.info,
                      ),
                ),
              ),
          ],
        ),
        subtitle: Row(
          children: [
            Icon(
              Icons.speed,
              size: 14,
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
            const SizedBox(width: 4),
            Text(
              '${miner.shares24h} shares/24h',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(width: 16),
            Icon(
              Icons.account_balance_wallet,
              size: 14,
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
            const SizedBox(width: 4),
            Text(
              balance.formatCompact(),
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
        trailing: StatusIndicator(
          status: miner.isOnline ? StatusType.online : StatusType.offline,
        ),
        onTap: () {
          context.push('/miners/${miner.id}');
        },
      ),
    );
  }
}
