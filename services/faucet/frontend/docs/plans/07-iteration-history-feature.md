# Iteration 6: History Feature

## Goal

Создать feature для отображения истории claims пользователя.
Позволяет проверить статус предыдущих запросов и отслеживать транзакции.

## Deliverables

1. History domain use cases
2. History MobX store
3. History list UI
4. Claim detail view

---

## Task 6.1: History Domain - Use Cases

### File: `packages/features/history/history_domain/lib/src/usecases/get_claim_history_usecase.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

/// Use case for getting claim history.
@injectable
class GetClaimHistoryUseCase {
  final ClaimRepository _claimRepository;

  GetClaimHistoryUseCase({required ClaimRepository claimRepository})
      : _claimRepository = claimRepository;

  /// Gets claim history for the given address.
  Future<List<Claim>> call({
    required NetworkId network,
    required WalletAddress address,
    int limit = 20,
  }) {
    return _claimRepository.getClaimHistory(
      network: network,
      address: address,
      limit: limit,
    );
  }
}
```

### File: `packages/features/history/history_domain/lib/history_domain.dart`

```dart
library history_domain;

export 'di/history_domain_injectable.dart';
export 'src/usecases/get_claim_history_usecase.dart';
```

---

## Task 6.2: History Presentation - Store

### File: `packages/features/history/history_presentation/lib/src/stores/history_store.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:history_domain/history_domain.dart';
import 'package:injectable/injectable.dart';
import 'package:mobx/mobx.dart';

part 'history_store.g.dart';

/// MobX store for claim history.
@lazySingleton
class HistoryStore = _HistoryStoreBase with _$HistoryStore;

abstract class _HistoryStoreBase with Store {
  final GetClaimHistoryUseCase _getHistoryUseCase;

  _HistoryStoreBase({
    required GetClaimHistoryUseCase getHistoryUseCase,
  }) : _getHistoryUseCase = getHistoryUseCase;

  // ==================== Lifecycle ====================

  bool _isDisposed = false;

  // ==================== Observables ====================

  @observable
  NetworkId selectedNetwork = NetworkId.testnet;

  @observable
  String addressInput = '';

  @observable
  WalletAddress? searchedAddress;

  @observable
  ObservableList<Claim> claims = ObservableList<Claim>();

  @observable
  bool isLoading = false;

  @observable
  String? errorMessage;

  @observable
  Claim? selectedClaim;

  // ==================== Computed ====================

  @computed
  bool get hasAddress => searchedAddress != null;

  @computed
  bool get hasClaims => claims.isNotEmpty;

  @computed
  bool get isEmpty => !isLoading && hasAddress && claims.isEmpty;

  @computed
  int get totalClaims => claims.length;

  @computed
  Amount get totalAmount {
    if (claims.isEmpty) return Amount.zero();
    return claims.fold(
      Amount.zero(),
      (total, claim) => total + claim.amount,
    );
  }

  @computed
  int get successfulClaims =>
      claims.where((c) => c.status.isSuccess).length;

  @computed
  int get failedClaims =>
      claims.where((c) => c.status.isError).length;

  @computed
  int get pendingClaims =>
      claims.where((c) => c.status.isInProgress).length;

  // ==================== Actions ====================

  @action
  void setNetwork(NetworkId network) {
    if (network != selectedNetwork) {
      selectedNetwork = network;
      if (hasAddress) {
        loadHistory();
      }
    }
  }

  @action
  void setAddressInput(String value) {
    addressInput = value.trim();
  }

  @action
  Future<void> searchAddress() async {
    if (_isDisposed) return;

    if (addressInput.isEmpty) {
      errorMessage = 'Please enter an address';
      return;
    }

    try {
      final address = WalletAddress.fromString(addressInput);
      searchedAddress = address;
      await loadHistory();
    } on FormatException catch (e) {
      if (_isDisposed) return;
      errorMessage = e.message;
      searchedAddress = null;
    }
  }

  @action
  Future<void> loadHistory() async {
    if (_isDisposed) return;
    if (searchedAddress == null) return;

    final currentNetwork = selectedNetwork;
    final currentAddress = searchedAddress!;

    isLoading = true;
    errorMessage = null;

    try {
      final history = await _getHistoryUseCase(
        network: currentNetwork,
        address: currentAddress,
      );

      if (_isDisposed) return;
      if (selectedNetwork != currentNetwork ||
          searchedAddress != currentAddress) {
        return;
      }

      claims.clear();
      claims.addAll(history);
    } on FaucetException catch (e) {
      if (_isDisposed) return;
      errorMessage = e.message;
    } catch (e) {
      if (_isDisposed) return;
      errorMessage = 'Failed to load history';
    } finally {
      if (!_isDisposed) {
        isLoading = false;
      }
    }
  }

  @action
  void selectClaim(Claim claim) {
    selectedClaim = claim;
  }

  @action
  void clearSelection() {
    selectedClaim = null;
  }

  @action
  void clear() {
    addressInput = '';
    searchedAddress = null;
    claims.clear();
    errorMessage = null;
    selectedClaim = null;
  }

  void dispose() {
    _isDisposed = true;
  }
}
```

---

## Task 6.3: History Presentation - Module

### File: `packages/features/history/history_presentation/lib/src/module/history_module.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:history_domain/history_domain.dart';
import 'package:modularity_core/modularity_core.dart';
import 'package:modularity_injectable/modularity_injectable.dart';

import '../../di/history_injectable.dart';
import '../stores/history_store.dart';

/// Module for history feature.
class HistoryModule extends Module {
  HistoryStore? _store;

  @override
  List<Type> get expects => [ClaimRepository];

  @override
  void binds(Binder i) {
    ModularityInjectableBridge.configureInternal(
      i,
      configureHistoryDomainDependencies,
    );
    ModularityInjectableBridge.configureInternal(
      i,
      configureHistoryDependencies,
    );
  }

  @override
  void exports(Binder i) {
    _store = i.get<HistoryStore>();
    i.singleton<HistoryStore>(() => _store!);
  }

  @override
  void onDispose() {
    _store?.dispose();
    _store = null;
  }
}
```

---

## Task 6.4: History Presentation - Widgets

### File: `packages/features/history/history_presentation/lib/src/widgets/history_list_item.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:faucet_widgets/faucet_widgets.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

/// List item for a single claim in history.
class HistoryListItem extends StatelessWidget {
  const HistoryListItem({
    super.key,
    required this.claim,
    required this.onTap,
  });

  final Claim claim;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadii.md),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            children: [
              // Status icon
              _StatusIcon(status: claim.status),
              const SizedBox(width: AppSpacing.md),

              // Info
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(
                          claim.amount.compactFormatted,
                          style: AppTypography.titleSmall,
                        ),
                        const Spacer(),
                        ClaimStatusBadge(
                          status: claim.status,
                          size: ClaimStatusBadgeSize.small,
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.xxs),
                    Text(
                      _formatDate(claim.createdAt),
                      style: AppTypography.bodySmall.copyWith(
                        color: AppColors.textSecondary,
                      ),
                    ),
                    if (claim.transactionId != null) ...[
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        'TX: ${claim.transactionId!.truncated}',
                        style: AppTypography.bodySmall.copyWith(
                          fontFamily: 'monospace',
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ],
                  ],
                ),
              ),

              const SizedBox(width: AppSpacing.sm),
              const Icon(Icons.chevron_right, color: AppColors.textSecondary),
            ],
          ),
        ),
      ),
    );
  }

  String _formatDate(DateTime date) {
    final now = DateTime.now();
    final diff = now.difference(date);

    if (diff.inDays == 0) {
      return DateFormat.Hm().format(date);
    } else if (diff.inDays == 1) {
      return 'Yesterday ${DateFormat.Hm().format(date)}';
    } else if (diff.inDays < 7) {
      return DateFormat.E().add_Hm().format(date);
    } else {
      return DateFormat.yMMMd().add_Hm().format(date);
    }
  }
}

class _StatusIcon extends StatelessWidget {
  const _StatusIcon({required this.status});

  final ClaimStatus status;

  @override
  Widget build(BuildContext context) {
    final (color, icon) = switch (status) {
      ClaimStatus.completed => (AppColors.success, Icons.check_circle),
      ClaimStatus.failed || ClaimStatus.rejected => (AppColors.error, Icons.cancel),
      _ => (Colors.orange, Icons.schedule),
    };

    return Container(
      width: 40,
      height: 40,
      decoration: BoxDecoration(
        color: color.withOpacity(0.1),
        shape: BoxShape.circle,
      ),
      child: Icon(icon, color: color, size: 24),
    );
  }
}
```

### File: `packages/features/history/history_presentation/lib/src/widgets/history_summary_card.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:flutter/material.dart';

/// Card showing summary statistics for history.
class HistorySummaryCard extends StatelessWidget {
  const HistorySummaryCard({
    super.key,
    required this.totalClaims,
    required this.totalAmount,
    required this.successCount,
    required this.failedCount,
    required this.pendingCount,
  });

  final int totalClaims;
  final Amount totalAmount;
  final int successCount;
  final int failedCount;
  final int pendingCount;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Summary', style: AppTypography.titleMedium),
            const SizedBox(height: AppSpacing.md),
            Row(
              children: [
                Expanded(
                  child: _StatItem(
                    label: 'Total Received',
                    value: totalAmount.compactFormatted,
                    icon: Icons.account_balance_wallet,
                    color: AppColors.primary,
                  ),
                ),
                Expanded(
                  child: _StatItem(
                    label: 'Claims',
                    value: totalClaims.toString(),
                    icon: Icons.receipt_long,
                    color: Colors.blue,
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
            Row(
              children: [
                _StatusChip(
                  label: '$successCount success',
                  color: AppColors.success,
                ),
                const SizedBox(width: AppSpacing.xs),
                if (failedCount > 0)
                  _StatusChip(
                    label: '$failedCount failed',
                    color: AppColors.error,
                  ),
                if (pendingCount > 0) ...[
                  const SizedBox(width: AppSpacing.xs),
                  _StatusChip(
                    label: '$pendingCount pending',
                    color: Colors.orange,
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _StatItem extends StatelessWidget {
  const _StatItem({
    required this.label,
    required this.value,
    required this.icon,
    required this.color,
  });

  final String label;
  final String value;
  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Icon(icon, size: 16, color: color),
            const SizedBox(width: AppSpacing.xxs),
            Text(
              label,
              style: AppTypography.bodySmall.copyWith(
                color: AppColors.textSecondary,
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          value,
          style: AppTypography.titleMedium.copyWith(
            fontWeight: FontWeight.bold,
          ),
        ),
      ],
    );
  }
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({
    required this.label,
    required this.color,
  });

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.xs,
        vertical: 2,
      ),
      decoration: BoxDecoration(
        color: color.withOpacity(0.1),
        borderRadius: BorderRadius.circular(AppRadii.xs),
      ),
      child: Text(
        label,
        style: AppTypography.bodySmall.copyWith(color: color),
      ),
    );
  }
}
```

---

## Task 6.5: History Page

### File: `packages/features/history/history_presentation/lib/src/pages/history_page.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:faucet_widgets/faucet_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:modularity_flutter/modularity_flutter.dart';

import '../stores/history_store.dart';
import '../widgets/history_list_item.dart';
import '../widgets/history_summary_card.dart';
import 'claim_detail_page.dart';

/// Page displaying claim history.
class HistoryPage extends StatefulWidget {
  const HistoryPage({super.key});

  @override
  State<HistoryPage> createState() => _HistoryPageState();
}

class _HistoryPageState extends State<HistoryPage> {
  late HistoryStore _store;
  final _addressController = TextEditingController();

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _store = ModuleProvider.of(context).get<HistoryStore>();
  }

  @override
  void dispose() {
    _addressController.dispose();
    super.dispose();
  }

  void _onSearch() {
    _store.setAddressInput(_addressController.text);
    _store.searchAddress();
  }

  void _showClaimDetail(claim) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (context) => ClaimDetailSheet(claim: claim),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Claim History'),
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
      body: Column(
        children: [
          // Search bar
          Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Row(
              children: [
                Expanded(
                  child: AppTextField(
                    controller: _addressController,
                    hintText: 'Enter wallet address...',
                    prefixIcon: const Icon(Icons.search),
                    onSubmitted: (_) => _onSearch(),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Observer(
                  builder: (_) => IconButton.filled(
                    onPressed: _store.isLoading ? null : _onSearch,
                    icon: _store.isLoading
                        ? const SizedBox(
                            width: 20,
                            height: 20,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.search),
                  ),
                ),
              ],
            ),
          ),

          // Content
          Expanded(
            child: Observer(
              builder: (_) {
                if (_store.errorMessage != null) {
                  return _ErrorView(
                    message: _store.errorMessage!,
                    onRetry: _onSearch,
                  );
                }

                if (!_store.hasAddress) {
                  return const _EmptySearchView();
                }

                if (_store.isLoading) {
                  return const Center(child: CircularProgressIndicator());
                }

                if (_store.isEmpty) {
                  return const _NoHistoryView();
                }

                return _HistoryListView(
                  store: _store,
                  onClaimTap: _showClaimDetail,
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptySearchView extends StatelessWidget {
  const _EmptySearchView();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(
            Icons.history,
            size: 64,
            color: AppColors.textSecondary.withOpacity(0.5),
          ),
          const SizedBox(height: AppSpacing.md),
          Text(
            'Enter your address to view history',
            style: AppTypography.bodyLarge.copyWith(
              color: AppColors.textSecondary,
            ),
          ),
        ],
      ),
    );
  }
}

class _NoHistoryView extends StatelessWidget {
  const _NoHistoryView();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(
            Icons.inbox,
            size: 64,
            color: AppColors.textSecondary.withOpacity(0.5),
          ),
          const SizedBox(height: AppSpacing.md),
          Text(
            'No claims found for this address',
            style: AppTypography.bodyLarge.copyWith(
              color: AppColors.textSecondary,
            ),
          ),
        ],
      ),
    );
  }
}

class _ErrorView extends StatelessWidget {
  const _ErrorView({
    required this.message,
    required this.onRetry,
  });

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const Icon(Icons.error_outline, size: 64, color: AppColors.error),
          const SizedBox(height: AppSpacing.md),
          Text(message, textAlign: TextAlign.center),
          const SizedBox(height: AppSpacing.md),
          TextButton(onPressed: onRetry, child: const Text('Retry')),
        ],
      ),
    );
  }
}

class _HistoryListView extends StatelessWidget {
  const _HistoryListView({
    required this.store,
    required this.onClaimTap,
  });

  final HistoryStore store;
  final void Function(Claim) onClaimTap;

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: store.loadHistory,
      child: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          // Summary
          HistorySummaryCard(
            totalClaims: store.totalClaims,
            totalAmount: store.totalAmount,
            successCount: store.successfulClaims,
            failedCount: store.failedClaims,
            pendingCount: store.pendingClaims,
          ),
          const SizedBox(height: AppSpacing.md),

          // List
          ...store.claims.map(
            (claim) => HistoryListItem(
              claim: claim,
              onTap: () => onClaimTap(claim),
            ),
          ),
        ],
      ),
    );
  }
}
```

---

## Task 6.6: Claim Detail Sheet

### File: `packages/features/history/history_presentation/lib/src/pages/claim_detail_page.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:faucet_widgets/faucet_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';

/// Bottom sheet showing claim details.
class ClaimDetailSheet extends StatelessWidget {
  const ClaimDetailSheet({
    super.key,
    required this.claim,
  });

  final Claim claim;

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      initialChildSize: 0.6,
      minChildSize: 0.4,
      maxChildSize: 0.9,
      builder: (context, scrollController) {
        return Container(
          decoration: const BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
          ),
          child: ListView(
            controller: scrollController,
            padding: const EdgeInsets.all(AppSpacing.lg),
            children: [
              // Handle
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  margin: const EdgeInsets.only(bottom: AppSpacing.md),
                  decoration: BoxDecoration(
                    color: Colors.grey[300],
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),

              // Status
              Center(
                child: ClaimStatusBadge(
                  status: claim.status,
                  size: ClaimStatusBadgeSize.large,
                ),
              ),
              const SizedBox(height: AppSpacing.md),

              // Amount
              Center(
                child: Text(
                  claim.amount.formatted,
                  style: AppTypography.displaySmall.copyWith(
                    color: AppColors.primary,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.xl),

              // Details
              _DetailRow(
                label: 'Claim ID',
                value: claim.id.value,
                canCopy: true,
              ),
              _DetailRow(
                label: 'Network',
                value: claim.network.displayName,
              ),
              _DetailRow(
                label: 'Address',
                value: claim.walletAddress.truncated,
                fullValue: claim.walletAddress.value,
                canCopy: true,
              ),
              if (claim.transactionId != null)
                _DetailRow(
                  label: 'Transaction ID',
                  value: claim.transactionId!.truncated,
                  fullValue: claim.transactionId!.value,
                  canCopy: true,
                  onExternalLink: () {
                    // TODO: Open explorer
                  },
                ),
              _DetailRow(
                label: 'Created',
                value: DateFormat.yMMMd().add_Hms().format(claim.createdAt),
              ),
              if (claim.completedAt != null)
                _DetailRow(
                  label: 'Completed',
                  value: DateFormat.yMMMd().add_Hms().format(claim.completedAt!),
                ),
              if (claim.failureReason != null)
                _DetailRow(
                  label: 'Failure Reason',
                  value: claim.failureReason!,
                  isError: true,
                ),
            ],
          ),
        );
      },
    );
  }
}

class _DetailRow extends StatelessWidget {
  const _DetailRow({
    required this.label,
    required this.value,
    this.fullValue,
    this.canCopy = false,
    this.onExternalLink,
    this.isError = false,
  });

  final String label;
  final String value;
  final String? fullValue;
  final bool canCopy;
  final VoidCallback? onExternalLink;
  final bool isError;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120,
            child: Text(
              label,
              style: AppTypography.bodySmall.copyWith(
                color: AppColors.textSecondary,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: AppTypography.bodyMedium.copyWith(
                color: isError ? AppColors.error : null,
                fontFamily: canCopy ? 'monospace' : null,
              ),
            ),
          ),
          if (canCopy)
            IconButton(
              icon: const Icon(Icons.copy, size: 18),
              onPressed: () {
                Clipboard.setData(ClipboardData(text: fullValue ?? value));
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Copied!')),
                );
              },
            ),
          if (onExternalLink != null)
            IconButton(
              icon: const Icon(Icons.open_in_new, size: 18),
              onPressed: onExternalLink,
            ),
        ],
      ),
    );
  }
}
```

---

## Task 6.7: Routes

### File: `packages/features/history/history_presentation/lib/src/navigation/history_routes.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:modularity_flutter/modularity_flutter.dart';

import '../module/history_module.dart';
import '../pages/history_page.dart';

/// Routes for history feature.
abstract final class HistoryRoutes {
  static const String basePath = '/history';
  static const String main = basePath;

  static List<RouteBase> routes() {
    return [
      ShellRoute(
        builder: (context, state, child) {
          return ModuleScope<HistoryModule>(
            module: HistoryModule(),
            retentionPolicy: ModuleRetentionPolicy.normal,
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
            builder: (context, state) => const HistoryPage(),
          ),
        ],
      ),
    ];
  }
}
```

---

## Task 6.8: Public Exports

### File: `packages/features/history/history_presentation/lib/history_presentation.dart`

```dart
library history_presentation;

export 'di/history_injectable.dart';
export 'src/module/history_module.dart';
export 'src/navigation/history_routes.dart';
export 'src/stores/history_store.dart';
```

---

## Verification Checklist

- [ ] Domain layer:
  - [ ] `GetClaimHistoryUseCase`
- [ ] Presentation layer:
  - [ ] `HistoryStore` with search
  - [ ] `HistoryModule`
  - [ ] `HistoryRoutes`
  - [ ] `HistoryPage`
  - [ ] `HistoryListItem`
  - [ ] `HistorySummaryCard`
  - [ ] `ClaimDetailSheet`
- [ ] Search by address works
- [ ] Summary statistics correct
- [ ] Claim details display correctly

---

## Next Iteration

После успешного завершения итерации 6, переходим к **Iteration 7: Admin Feature**.
