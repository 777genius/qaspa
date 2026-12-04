import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:design_system/design_system.dart';
import 'package:pool_domain/pool_domain.dart';
import 'package:timeago/timeago.dart' as timeago;
import 'package:url_launcher/url_launcher.dart';
import '../stores/miner_detail_store.dart';
import 'empty_state.dart';

class PayoutsList extends StatelessWidget {
  final MinerDetailStore store;

  const PayoutsList({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    return Observer(
      builder: (_) {
        final miner = store.minerDetail;
        if (miner == null) return const SizedBox.shrink();

        if (miner.recentPayouts.isEmpty) {
          return RefreshIndicator(
            onRefresh: store.refresh,
            child: const SingleChildScrollView(
              physics: AlwaysScrollableScrollPhysics(),
              child: EmptyState(
                icon: Icons.payments_outlined,
                title: 'No payouts yet',
                subtitle: 'Your payouts will appear here once you reach the minimum threshold',
              ),
            ),
          );
        }

        return RefreshIndicator(
          onRefresh: store.refresh,
          child: ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: miner.recentPayouts.length,
            itemBuilder: (context, index) {
              return AnimatedListItem(
                index: index,
                child: PayoutCard(payout: miner.recentPayouts[index]),
              );
            },
          ),
        );
      },
    );
  }
}

class PayoutCard extends StatelessWidget {
  final MinerPayout payout;

  const PayoutCard({super.key, required this.payout});

  @override
  Widget build(BuildContext context) {
    final txId = payout.txId;
    final hasTxId = txId != null && txId.isNotEmpty;

    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: Icon(
          _getStatusIcon(payout.status),
          color: _getStatusTypeColor(payout.status),
          semanticLabel: 'Payout status: ${payout.status}',
        ),
        title: Text(_formatAmount(payout.amount)),
        subtitle: hasTxId
            ? Tooltip(
                message: 'Tap to open explorer, long-press to copy',
                child: InkWell(
                  onTap: () => _openExplorer(context, txId),
                  onLongPress: () => _copyTxId(context, txId),
                  borderRadius: BorderRadius.circular(4),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          _formatTxId(txId),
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
              )
            : const Text('Pending...'),
        trailing: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            StatusChip(status: _mapStatus(payout.status), label: payout.status),
            const SizedBox(height: 4),
            Text(
              _formatTimeAgo(payout.createdAt),
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
      ),
    );
  }

  void _copyTxId(BuildContext context, String txId) {
    HapticFeedback.lightImpact();
    Clipboard.setData(ClipboardData(text: txId));
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Transaction ID copied'),
        duration: Duration(seconds: 2),
      ),
    );
  }

  Future<void> _openExplorer(BuildContext context, String txId) async {
    HapticFeedback.mediumImpact();
    final url = Uri.parse('https://explorer.qaspa.io/txs/$txId');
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
      case 'failed':
        return StatusType.failed;
      default:
        return StatusType.pending;
    }
  }

  IconData _getStatusIcon(String status) {
    switch (status.toLowerCase()) {
      case 'confirmed':
        return Icons.check_circle;
      case 'pending':
        return Icons.hourglass_empty;
      case 'failed':
        return Icons.error;
      default:
        return Icons.help;
    }
  }

  Color _getStatusTypeColor(String status) {
    switch (status.toLowerCase()) {
      case 'confirmed':
        return PoolColors.success;
      case 'pending':
        return PoolColors.warning;
      case 'failed':
        return PoolColors.error;
      default:
        return PoolColors.offline;
    }
  }

  String _formatAmount(String sompi) {
    final value = BigInt.tryParse(sompi) ?? BigInt.zero;
    final qas = value.toDouble() / 100000000;
    return '${qas.toStringAsFixed(4)} QAS';
  }

  String _formatTxId(String txId) {
    if (txId.length <= 16) return txId;
    return '${txId.substring(0, 8)}...${txId.substring(txId.length - 8)}';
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
