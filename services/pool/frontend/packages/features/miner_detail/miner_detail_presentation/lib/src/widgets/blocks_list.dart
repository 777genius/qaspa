import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:design_system/design_system.dart';
import 'package:pool_domain/pool_domain.dart';
import 'package:timeago/timeago.dart' as timeago;
import 'package:url_launcher/url_launcher.dart';
import '../stores/miner_detail_store.dart';
import 'empty_state.dart';

class BlocksList extends StatelessWidget {
  final MinerDetailStore store;

  const BlocksList({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    return Observer(
      builder: (_) {
        final miner = store.minerDetail;
        if (miner == null) return const SizedBox.shrink();

        if (miner.recentBlocks.isEmpty) {
          return RefreshIndicator(
            onRefresh: store.refresh,
            child: const SingleChildScrollView(
              physics: AlwaysScrollableScrollPhysics(),
              child: EmptyState(
                icon: Icons.view_in_ar_outlined,
                title: 'No blocks found yet',
                subtitle: 'Keep mining! Blocks you find will appear here',
              ),
            ),
          );
        }

        return RefreshIndicator(
          onRefresh: store.refresh,
          child: ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: miner.recentBlocks.length,
            itemBuilder: (context, index) {
              return AnimatedListItem(
                index: index,
                child: MinerBlockCard(block: miner.recentBlocks[index]),
              );
            },
          ),
        );
      },
    );
  }
}

class MinerBlockCard extends StatelessWidget {
  final MinerBlock block;

  const MinerBlockCard({super.key, required this.block});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: Icon(
          Icons.view_in_ar,
          color: _getStatusColor(block.status),
          semanticLabel: 'Block status: ${block.status}',
        ),
        title: Row(
          children: [
            Text('DAA: ${block.daaScore}'),
            const Spacer(),
            Text(
              _formatTimeAgo(block.foundAt),
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
            ),
          ],
        ),
        subtitle: Tooltip(
          message: 'Tap to open explorer, long-press to copy',
          child: InkWell(
            onTap: () => _openExplorer(context, block.hash),
            onLongPress: () => _copyHash(context, block.hash),
            borderRadius: BorderRadius.circular(4),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    _formatHash(block.hash),
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.primary,
                      decoration: TextDecoration.underline,
                    ),
                  ),
                  const SizedBox(width: 4),
                  Icon(
                    Icons.open_in_new,
                    size: 12,
                    color: Theme.of(context).colorScheme.primary,
                    semanticLabel: 'Open in explorer',
                  ),
                ],
              ),
            ),
          ),
        ),
        trailing: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Text(
              _formatReward(block.reward),
              style: Theme.of(context).textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.bold,
                  ),
            ),
            const SizedBox(height: 4),
            StatusChip(status: _mapStatus(block.status), label: block.status),
          ],
        ),
      ),
    );
  }

  void _copyHash(BuildContext context, String hash) {
    HapticFeedback.lightImpact();
    Clipboard.setData(ClipboardData(text: hash));
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Block hash copied'),
        duration: Duration(seconds: 2),
      ),
    );
  }

  Future<void> _openExplorer(BuildContext context, String hash) async {
    HapticFeedback.mediumImpact();
    final url = Uri.parse('https://explorer.qaspa.io/blocks/$hash');
    if (await canLaunchUrl(url)) {
      await launchUrl(url, mode: LaunchMode.externalApplication);
    }
  }

  StatusType _mapStatus(String status) {
    switch (status.toLowerCase()) {
      case 'confirmed':
        return StatusType.confirmed;
      case 'pending':
        return StatusType.pending;
      case 'orphaned':
        return StatusType.failed;
      default:
        return StatusType.pending;
    }
  }

  String _formatTimeAgo(String isoDate) {
    try {
      final date = DateTime.parse(isoDate);
      return timeago.format(date);
    } catch (e) {
      return isoDate;
    }
  }

  Color _getStatusColor(String status) {
    switch (status.toLowerCase()) {
      case 'confirmed':
        return PoolColors.success;
      case 'pending':
        return PoolColors.warning;
      case 'orphaned':
        return PoolColors.error;
      default:
        return PoolColors.offline;
    }
  }

  String _formatHash(String hash) {
    if (hash.length <= 16) return hash;
    return '${hash.substring(0, 8)}...${hash.substring(hash.length - 8)}';
  }

  String _formatReward(String sompi) {
    final value = BigInt.tryParse(sompi) ?? BigInt.zero;
    final qas = value.toDouble() / 100000000;
    return '${qas.toStringAsFixed(2)} QAS';
  }
}
