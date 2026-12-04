import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:design_system/design_system.dart';
import 'package:pool_domain/pool_domain.dart';
import 'package:timeago/timeago.dart' as timeago;
import '../stores/miner_detail_store.dart';
import 'empty_state.dart';
import 'worker_detail_sheet.dart';

class WorkersList extends StatelessWidget {
  final MinerDetailStore store;

  const WorkersList({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    return Observer(
      builder: (_) {
        final miner = store.minerDetail;
        if (miner == null) return const SizedBox.shrink();

        if (miner.workers.isEmpty) {
          return RefreshIndicator(
            onRefresh: store.refresh,
            child: const SingleChildScrollView(
              physics: AlwaysScrollableScrollPhysics(),
              child: EmptyState(
                icon: Icons.computer_outlined,
                title: 'No workers connected',
                subtitle: 'Connect your mining software to start seeing workers here',
              ),
            ),
          );
        }

        return RefreshIndicator(
          onRefresh: store.refresh,
          child: ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: miner.workers.length,
            itemBuilder: (context, index) {
              return AnimatedListItem(
                index: index,
                child: WorkerCard(
                  worker: miner.workers[index],
                  onTap: () => _showWorkerDetail(context, miner.workers[index]),
                ),
              );
            },
          ),
        );
      },
    );
  }

  void _showWorkerDetail(BuildContext context, MinerWorker worker) {
    HapticFeedback.mediumImpact();
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => WorkerDetailSheet(worker: worker),
    );
  }
}

class WorkerCard extends StatelessWidget {
  final MinerWorker worker;
  final VoidCallback? onTap;

  const WorkerCard({super.key, required this.worker, this.onTap});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        onTap: onTap,
        leading: CircleAvatar(
          backgroundColor: worker.isOnline
              ? PoolColors.success.withAlpha(30)
              : PoolColors.offline.withAlpha(30),
          child: Icon(
            Icons.computer,
            color: worker.isOnline ? PoolColors.success : PoolColors.offline,
            semanticLabel: worker.isOnline ? 'Worker online' : 'Worker offline',
          ),
        ),
        title: Row(
          children: [
            Expanded(child: Text(worker.name)),
            StatusIndicator(
              status: worker.isOnline ? StatusType.online : StatusType.offline,
              label: worker.isOnline ? 'Online' : 'Offline',
              showPulse: worker.isOnline,
            ),
          ],
        ),
        subtitle: Row(
          children: [
            Expanded(child: Text(Hashrate(worker.hashrate).format())),
            if (worker.lastShareAt != null)
              Text(
                _formatTimeAgo(worker.lastShareAt!),
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
              ),
          ],
        ),
        trailing: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.check_circle,
                  size: 12,
                  color: PoolColors.success,
                  semanticLabel: 'Accepted shares',
                ),
                const SizedBox(width: 4),
                Text('${worker.sharesAccepted}'),
              ],
            ),
            const SizedBox(height: 4),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.cancel,
                  size: 12,
                  color: PoolColors.error,
                  semanticLabel: 'Rejected shares',
                ),
                const SizedBox(width: 4),
                Text(
                  '${worker.sharesRejected}',
                  style: TextStyle(color: PoolColors.error, fontSize: 12),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  String _formatTimeAgo(String isoDate) {
    try {
      final date = DateTime.parse(isoDate);
      return timeago.format(date);
    } catch (e) {
      return isoDate;
    }
  }
}
