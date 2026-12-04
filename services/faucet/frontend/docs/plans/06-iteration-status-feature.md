# Iteration 5: Status Feature

## Goal

Создать feature для отображения статуса сети - баланс faucet, payout amount,
состояние синхронизации и операционный статус.

## Deliverables

1. Status domain use cases
2. Status MobX store
3. Status page/widget
4. Real-time status updates

---

## Task 5.1: Status Domain - Use Cases

### File: `packages/features/status/status_domain/lib/src/usecases/get_network_status_usecase.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

/// Use case for getting network status.
@injectable
class GetNetworkStatusUseCase {
  final StatusRepository _statusRepository;

  GetNetworkStatusUseCase({required StatusRepository statusRepository})
      : _statusRepository = statusRepository;

  /// Gets current status for the network.
  Future<NetworkStatus> call(NetworkId network) {
    return _statusRepository.getStatus(network);
  }
}
```

### File: `packages/features/status/status_domain/lib/src/usecases/watch_network_status_usecase.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

/// Use case for watching network status changes.
@injectable
class WatchNetworkStatusUseCase {
  final StatusRepository _statusRepository;

  WatchNetworkStatusUseCase({required StatusRepository statusRepository})
      : _statusRepository = statusRepository;

  /// Returns a stream of status updates.
  Stream<NetworkStatus> call(NetworkId network) {
    return _statusRepository.watchStatus(network);
  }
}
```

### File: `packages/features/status/status_domain/lib/status_domain.dart`

```dart
library status_domain;

export 'di/status_domain_injectable.dart';
export 'src/usecases/get_network_status_usecase.dart';
export 'src/usecases/watch_network_status_usecase.dart';
```

---

## Task 5.2: Status Presentation - Store

### File: `packages/features/status/status_presentation/lib/src/stores/status_store.dart`

```dart
import 'dart:async';

import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';
import 'package:mobx/mobx.dart';
import 'package:status_domain/status_domain.dart';

part 'status_store.g.dart';

/// MobX store for network status.
@lazySingleton
class StatusStore = _StatusStoreBase with _$StatusStore;

abstract class _StatusStoreBase with Store {
  final GetNetworkStatusUseCase _getStatusUseCase;
  final WatchNetworkStatusUseCase _watchStatusUseCase;

  _StatusStoreBase({
    required GetNetworkStatusUseCase getStatusUseCase,
    required WatchNetworkStatusUseCase watchStatusUseCase,
  })  : _getStatusUseCase = getStatusUseCase,
        _watchStatusUseCase = watchStatusUseCase;

  StreamSubscription<NetworkStatus>? _statusSubscription;

  /// Flag to prevent updates after dispose.
  bool _isDisposed = false;

  // ==================== Observables ====================

  @observable
  ObservableMap<NetworkId, NetworkStatus> statusByNetwork =
      ObservableMap<NetworkId, NetworkStatus>();

  @observable
  NetworkId selectedNetwork = NetworkId.testnet;

  @observable
  bool isLoading = false;

  @observable
  String? errorMessage;

  @observable
  DateTime? lastUpdated;

  // ==================== Computed ====================

  @computed
  NetworkStatus? get currentStatus => statusByNetwork[selectedNetwork];

  @computed
  bool get hasStatus => currentStatus != null;

  @computed
  bool get canClaim => currentStatus?.canClaim ?? false;

  @computed
  String? get unavailableReason => currentStatus?.unavailableReason;

  @computed
  Amount? get faucetBalance => currentStatus?.balance;

  @computed
  Amount? get payoutAmount => currentStatus?.payoutAmount;

  @computed
  bool get isSynced => currentStatus?.isSynced ?? false;

  @computed
  bool get isOperational => currentStatus?.isOperational ?? false;

  // ==================== Actions ====================

  @action
  void setNetwork(NetworkId network) {
    if (network != selectedNetwork) {
      selectedNetwork = network;
      _subscribeToStatus();
    }
  }

  @action
  Future<void> loadStatus() async {
    if (_isDisposed) return;

    // Snapshot for race condition protection
    final networkSnapshot = selectedNetwork;

    isLoading = true;
    errorMessage = null;

    try {
      final status = await _getStatusUseCase(networkSnapshot);

      // Race condition check
      if (_isDisposed || selectedNetwork != networkSnapshot) return;

      statusByNetwork[networkSnapshot] = status;
      lastUpdated = DateTime.now();
    } on FaucetException catch (e) {
      if (_isDisposed || selectedNetwork != networkSnapshot) return;
      errorMessage = e.message;
    } catch (e) {
      if (_isDisposed || selectedNetwork != networkSnapshot) return;
      errorMessage = 'Failed to load status';
    } finally {
      if (!_isDisposed && selectedNetwork == networkSnapshot) {
        isLoading = false;
      }
    }
  }

  @action
  Future<void> refresh() async {
    await loadStatus();
  }

  @action
  void _onStatusUpdate(NetworkStatus status) {
    if (_isDisposed) return;

    // Only update if this is the currently selected network
    if (status.network == selectedNetwork) {
      statusByNetwork[status.network] = status;
      lastUpdated = DateTime.now();
    }
  }

  @action
  void _onStatusError(Object error) {
    if (_isDisposed) return;

    if (error is FaucetException) {
      errorMessage = error.message;
    } else {
      errorMessage = 'Connection error';
    }
  }

  void startWatching() {
    if (_isDisposed) return;
    _subscribeToStatus();
  }

  void _subscribeToStatus() {
    _statusSubscription?.cancel();
    if (_isDisposed) return;

    final networkSnapshot = selectedNetwork;
    _statusSubscription = _watchStatusUseCase(networkSnapshot).listen(
      (status) {
        // Only update if network hasn't changed
        if (!_isDisposed && selectedNetwork == networkSnapshot) {
          _onStatusUpdate(status);
        }
      },
      onError: (error) {
        if (!_isDisposed && selectedNetwork == networkSnapshot) {
          _onStatusError(error);
        }
      },
    );
  }

  void dispose() {
    _isDisposed = true;
    _statusSubscription?.cancel();
    _statusSubscription = null;
  }
}
```

---

## Task 5.3: Status Presentation - Module

### File: `packages/features/status/status_presentation/lib/src/module/status_module.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:modularity_core/modularity_core.dart';
import 'package:modularity_injectable/modularity_injectable.dart';
import 'package:status_domain/status_domain.dart';

import '../../di/status_injectable.dart';
import '../stores/status_store.dart';

/// Module for status feature.
class StatusModule extends Module {
  StatusStore? _store;

  @override
  List<Type> get expects => [StatusRepository];

  @override
  void binds(Binder i) {
    ModularityInjectableBridge.configureInternal(
      i,
      configureStatusDomainDependencies,
    );
    ModularityInjectableBridge.configureInternal(
      i,
      configureStatusDependencies,
    );
  }

  @override
  void exports(Binder i) {
    _store = i.get<StatusStore>();
    i.singleton<StatusStore>(() => _store!);
  }

  @override
  void onDispose() {
    _store?.dispose();
    _store = null;
  }
}
```

---

## Task 5.4: Status Presentation - Widget

### File: `packages/features/status/status_presentation/lib/src/widgets/network_status_panel.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';

import '../stores/status_store.dart';

/// Panel displaying detailed network status.
class NetworkStatusPanel extends StatelessWidget {
  const NetworkStatusPanel({
    super.key,
    required this.store,
  });

  final StatusStore store;

  @override
  Widget build(BuildContext context) {
    return Observer(
      builder: (_) {
        if (store.isLoading && !store.hasStatus) {
          return const _LoadingPanel();
        }

        if (store.errorMessage != null && !store.hasStatus) {
          return _ErrorPanel(
            message: store.errorMessage!,
            onRetry: store.refresh,
          );
        }

        final status = store.currentStatus;
        if (status == null) {
          return const _EmptyPanel();
        }

        return _StatusContent(
          status: status,
          lastUpdated: store.lastUpdated,
          isRefreshing: store.isLoading,
          onRefresh: store.refresh,
        );
      },
    );
  }
}

class _LoadingPanel extends StatelessWidget {
  const _LoadingPanel();

  @override
  Widget build(BuildContext context) {
    return const Card(
      child: Padding(
        padding: EdgeInsets.all(AppSpacing.xl),
        child: Center(child: CircularProgressIndicator()),
      ),
    );
  }
}

class _ErrorPanel extends StatelessWidget {
  const _ErrorPanel({
    required this.message,
    required this.onRetry,
  });

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Card(
      color: AppColors.error.withOpacity(0.1),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          children: [
            const Icon(Icons.error_outline, color: AppColors.error, size: 48),
            const SizedBox(height: AppSpacing.sm),
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: AppSpacing.md),
            TextButton(onPressed: onRetry, child: const Text('Retry')),
          ],
        ),
      ),
    );
  }
}

class _EmptyPanel extends StatelessWidget {
  const _EmptyPanel();

  @override
  Widget build(BuildContext context) {
    return const Card(
      child: Padding(
        padding: EdgeInsets.all(AppSpacing.md),
        child: Text('No status available'),
      ),
    );
  }
}

class _StatusContent extends StatelessWidget {
  const _StatusContent({
    required this.status,
    required this.lastUpdated,
    required this.isRefreshing,
    required this.onRefresh,
  });

  final NetworkStatus status;
  final DateTime? lastUpdated;
  final bool isRefreshing;
  final VoidCallback onRefresh;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Header
            Row(
              children: [
                Text(
                  '${status.network.displayName} Status',
                  style: AppTypography.titleMedium,
                ),
                const Spacer(),
                if (isRefreshing)
                  const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                else
                  IconButton(
                    icon: const Icon(Icons.refresh, size: 20),
                    onPressed: onRefresh,
                  ),
              ],
            ),

            const Divider(),

            // Status indicators
            _StatusRow(
              icon: status.canClaim ? Icons.check_circle : Icons.cancel,
              iconColor: status.canClaim ? AppColors.success : AppColors.error,
              label: 'Faucet',
              value: status.canClaim ? 'Available' : 'Unavailable',
            ),
            _StatusRow(
              icon: status.isSynced ? Icons.sync : Icons.sync_problem,
              iconColor: status.isSynced ? AppColors.success : AppColors.warning,
              label: 'Node Sync',
              value: status.isSynced ? 'Synced' : 'Syncing',
            ),
            _StatusRow(
              icon: status.isOperational
                  ? Icons.power_settings_new
                  : Icons.power_off,
              iconColor:
                  status.isOperational ? AppColors.success : AppColors.error,
              label: 'Service',
              value: status.isOperational ? 'Operational' : 'Down',
            ),

            const Divider(),

            // Balance info
            _InfoRow(
              label: 'Faucet Balance',
              value: status.balance.compactFormatted,
            ),
            _InfoRow(
              label: 'Payout per Claim',
              value: status.payoutAmount.compactFormatted,
            ),

            // Unavailable reason
            if (!status.canClaim && status.unavailableReason != null) ...[
              const SizedBox(height: AppSpacing.sm),
              Container(
                padding: const EdgeInsets.all(AppSpacing.sm),
                decoration: BoxDecoration(
                  color: AppColors.warning.withOpacity(0.1),
                  borderRadius: BorderRadius.circular(AppRadii.sm),
                ),
                child: Row(
                  children: [
                    const Icon(
                      Icons.info_outline,
                      color: AppColors.warning,
                      size: 16,
                    ),
                    const SizedBox(width: AppSpacing.xs),
                    Expanded(
                      child: Text(
                        status.unavailableReason!,
                        style: AppTypography.bodySmall.copyWith(
                          color: AppColors.warning,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],

            // Last updated
            if (lastUpdated != null) ...[
              const SizedBox(height: AppSpacing.sm),
              Text(
                'Last updated: ${_formatTime(lastUpdated!)}',
                style: AppTypography.bodySmall.copyWith(
                  color: AppColors.textSecondary,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  String _formatTime(DateTime time) {
    final now = DateTime.now();
    final diff = now.difference(time);

    if (diff.inSeconds < 60) {
      return 'Just now';
    } else if (diff.inMinutes < 60) {
      return '${diff.inMinutes}m ago';
    } else {
      return '${diff.inHours}h ago';
    }
  }
}

class _StatusRow extends StatelessWidget {
  const _StatusRow({
    required this.icon,
    required this.iconColor,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final Color iconColor;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Row(
        children: [
          Icon(icon, color: iconColor, size: 18),
          const SizedBox(width: AppSpacing.xs),
          Text(label, style: AppTypography.bodyMedium),
          const Spacer(),
          Text(
            value,
            style: AppTypography.bodyMedium.copyWith(
              fontWeight: FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({
    required this.label,
    required this.value,
  });

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Row(
        children: [
          Text(
            label,
            style: AppTypography.bodySmall.copyWith(
              color: AppColors.textSecondary,
            ),
          ),
          const Spacer(),
          Text(
            value,
            style: AppTypography.bodyMedium.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}
```

---

## Task 5.5: Status Presentation - Routes

### File: `packages/features/status/status_presentation/lib/src/navigation/status_routes.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:modularity_flutter/modularity_flutter.dart';

import '../module/status_module.dart';
import '../pages/status_page.dart';

/// Routes for status feature.
abstract final class StatusRoutes {
  static const String basePath = '/status';
  static const String main = basePath;

  static List<RouteBase> routes() {
    return [
      ShellRoute(
        builder: (context, state, child) {
          return ModuleScope<StatusModule>(
            module: StatusModule(),
            retentionPolicy: ModuleRetentionPolicy.keepAlive,
            loadingBuilder: (context) => const Scaffold(
              body: Center(child: CircularProgressIndicator()),
            ),
            errorBuilder: (context, error, retry) => Scaffold(
              body: Center(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(Icons.error_outline, size: 64, color: AppColors.error),
                    const SizedBox(height: AppSpacing.md),
                    Text('Failed to load: $error'),
                    const SizedBox(height: AppSpacing.md),
                    ElevatedButton(onPressed: retry, child: const Text('Retry')),
                  ],
                ),
              ),
            ),
            child: child,
          );
        },
        routes: [
          GoRoute(
            path: main,
            builder: (context, state) => const StatusPage(),
          ),
        ],
      ),
    ];
  }
}
```

---

## Task 5.6: Status Page

### File: `packages/features/status/status_presentation/lib/src/pages/status_page.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:faucet_widgets/faucet_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:modularity_flutter/modularity_flutter.dart';

import '../stores/status_store.dart';
import '../widgets/network_status_panel.dart';

/// Page displaying network status for all networks.
class StatusPage extends StatefulWidget {
  const StatusPage({super.key});

  @override
  State<StatusPage> createState() => _StatusPageState();
}

class _StatusPageState extends State<StatusPage> {
  late StatusStore _store;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _store = ModuleProvider.of(context).get<StatusStore>();
    // Load status and start watching for updates
    _store.loadStatus();
    _store.startWatching();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Network Status'),
        actions: [
          Observer(
            builder: (_) => NetworkSelector(
              selectedNetwork: _store.selectedNetwork,
              availableNetworks: const [
                NetworkId.testnet,
                NetworkId.devnet,
              ],
              onNetworkChanged: _store.setNetwork,
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _store.refresh,
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 600),
              child: NetworkStatusPanel(store: _store),
            ),
          ),
        ),
      ),
    );
  }
}
```

---

## Task 5.7: Public Exports

### File: `packages/features/status/status_presentation/lib/status_presentation.dart`

```dart
library status_presentation;

export 'di/status_injectable.dart';
export 'src/module/status_module.dart';
export 'src/navigation/status_routes.dart';
export 'src/stores/status_store.dart';
export 'src/widgets/network_status_panel.dart';
```

---

## Verification Checklist

- [ ] Domain layer:
  - [ ] `GetNetworkStatusUseCase`
  - [ ] `WatchNetworkStatusUseCase`
- [ ] Presentation layer:
  - [ ] `StatusStore` with auto-refresh
  - [ ] `StatusModule`
  - [ ] `StatusRoutes`
  - [ ] `NetworkStatusPanel` widget
  - [ ] `StatusPage`
- [ ] Real-time updates working
- [ ] Network switching works
- [ ] Error handling works

---

## Next Iteration

После успешного завершения итерации 5, переходим к **Iteration 6: History Feature**.
