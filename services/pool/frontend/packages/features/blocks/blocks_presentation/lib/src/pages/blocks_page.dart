import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:design_system/design_system.dart';
import '../stores/blocks_store.dart';
import '../widgets/block_list_tile.dart';

class BlocksPage extends StatefulWidget {
  final BlocksStore store;

  const BlocksPage({super.key, required this.store});

  @override
  State<BlocksPage> createState() => _BlocksPageState();
}

class _BlocksPageState extends State<BlocksPage> {
  final _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    widget.store.loadBlocks();
    _scrollController.addListener(_onScroll);
  }

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (_scrollController.position.pixels >=
        _scrollController.position.maxScrollExtent - 200) {
      widget.store.loadNextPage();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Blocks'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: widget.store.refresh,
            tooltip: 'Refresh',
          ),
        ],
      ),
      body: Column(
        children: [
          _StatsBar(store: widget.store),
          _FilterBar(store: widget.store),
          Expanded(
            child: Observer(
              builder: (_) {
                if (widget.store.isLoading && widget.store.blocks.isEmpty) {
                  return const Center(child: CircularProgressIndicator());
                }

                if (widget.store.error != null && widget.store.blocks.isEmpty) {
                  return Center(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text('Error: ${widget.store.error}'),
                        const SizedBox(height: 16),
                        FilledButton(
                          onPressed: widget.store.refresh,
                          child: const Text('Retry'),
                        ),
                      ],
                    ),
                  );
                }

                if (widget.store.blocks.isEmpty) {
                  return const Center(child: Text('No blocks found'));
                }

                return RefreshIndicator(
                  onRefresh: widget.store.refresh,
                  child: ListView.separated(
                    controller: _scrollController,
                    padding: const EdgeInsets.all(16),
                    itemCount: widget.store.blocks.length +
                        (widget.store.isLoading ? 1 : 0),
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (context, index) {
                      if (index >= widget.store.blocks.length) {
                        return const Center(
                          child: Padding(
                            padding: EdgeInsets.all(16),
                            child: CircularProgressIndicator(),
                          ),
                        );
                      }
                      return BlockListTile(block: widget.store.blocks[index]);
                    },
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _StatsBar extends StatelessWidget {
  final BlocksStore store;

  const _StatsBar({required this.store});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      color: Theme.of(context).colorScheme.surfaceContainerHighest,
      child: Observer(
        builder: (_) => Row(
          mainAxisAlignment: MainAxisAlignment.spaceAround,
          children: [
            _StatItem(
              label: 'Total',
              value: '${store.totalBlocks}',
              color: PoolColors.primary,
            ),
            _StatItem(
              label: 'Pending',
              value: '${store.pendingCount}',
              color: PoolColors.warning,
            ),
            _StatItem(
              label: 'Confirmed',
              value: '${store.confirmedCount}',
              color: PoolColors.success,
            ),
            _StatItem(
              label: 'Orphaned',
              value: '${store.orphanedCount}',
              color: PoolColors.error,
            ),
          ],
        ),
      ),
    );
  }
}

class _StatItem extends StatelessWidget {
  final String label;
  final String value;
  final Color color;

  const _StatItem({
    required this.label,
    required this.value,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Text(
          value,
          style: Theme.of(context).textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.bold,
                color: color,
              ),
        ),
        Text(
          label,
          style: Theme.of(context).textTheme.bodySmall,
        ),
      ],
    );
  }
}

class _FilterBar extends StatelessWidget {
  final BlocksStore store;

  const _FilterBar({required this.store});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Observer(
        builder: (_) => SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: SegmentedButton<BlockFilter>(
            segments: const [
              ButtonSegment(
                value: BlockFilter.all,
                label: Text('All'),
              ),
              ButtonSegment(
                value: BlockFilter.pending,
                label: Text('Pending'),
              ),
              ButtonSegment(
                value: BlockFilter.confirmed,
                label: Text('Confirmed'),
              ),
              ButtonSegment(
                value: BlockFilter.orphaned,
                label: Text('Orphaned'),
              ),
            ],
            selected: {store.filter},
            onSelectionChanged: (selection) {
              store.setFilter(selection.first);
            },
          ),
        ),
      ),
    );
  }
}
