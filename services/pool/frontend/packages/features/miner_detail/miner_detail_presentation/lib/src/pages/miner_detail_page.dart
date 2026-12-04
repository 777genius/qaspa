import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:design_system/design_system.dart';
import '../stores/miner_detail_store.dart';
import '../widgets/widgets.dart';

class MinerDetailPage extends StatefulWidget {
  final MinerDetailStore store;
  final String address;

  const MinerDetailPage({
    super.key,
    required this.store,
    required this.address,
  });

  @override
  State<MinerDetailPage> createState() => _MinerDetailPageState();
}

class _MinerDetailPageState extends State<MinerDetailPage>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 4, vsync: this);
    _tabController.addListener(() {
      widget.store.setSelectedTab(_tabController.index);
    });
    widget.store.loadMiner(widget.address);
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: GestureDetector(
          onTap: () => _copyAddress(context),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(_formatAddress(widget.address)),
              const SizedBox(width: 4),
              Icon(
                Icons.copy,
                size: 16,
                color: Theme.of(context).colorScheme.onSurface.withAlpha(153),
              ),
            ],
          ),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: widget.store.refresh,
            tooltip: 'Refresh',
          ),
        ],
        bottom: TabBar(
          controller: _tabController,
          tabs: const [
            Tab(text: 'Overview'),
            Tab(text: 'Workers'),
            Tab(text: 'Payouts'),
            Tab(text: 'Blocks'),
          ],
        ),
      ),
      body: Observer(
        builder: (_) {
          if (widget.store.isLoading && widget.store.minerDetail == null) {
            return TabBarView(
              controller: _tabController,
              children: [
                const SkeletonOverviewTab(),
                const SkeletonListView(itemCount: 5),
                const SkeletonListView(itemCount: 5),
                const SkeletonListView(itemCount: 5),
              ],
            );
          }

          if (widget.store.error != null && widget.store.minerDetail == null) {
            return ErrorState(
              message: 'Failed to load miner details',
              onRetry: widget.store.refresh,
            );
          }

          return TabBarView(
            controller: _tabController,
            children: [
              OverviewTab(store: widget.store),
              WorkersList(store: widget.store),
              PayoutsList(store: widget.store),
              BlocksList(store: widget.store),
            ],
          );
        },
      ),
    );
  }

  String _formatAddress(String address) {
    if (address.length <= 16) return address;
    return '${address.substring(0, 8)}...${address.substring(address.length - 8)}';
  }

  void _copyAddress(BuildContext context) {
    HapticFeedback.lightImpact();
    Clipboard.setData(ClipboardData(text: widget.address));
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Address copied to clipboard'),
        duration: Duration(seconds: 2),
      ),
    );
  }
}

class SkeletonOverviewTab extends StatelessWidget {
  const SkeletonOverviewTab({super.key});

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          const SkeletonStatsCard(),
          const SizedBox(height: 16),
          const SkeletonChart(),
        ],
      ),
    );
  }
}

class OverviewTab extends StatelessWidget {
  final MinerDetailStore store;

  const OverviewTab({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: store.refresh,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            MinerStatsCard(store: store),
            const SizedBox(height: 16),
            HashrateChart(store: store),
          ],
        ),
      ),
    );
  }
}

