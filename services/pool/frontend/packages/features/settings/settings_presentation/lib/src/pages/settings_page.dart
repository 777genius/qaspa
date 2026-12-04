import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:design_system/design_system.dart';
import '../stores/settings_store.dart';

class SettingsPage extends StatefulWidget {
  final SettingsStore store;

  const SettingsPage({super.key, required this.store});

  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  late final TextEditingController _urlController;

  @override
  void initState() {
    super.initState();
    widget.store.loadSettings();
    _urlController = TextEditingController(text: widget.store.poolUrl);
  }

  @override
  void dispose() {
    _urlController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Settings'),
      ),
      body: Observer(
        builder: (_) {
          if (widget.store.isLoading) {
            return const Center(child: CircularProgressIndicator());
          }

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              _ConnectionSection(
                store: widget.store,
                urlController: _urlController,
              ),
              const SizedBox(height: 24),
              _RefreshSection(store: widget.store),
              const SizedBox(height: 24),
              _AboutSection(),
              const SizedBox(height: 24),
              _ResetSection(store: widget.store),
            ],
          );
        },
      ),
    );
  }
}

class _ConnectionSection extends StatelessWidget {
  final SettingsStore store;
  final TextEditingController urlController;

  const _ConnectionSection({
    required this.store,
    required this.urlController,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.cloud, color: PoolColors.primary),
                const SizedBox(width: 8),
                Text(
                  'Connection',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.bold,
                      ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            TextField(
              controller: urlController,
              decoration: const InputDecoration(
                labelText: 'Pool URL',
                hintText: 'http://localhost:9300',
                prefixIcon: Icon(Icons.link),
                border: OutlineInputBorder(),
              ),
              onSubmitted: (value) => store.setPoolUrl(value),
            ),
            const SizedBox(height: 8),
            Text(
              'The base URL of your qaspa-pool instance',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
            ),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: FilledButton.tonal(
                onPressed: () => store.setPoolUrl(urlController.text),
                child: const Text('Save URL'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _RefreshSection extends StatelessWidget {
  final SettingsStore store;

  const _RefreshSection({required this.store});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.refresh, color: PoolColors.primary),
                const SizedBox(width: 8),
                Text(
                  'Auto Refresh',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.bold,
                      ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            Observer(
              builder: (_) => Column(
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text('Refresh Interval'),
                      Text(
                        '${store.refreshIntervalSeconds} seconds',
                        style:
                            Theme.of(context).textTheme.bodyMedium?.copyWith(
                                  fontWeight: FontWeight.bold,
                                ),
                      ),
                    ],
                  ),
                  Slider(
                    value: store.refreshIntervalSeconds.toDouble(),
                    min: 10,
                    max: 120,
                    divisions: 11,
                    onChanged: (value) => store.setRefreshInterval(value.toInt()),
                  ),
                ],
              ),
            ),
            Text(
              'How often to refresh data from the pool',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AboutSection extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.info_outline, color: PoolColors.primary),
                const SizedBox(width: 8),
                Text(
                  'About',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.bold,
                      ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            _InfoRow(label: 'App Name', value: 'Pool Dashboard'),
            const SizedBox(height: 8),
            _InfoRow(label: 'Version', value: '0.1.0'),
            const SizedBox(height: 8),
            _InfoRow(label: 'For', value: 'qaspa-pool'),
          ],
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final String label;
  final String value;

  const _InfoRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          label,
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
        ),
        Text(
          value,
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                fontWeight: FontWeight.w500,
              ),
        ),
      ],
    );
  }
}

class _ResetSection extends StatelessWidget {
  final SettingsStore store;

  const _ResetSection({required this.store});

  @override
  Widget build(BuildContext context) {
    return OutlinedButton.icon(
      onPressed: () => _showResetDialog(context),
      icon: const Icon(Icons.restore),
      label: const Text('Reset to Defaults'),
      style: OutlinedButton.styleFrom(
        foregroundColor: PoolColors.error,
      ),
    );
  }

  void _showResetDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Reset Settings?'),
        content:
            const Text('This will reset all settings to their default values.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () {
              store.resetToDefaults();
              Navigator.pop(context);
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Settings reset to defaults')),
              );
            },
            child: const Text('Reset'),
          ),
        ],
      ),
    );
  }
}
