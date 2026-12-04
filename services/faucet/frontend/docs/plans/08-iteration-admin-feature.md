# Iteration 7: Admin Feature

## Goal

Создать Admin Panel для управления faucet: rate limits, whitelist, статистика.
Требует аутентификации через Bearer token.

## Deliverables

1. Admin domain use cases
2. Admin authentication
3. Admin MobX store
4. Admin UI pages (dashboard, rate limits, whitelist, stats)

---

## Task 7.1: Admin Domain - Use Cases

### File: `packages/features/admin/admin_domain/lib/src/usecases/reset_ip_rate_limit_usecase.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

/// Use case for resetting IP rate limit.
@injectable
class ResetIpRateLimitUseCase {
  final AdminRepository _adminRepository;

  ResetIpRateLimitUseCase({required AdminRepository adminRepository})
      : _adminRepository = adminRepository;

  /// Resets rate limit for an IP address.
  Future<void> call({
    required NetworkId network,
    required String ip,
  }) {
    return _adminRepository.resetIpRateLimit(network: network, ip: ip);
  }
}
```

### File: `packages/features/admin/admin_domain/lib/src/usecases/reset_address_rate_limit_usecase.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

/// Use case for resetting address rate limit.
@injectable
class ResetAddressRateLimitUseCase {
  final AdminRepository _adminRepository;

  ResetAddressRateLimitUseCase({required AdminRepository adminRepository})
      : _adminRepository = adminRepository;

  /// Resets rate limit for a wallet address.
  Future<void> call({
    required NetworkId network,
    required String address,
  }) {
    return _adminRepository.resetAddressRateLimit(
      network: network,
      address: address,
    );
  }
}
```

### File: `packages/features/admin/admin_domain/lib/src/usecases/get_whitelist_usecase.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

/// Use case for getting whitelist entries.
@injectable
class GetWhitelistUseCase {
  final AdminRepository _adminRepository;

  GetWhitelistUseCase({required AdminRepository adminRepository})
      : _adminRepository = adminRepository;

  Future<List<WhitelistEntry>> call() {
    return _adminRepository.getWhitelist();
  }
}
```

### File: `packages/features/admin/admin_domain/lib/src/usecases/add_to_whitelist_usecase.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

/// Use case for adding to whitelist.
@injectable
class AddToWhitelistUseCase {
  final AdminRepository _adminRepository;

  AddToWhitelistUseCase({required AdminRepository adminRepository})
      : _adminRepository = adminRepository;

  Future<void> call({
    required String value,
    required WhitelistEntryType type,
    String? reason,
    int? expiresInHours,
  }) {
    return _adminRepository.addToWhitelist(
      value: value,
      type: type,
      reason: reason,
      expiresInHours: expiresInHours,
    );
  }
}
```

### File: `packages/features/admin/admin_domain/lib/src/usecases/remove_from_whitelist_usecase.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

/// Use case for removing from whitelist.
@injectable
class RemoveFromWhitelistUseCase {
  final AdminRepository _adminRepository;

  RemoveFromWhitelistUseCase({required AdminRepository adminRepository})
      : _adminRepository = adminRepository;

  Future<void> call(String key) {
    return _adminRepository.removeFromWhitelist(key);
  }
}
```

### File: `packages/features/admin/admin_domain/lib/src/usecases/get_faucet_stats_usecase.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

/// Use case for getting current faucet statistics.
@injectable
class GetFaucetStatsUseCase {
  final AdminRepository _adminRepository;

  GetFaucetStatsUseCase({required AdminRepository adminRepository})
      : _adminRepository = adminRepository;

  Future<FaucetStats> call() {
    return _adminRepository.getStats();
  }
}
```

### File: `packages/features/admin/admin_domain/lib/src/usecases/get_faucet_stats_by_period_usecase.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

/// Use case for getting faucet statistics by period.
@injectable
class GetFaucetStatsByPeriodUseCase {
  final AdminRepository _adminRepository;

  GetFaucetStatsByPeriodUseCase({required AdminRepository adminRepository})
      : _adminRepository = adminRepository;

  Future<FaucetStats> call(StatsPeriod period) {
    return _adminRepository.getStatsByPeriod(period);
  }
}
```

### File: `packages/features/admin/admin_domain/lib/admin_domain.dart`

```dart
library admin_domain;

export 'di/admin_domain_injectable.dart';
export 'src/usecases/add_to_whitelist_usecase.dart';
export 'src/usecases/get_faucet_stats_by_period_usecase.dart';
export 'src/usecases/get_faucet_stats_usecase.dart';
export 'src/usecases/get_whitelist_usecase.dart';
export 'src/usecases/remove_from_whitelist_usecase.dart';
export 'src/usecases/reset_address_rate_limit_usecase.dart';
export 'src/usecases/reset_ip_rate_limit_usecase.dart';
```

---

## Task 7.2: Admin Presentation - Auth Store

### File: `packages/features/admin/admin_presentation/lib/src/stores/admin_auth_store.dart`

```dart
import 'package:injectable/injectable.dart';
import 'package:mobx/mobx.dart';

part 'admin_auth_store.g.dart';

/// MobX store for admin authentication.
@lazySingleton
class AdminAuthStore = _AdminAuthStoreBase with _$AdminAuthStore;

abstract class _AdminAuthStoreBase with Store {
  // ==================== Observables ====================

  @observable
  String? _token;

  @observable
  bool isAuthenticated = false;

  @observable
  String? errorMessage;

  // ==================== Computed ====================

  @computed
  String? get token => _token;

  // ==================== Actions ====================

  @action
  void login(String token) {
    if (token.isEmpty) {
      errorMessage = 'Token cannot be empty';
      return;
    }

    _token = token;
    isAuthenticated = true;
    errorMessage = null;

    // Store token securely (in production use secure storage)
    _persistToken(token);
  }

  @action
  void logout() {
    _token = null;
    isAuthenticated = false;
    _clearPersistedToken();
  }

  @action
  void setError(String message) {
    errorMessage = message;
  }

  @action
  void clearError() {
    errorMessage = null;
  }

  @action
  Future<void> tryRestoreSession() async {
    final savedToken = await _loadPersistedToken();
    if (savedToken != null) {
      _token = savedToken;
      isAuthenticated = true;
    }
  }

  // In production, use flutter_secure_storage
  void _persistToken(String token) {
    // TODO: Use secure storage
  }

  Future<String?> _loadPersistedToken() async {
    // TODO: Load from secure storage
    return null;
  }

  void _clearPersistedToken() {
    // TODO: Clear from secure storage
  }
}
```

---

## Task 7.3: Admin Presentation - Main Store

### File: `packages/features/admin/admin_presentation/lib/src/stores/admin_store.dart`

```dart
import 'package:admin_domain/admin_domain.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';
import 'package:mobx/mobx.dart';

part 'admin_store.g.dart';

/// MobX store for admin features.
@lazySingleton
class AdminStore = _AdminStoreBase with _$AdminStore;

abstract class _AdminStoreBase with Store {
  final GetFaucetStatsUseCase _getStatsUseCase;
  final GetWhitelistUseCase _getWhitelistUseCase;
  final AddToWhitelistUseCase _addToWhitelistUseCase;
  final RemoveFromWhitelistUseCase _removeFromWhitelistUseCase;
  final ResetIpRateLimitUseCase _resetIpRateLimitUseCase;
  final ResetAddressRateLimitUseCase _resetAddressRateLimitUseCase;

  _AdminStoreBase({
    required GetFaucetStatsUseCase getStatsUseCase,
    required GetWhitelistUseCase getWhitelistUseCase,
    required AddToWhitelistUseCase addToWhitelistUseCase,
    required RemoveFromWhitelistUseCase removeFromWhitelistUseCase,
    required ResetIpRateLimitUseCase resetIpRateLimitUseCase,
    required ResetAddressRateLimitUseCase resetAddressRateLimitUseCase,
  })  : _getStatsUseCase = getStatsUseCase,
        _getWhitelistUseCase = getWhitelistUseCase,
        _addToWhitelistUseCase = addToWhitelistUseCase,
        _removeFromWhitelistUseCase = removeFromWhitelistUseCase,
        _resetIpRateLimitUseCase = resetIpRateLimitUseCase,
        _resetAddressRateLimitUseCase = resetAddressRateLimitUseCase;

  /// Flag to prevent updates after dispose.
  bool _isDisposed = false;

  // ==================== Observables ====================

  @observable
  NetworkId selectedNetwork = NetworkId.testnet;

  @observable
  FaucetStats? stats;

  @observable
  ObservableList<WhitelistEntry> whitelist = ObservableList<WhitelistEntry>();

  @observable
  bool isLoadingStats = false;

  @observable
  bool isLoadingWhitelist = false;

  @observable
  bool isProcessing = false;

  @observable
  String? errorMessage;

  @observable
  String? successMessage;

  // ==================== Computed ====================

  @computed
  bool get hasStats => stats != null;

  @computed
  int get activeWhitelistCount =>
      whitelist.where((e) => e.isActive).length;

  // ==================== Actions ====================

  @action
  void setNetwork(NetworkId network) {
    selectedNetwork = network;
  }

  // Stats
  @action
  Future<void> loadStats() async {
    if (_isDisposed) return;

    isLoadingStats = true;
    errorMessage = null;

    try {
      final result = await _getStatsUseCase();
      if (_isDisposed) return;
      stats = result;
    } on FaucetException catch (e) {
      if (_isDisposed) return;
      errorMessage = e.message;
    } catch (e) {
      if (_isDisposed) return;
      errorMessage = 'Failed to load statistics';
    } finally {
      if (!_isDisposed) {
        isLoadingStats = false;
      }
    }
  }

  // Whitelist
  @action
  Future<void> loadWhitelist() async {
    if (_isDisposed) return;

    isLoadingWhitelist = true;
    errorMessage = null;

    try {
      final entries = await _getWhitelistUseCase();
      if (_isDisposed) return;
      whitelist.clear();
      whitelist.addAll(entries);
    } on FaucetException catch (e) {
      if (_isDisposed) return;
      errorMessage = e.message;
    } catch (e) {
      if (_isDisposed) return;
      errorMessage = 'Failed to load whitelist';
    } finally {
      if (!_isDisposed) {
        isLoadingWhitelist = false;
      }
    }
  }

  @action
  Future<void> addToWhitelist({
    required String value,
    required WhitelistEntryType type,
    String? reason,
    int? expiresInHours,
  }) async {
    if (_isDisposed) return;

    isProcessing = true;
    errorMessage = null;

    try {
      await _addToWhitelistUseCase(
        value: value,
        type: type,
        reason: reason,
        expiresInHours: expiresInHours,
      );
      if (_isDisposed) return;
      successMessage = 'Added to whitelist';
      await loadWhitelist();
    } on FaucetException catch (e) {
      if (_isDisposed) return;
      errorMessage = e.message;
    } catch (e) {
      if (_isDisposed) return;
      errorMessage = 'Failed to add to whitelist';
    } finally {
      if (!_isDisposed) {
        isProcessing = false;
      }
    }
  }

  @action
  Future<void> removeFromWhitelist(String key) async {
    if (_isDisposed) return;

    isProcessing = true;
    errorMessage = null;

    try {
      await _removeFromWhitelistUseCase(key);
      if (_isDisposed) return;
      successMessage = 'Removed from whitelist';
      await loadWhitelist();
    } on FaucetException catch (e) {
      if (_isDisposed) return;
      errorMessage = e.message;
    } catch (e) {
      if (_isDisposed) return;
      errorMessage = 'Failed to remove from whitelist';
    } finally {
      if (!_isDisposed) {
        isProcessing = false;
      }
    }
  }

  // Rate Limits
  @action
  Future<void> resetIpRateLimit(String ip) async {
    if (_isDisposed) return;

    isProcessing = true;
    errorMessage = null;

    try {
      await _resetIpRateLimitUseCase(network: selectedNetwork, ip: ip);
      if (_isDisposed) return;
      successMessage = 'Rate limit reset for IP: $ip';
    } on FaucetException catch (e) {
      if (_isDisposed) return;
      errorMessage = e.message;
    } catch (e) {
      if (_isDisposed) return;
      errorMessage = 'Failed to reset rate limit';
    } finally {
      if (!_isDisposed) {
        isProcessing = false;
      }
    }
  }

  @action
  Future<void> resetAddressRateLimit(String address) async {
    if (_isDisposed) return;

    isProcessing = true;
    errorMessage = null;

    try {
      await _resetAddressRateLimitUseCase(
        network: selectedNetwork,
        address: address,
      );
      if (_isDisposed) return;
      successMessage = 'Rate limit reset for address: $address';
    } on FaucetException catch (e) {
      if (_isDisposed) return;
      errorMessage = e.message;
    } catch (e) {
      if (_isDisposed) return;
      errorMessage = 'Failed to reset rate limit';
    } finally {
      if (!_isDisposed) {
        isProcessing = false;
      }
    }
  }

  @action
  void clearMessages() {
    errorMessage = null;
    successMessage = null;
  }

  void dispose() {
    _isDisposed = true;
  }
}
```

---

## Task 7.4: Admin Pages

### File: `packages/features/admin/admin_presentation/lib/src/pages/admin_login_page.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:go_router/go_router.dart';
import 'package:modularity_flutter/modularity_flutter.dart';

import '../navigation/admin_routes.dart';
import '../stores/admin_auth_store.dart';

/// Admin login page.
class AdminLoginPage extends StatefulWidget {
  const AdminLoginPage({super.key});

  @override
  State<AdminLoginPage> createState() => _AdminLoginPageState();
}

class _AdminLoginPageState extends State<AdminLoginPage> {
  final _tokenController = TextEditingController();
  late AdminAuthStore _authStore;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _authStore = ModuleProvider.of(context).get<AdminAuthStore>();
    // Try to restore session
    _authStore.tryRestoreSession();
  }

  @override
  void dispose() {
    _tokenController.dispose();
    super.dispose();
  }

  void _login() {
    _authStore.login(_tokenController.text.trim());
    if (_authStore.isAuthenticated) {
      context.go(AdminRoutes.dashboard);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Admin Login')),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 400),
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.lg),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Icon(
                  Icons.admin_panel_settings,
                  size: 64,
                  color: AppColors.primary,
                ),
                const SizedBox(height: AppSpacing.xl),
                Text(
                  'Admin Access',
                  style: AppTypography.headlineMedium,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: AppSpacing.xl),
                AppTextField(
                  controller: _tokenController,
                  labelText: 'Admin Token',
                  hintText: 'Enter your admin token',
                  obscureText: true,
                  onSubmitted: (_) => _login(),
                ),
                const SizedBox(height: AppSpacing.sm),
                Observer(
                  builder: (_) {
                    if (_authStore.errorMessage != null) {
                      return Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                        child: Text(
                          _authStore.errorMessage!,
                          style: AppTypography.bodySmall.copyWith(
                            color: AppColors.error,
                          ),
                          textAlign: TextAlign.center,
                        ),
                      );
                    }
                    return const SizedBox.shrink();
                  },
                ),
                PrimaryButton(
                  onPressed: _login,
                  child: const Text('Login'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
```

### File: `packages/features/admin/admin_presentation/lib/src/pages/admin_dashboard_page.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:go_router/go_router.dart';
import 'package:modularity_flutter/modularity_flutter.dart';

import '../navigation/admin_routes.dart';
import '../stores/admin_auth_store.dart';
import '../stores/admin_store.dart';
import '../widgets/stats_card.dart';

/// Admin dashboard page.
class AdminDashboardPage extends StatefulWidget {
  const AdminDashboardPage({super.key});

  @override
  State<AdminDashboardPage> createState() => _AdminDashboardPageState();
}

class _AdminDashboardPageState extends State<AdminDashboardPage> {
  late AdminStore _store;
  late AdminAuthStore _authStore;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _store = ModuleProvider.of(context).get<AdminStore>();
    _authStore = ModuleProvider.of(context).get<AdminAuthStore>();
    _store.loadStats();
    _store.loadWhitelist();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Admin Dashboard'),
        actions: [
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: () {
              _authStore.logout();
              context.go(AdminRoutes.login);
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          await _store.loadStats();
          await _store.loadWhitelist();
        },
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 800),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Stats
                  Observer(
                    builder: (_) => StatsCard(
                      stats: _store.stats,
                      isLoading: _store.isLoadingStats,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.lg),

                  // Quick Actions
                  Text('Quick Actions', style: AppTypography.titleMedium),
                  const SizedBox(height: AppSpacing.sm),
                  Wrap(
                    spacing: AppSpacing.sm,
                    runSpacing: AppSpacing.sm,
                    children: [
                      _ActionCard(
                        icon: Icons.speed,
                        label: 'Rate Limits',
                        onTap: () => context.go(AdminRoutes.rateLimits),
                      ),
                      _ActionCard(
                        icon: Icons.verified_user,
                        label: 'Whitelist',
                        badge: Observer(
                          builder: (_) => _store.activeWhitelistCount > 0
                              ? '${_store.activeWhitelistCount}'
                              : null,
                        ),
                        onTap: () => context.go(AdminRoutes.whitelist),
                      ),
                      _ActionCard(
                        icon: Icons.bar_chart,
                        label: 'Statistics',
                        onTap: () => context.go(AdminRoutes.stats),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ActionCard extends StatelessWidget {
  const _ActionCard({
    required this.icon,
    required this.label,
    required this.onTap,
    this.badge,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final Widget? badge;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadii.md),
        child: Container(
          width: 150,
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Column(
            children: [
              Stack(
                children: [
                  Icon(icon, size: 32, color: AppColors.primary),
                  if (badge != null)
                    Positioned(
                      right: -8,
                      top: -8,
                      child: Container(
                        padding: const EdgeInsets.all(4),
                        decoration: const BoxDecoration(
                          color: AppColors.error,
                          shape: BoxShape.circle,
                        ),
                        child: DefaultTextStyle(
                          style: AppTypography.bodySmall.copyWith(
                            color: Colors.white,
                            fontSize: 10,
                          ),
                          child: badge!,
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              Text(label, style: AppTypography.bodyMedium),
            ],
          ),
        ),
      ),
    );
  }
}
```

### File: `packages/features/admin/admin_presentation/lib/src/pages/admin_rate_limits_page.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:faucet_widgets/faucet_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:modularity_flutter/modularity_flutter.dart';

import '../stores/admin_store.dart';

/// Page for managing rate limits.
class AdminRateLimitsPage extends StatefulWidget {
  const AdminRateLimitsPage({super.key});

  @override
  State<AdminRateLimitsPage> createState() => _AdminRateLimitsPageState();
}

class _AdminRateLimitsPageState extends State<AdminRateLimitsPage> {
  late AdminStore _store;
  final _ipController = TextEditingController();
  final _addressController = TextEditingController();

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _store = ModuleProvider.of(context).get<AdminStore>();
  }

  @override
  void dispose() {
    _ipController.dispose();
    _addressController.dispose();
    super.dispose();
  }

  void _resetIp() async {
    if (_ipController.text.isEmpty) return;
    await _store.resetIpRateLimit(_ipController.text);
    if (_store.successMessage != null) {
      _ipController.clear();
      _showSnackBar(_store.successMessage!);
    } else if (_store.errorMessage != null) {
      _showSnackBar(_store.errorMessage!, isError: true);
    }
    _store.clearMessages();
  }

  void _resetAddress() async {
    if (_addressController.text.isEmpty) return;
    await _store.resetAddressRateLimit(_addressController.text);
    if (_store.successMessage != null) {
      _addressController.clear();
      _showSnackBar(_store.successMessage!);
    } else if (_store.errorMessage != null) {
      _showSnackBar(_store.errorMessage!, isError: true);
    }
    _store.clearMessages();
  }

  void _showSnackBar(String message, {bool isError = false}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: isError ? AppColors.error : AppColors.success,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Rate Limits'),
        actions: [
          Observer(
            builder: (_) => NetworkSelector(
              selectedNetwork: _store.selectedNetwork,
              availableNetworks: const [NetworkId.testnet, NetworkId.devnet],
              onNetworkChanged: _store.setNetwork,
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 500),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Reset by IP
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Reset by IP', style: AppTypography.titleMedium),
                        const SizedBox(height: AppSpacing.md),
                        Row(
                          children: [
                            Expanded(
                              child: AppTextField(
                                controller: _ipController,
                                hintText: 'Enter IP address',
                              ),
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            Observer(
                              builder: (_) => IconButton.filled(
                                onPressed: _store.isProcessing ? null : _resetIp,
                                icon: _store.isProcessing
                                    ? const SizedBox(
                                        width: 20,
                                        height: 20,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                        ),
                                      )
                                    : const Icon(Icons.refresh),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.md),

                // Reset by Address
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Reset by Address',
                          style: AppTypography.titleMedium,
                        ),
                        const SizedBox(height: AppSpacing.md),
                        Row(
                          children: [
                            Expanded(
                              child: AppTextField(
                                controller: _addressController,
                                hintText: 'Enter wallet address',
                              ),
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            Observer(
                              builder: (_) => IconButton.filled(
                                onPressed:
                                    _store.isProcessing ? null : _resetAddress,
                                icon: _store.isProcessing
                                    ? const SizedBox(
                                        width: 20,
                                        height: 20,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                        ),
                                      )
                                    : const Icon(Icons.refresh),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
```

---

## Task 7.5: Admin Module

### File: `packages/features/admin/admin_presentation/lib/src/module/admin_module.dart`

```dart
import 'package:admin_domain/admin_domain.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:modularity_core/modularity_core.dart';
import 'package:modularity_injectable/modularity_injectable.dart';

import '../../di/admin_injectable.dart';
import '../stores/admin_auth_store.dart';
import '../stores/admin_store.dart';

/// Module for admin feature.
class AdminModule extends Module {
  AdminStore? _store;
  AdminAuthStore? _authStore;

  @override
  List<Type> get expects => [AdminRepository];

  @override
  void binds(Binder i) {
    // Register domain use cases
    ModularityInjectableBridge.configureInternal(
      i,
      configureAdminDomainDependencies,
    );

    // Register presentation layer
    ModularityInjectableBridge.configureInternal(
      i,
      configureAdminDependencies,
    );
  }

  @override
  void exports(Binder i) {
    _store = i.get<AdminStore>();
    _authStore = i.get<AdminAuthStore>();

    i.singleton<AdminStore>(() => _store!);
    i.singleton<AdminAuthStore>(() => _authStore!);
  }

  @override
  void onDispose() {
    _store?.dispose();
    _store = null;
    _authStore = null;
  }
}
```

---

## Task 7.6: Admin Routes

### File: `packages/features/admin/admin_presentation/lib/src/navigation/admin_routes.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:modularity_flutter/modularity_flutter.dart';

import '../module/admin_module.dart';
import '../pages/admin_dashboard_page.dart';
import '../pages/admin_login_page.dart';
import '../pages/admin_rate_limits_page.dart';
import '../pages/admin_whitelist_page.dart';
import '../pages/admin_stats_page.dart';
import '../stores/admin_auth_store.dart';

/// Routes for admin feature.
abstract final class AdminRoutes {
  static const String basePath = '/admin';
  static const String login = '$basePath/login';
  static const String dashboard = '$basePath/dashboard';
  static const String rateLimits = '$basePath/rate-limits';
  static const String whitelist = '$basePath/whitelist';
  static const String stats = '$basePath/stats';

  static List<RouteBase> routes() {
    return [
      ShellRoute(
        builder: (context, state, child) {
          return ModuleScope<AdminModule>(
            module: AdminModule(),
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
            path: login,
            builder: (context, state) => const AdminLoginPage(),
          ),
          GoRoute(
            path: dashboard,
            redirect: (context, state) => _authGuard(context, state),
            builder: (context, state) => const AdminDashboardPage(),
          ),
          GoRoute(
            path: rateLimits,
            redirect: (context, state) => _authGuard(context, state),
            builder: (context, state) => const AdminRateLimitsPage(),
          ),
          GoRoute(
            path: whitelist,
            redirect: (context, state) => _authGuard(context, state),
            builder: (context, state) => const AdminWhitelistPage(),
          ),
          GoRoute(
            path: stats,
            redirect: (context, state) => _authGuard(context, state),
            builder: (context, state) => const AdminStatsPage(),
          ),
        ],
      ),
    ];
  }

  static String? _authGuard(BuildContext context, GoRouterState state) {
    try {
      final authStore = ModuleProvider.of(context).get<AdminAuthStore>();
      if (!authStore.isAuthenticated) {
        return login;
      }
    } catch (_) {
      return login;
    }
    return null;
  }
}
```

---

## Task 7.7: Public Exports

### File: `packages/features/admin/admin_presentation/lib/admin_presentation.dart`

```dart
library admin_presentation;

export 'di/admin_injectable.dart';
export 'src/module/admin_module.dart';
export 'src/navigation/admin_routes.dart';
export 'src/stores/admin_auth_store.dart';
export 'src/stores/admin_store.dart';
```

---

## Verification Checklist

- [ ] Domain layer:
  - [ ] `ResetIpRateLimitUseCase`
  - [ ] `ResetAddressRateLimitUseCase`
  - [ ] `GetWhitelistUseCase`
  - [ ] `AddToWhitelistUseCase`
  - [ ] `RemoveFromWhitelistUseCase`
  - [ ] `GetFaucetStatsUseCase`
  - [ ] `GetFaucetStatsByPeriodUseCase`
- [ ] Presentation layer:
  - [ ] `AdminAuthStore`
  - [ ] `AdminStore`
  - [ ] `AdminModule`
  - [ ] `AdminRoutes` with auth guard
  - [ ] `AdminLoginPage`
  - [ ] `AdminDashboardPage`
  - [ ] `AdminRateLimitsPage`
  - [ ] `AdminWhitelistPage`
  - [ ] `AdminStatsPage`
- [ ] Auth flow works
- [ ] Rate limit reset works
- [ ] Whitelist management works
- [ ] Statistics display correctly

---

## Next Iteration

После успешного завершения итерации 7, переходим к **Iteration 8: Web App Integration**.
