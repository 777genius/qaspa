import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:design_system/design_system.dart';
import '../stores/dashboard_store.dart';
import '../widgets/stats_overview_section.dart';
import '../widgets/health_status_section.dart';

class DashboardPage extends StatefulWidget {
  final DashboardStore store;

  const DashboardPage({super.key, required this.store});

  @override
  State<DashboardPage> createState() => _DashboardPageState();
}

class _DashboardPageState extends State<DashboardPage> {
  @override
  void initState() {
    super.initState();
    widget.store.loadData();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Pool Dashboard'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: widget.store.refresh,
            tooltip: 'Refresh',
          ),
        ],
      ),
      body: Observer(
        builder: (_) {
          if (widget.store.isLoading && widget.store.stats == null) {
            return const Center(child: CircularProgressIndicator());
          }

          if (widget.store.error != null && widget.store.stats == null) {
            return _ErrorView(
              error: widget.store.error!,
              onRetry: widget.store.refresh,
            );
          }

          return RefreshIndicator(
            onRefresh: widget.store.refresh,
            child: _DashboardContent(store: widget.store),
          );
        },
      ),
    );
  }
}

class _DashboardContent extends StatelessWidget {
  final DashboardStore store;

  const _DashboardContent({required this.store});

  @override
  Widget build(BuildContext context) {
    final isDesktop = context.isDesktop;
    final padding = isDesktop ? 24.0 : 16.0;

    return SingleChildScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: EdgeInsets.all(padding),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          StatsOverviewSection(store: store),
          SizedBox(height: padding),
          HealthStatusSection(store: store),
        ],
      ),
    );
  }
}

class _ErrorView extends StatelessWidget {
  final String error;
  final VoidCallback onRetry;

  const _ErrorView({required this.error, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.error_outline,
              size: 64,
              color: Theme.of(context).colorScheme.error,
            ),
            const SizedBox(height: 16),
            Text(
              'Failed to load dashboard',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 8),
            Text(
              error,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 24),
            FilledButton.icon(
              onPressed: onRetry,
              icon: const Icon(Icons.refresh),
              label: const Text('Retry'),
            ),
          ],
        ),
      ),
    );
  }
}
