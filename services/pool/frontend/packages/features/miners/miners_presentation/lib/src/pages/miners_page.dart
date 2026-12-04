import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:design_system/design_system.dart';
import '../stores/miners_store.dart';
import '../widgets/miner_list_tile.dart';

class MinersPage extends StatefulWidget {
  final MinersStore store;

  const MinersPage({super.key, required this.store});

  @override
  State<MinersPage> createState() => _MinersPageState();
}

class _MinersPageState extends State<MinersPage> {
  final _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    widget.store.loadMiners();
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
        title: Observer(
          builder: (_) => Text('Miners (${widget.store.total})'),
        ),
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
          _FilterBar(store: widget.store),
          Expanded(
            child: Observer(
              builder: (_) {
                if (widget.store.isLoading && widget.store.miners.isEmpty) {
                  return const Center(child: CircularProgressIndicator());
                }

                if (widget.store.error != null && widget.store.miners.isEmpty) {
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

                final miners = widget.store.filteredMiners;

                if (miners.isEmpty) {
                  return const Center(child: Text('No miners found'));
                }

                return RefreshIndicator(
                  onRefresh: widget.store.refresh,
                  child: ListView.separated(
                    controller: _scrollController,
                    padding: const EdgeInsets.all(16),
                    itemCount: miners.length + (widget.store.isLoading ? 1 : 0),
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (context, index) {
                      if (index >= miners.length) {
                        return const Center(
                          child: Padding(
                            padding: EdgeInsets.all(16),
                            child: CircularProgressIndicator(),
                          ),
                        );
                      }
                      return MinerListTile(miner: miners[index]);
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

class _FilterBar extends StatelessWidget {
  final MinersStore store;

  const _FilterBar({required this.store});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surfaceContainerHighest,
        border: Border(
          bottom: BorderSide(
            color: Theme.of(context).dividerColor,
          ),
        ),
      ),
      child: Row(
        children: [
          Observer(
            builder: (_) => SegmentedButton<MinerFilterType>(
              segments: [
                const ButtonSegment(
                  value: MinerFilterType.all,
                  label: Text('All'),
                ),
                ButtonSegment(
                  value: MinerFilterType.online,
                  label: const Text('Online'),
                  icon: Icon(Icons.circle, size: 8, color: PoolColors.success),
                ),
                ButtonSegment(
                  value: MinerFilterType.offline,
                  label: const Text('Offline'),
                  icon: Icon(Icons.circle, size: 8, color: PoolColors.error),
                ),
              ],
              selected: {store.filter},
              onSelectionChanged: (selection) {
                store.setFilter(selection.first);
              },
            ),
          ),
          const Spacer(),
          Observer(
            builder: (_) => PopupMenuButton<String>(
              tooltip: 'Sort by',
              icon: const Icon(Icons.sort),
              onSelected: store.setSortBy,
              itemBuilder: (context) => [
                _buildSortMenuItem(context, 'balance', 'Balance'),
                _buildSortMenuItem(context, 'lastShareAt', 'Last Share'),
                _buildSortMenuItem(context, 'workerName', 'Name'),
                _buildSortMenuItem(context, 'shares24h', 'Shares (24h)'),
              ],
            ),
          ),
        ],
      ),
    );
  }

  PopupMenuItem<String> _buildSortMenuItem(
    BuildContext context,
    String value,
    String label,
  ) {
    final isSelected = store.sortBy == value;
    return PopupMenuItem(
      value: value,
      child: Row(
        children: [
          Text(label),
          if (isSelected) ...[
            const Spacer(),
            Icon(
              store.sortAscending ? Icons.arrow_upward : Icons.arrow_downward,
              size: 16,
            ),
          ],
        ],
      ),
    );
  }
}
