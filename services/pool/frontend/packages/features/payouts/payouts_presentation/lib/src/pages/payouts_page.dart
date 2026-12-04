import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import '../stores/payouts_store.dart';
import '../widgets/payout_list_tile.dart';

class PayoutsPage extends StatefulWidget {
  final PayoutsStore store;

  const PayoutsPage({super.key, required this.store});

  @override
  State<PayoutsPage> createState() => _PayoutsPageState();
}

class _PayoutsPageState extends State<PayoutsPage> {
  final _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    widget.store.loadPayouts();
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
          builder: (_) => Text('Payouts (${widget.store.total})'),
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
                if (widget.store.isLoading && widget.store.payouts.isEmpty) {
                  return const Center(child: CircularProgressIndicator());
                }

                if (widget.store.error != null &&
                    widget.store.payouts.isEmpty) {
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

                if (widget.store.payouts.isEmpty) {
                  return const Center(child: Text('No payouts found'));
                }

                return RefreshIndicator(
                  onRefresh: widget.store.refresh,
                  child: ListView.separated(
                    controller: _scrollController,
                    padding: const EdgeInsets.all(16),
                    itemCount: widget.store.payouts.length +
                        (widget.store.isLoading ? 1 : 0),
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (context, index) {
                      if (index >= widget.store.payouts.length) {
                        return const Center(
                          child: Padding(
                            padding: EdgeInsets.all(16),
                            child: CircularProgressIndicator(),
                          ),
                        );
                      }
                      return PayoutListTile(
                          payout: widget.store.payouts[index]);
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
  final PayoutsStore store;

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
      child: Observer(
        builder: (_) => SegmentedButton<PayoutTypeFilter>(
          segments: const [
            ButtonSegment(
              value: PayoutTypeFilter.all,
              label: Text('All'),
            ),
            ButtonSegment(
              value: PayoutTypeFilter.stealth,
              label: Text('Stealth'),
              icon: Icon(Icons.visibility_off, size: 16),
            ),
            ButtonSegment(
              value: PayoutTypeFilter.regular,
              label: Text('Regular'),
              icon: Icon(Icons.payments, size: 16),
            ),
          ],
          selected: {store.typeFilter},
          onSelectionChanged: (selection) {
            store.setTypeFilter(selection.first);
          },
        ),
      ),
    );
  }
}
