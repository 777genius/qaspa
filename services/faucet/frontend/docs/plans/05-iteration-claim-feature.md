# Iteration 4: Claim Feature

## Goal

Создать главный функционал faucet - форму для получения тестовых токенов.
Включает use cases, MobX store, UI pages и widgets.

## Deliverables

1. Claim domain use cases
2. Claim MobX store
3. Claim pages (form, success, error)
4. Module configuration

---

## Task 4.1: Claim Domain - Use Cases

### File: `packages/features/claim/claim_domain/lib/src/usecases/submit_claim_usecase.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

/// Use case for submitting a faucet claim.
@injectable
class SubmitClaimUseCase {
  final ClaimRepository _claimRepository;

  SubmitClaimUseCase({required ClaimRepository claimRepository})
      : _claimRepository = claimRepository;

  /// Submits a claim for the given address.
  ///
  /// Returns [Claim] on success, throws [FaucetException] on error.
  Future<Claim> call({
    required NetworkId network,
    required WalletAddress address,
    required String captchaToken,
    String? idempotencyKey,
  }) async {
    // Validate address matches network
    if (!address.isCompatibleWith(network)) {
      throw NetworkMismatchException(
        network.displayName,
        address.network.displayName,
      );
    }

    return _claimRepository.submitClaim(
      network: network,
      address: address,
      captchaToken: captchaToken,
      idempotencyKey: idempotencyKey,
    );
  }
}
```

### File: `packages/features/claim/claim_domain/lib/src/usecases/validate_address_usecase.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

/// Result of address validation.
sealed class AddressValidationResult {
  const AddressValidationResult();
}

/// Address is valid.
final class AddressValid extends AddressValidationResult {
  final WalletAddress address;
  const AddressValid(this.address);
}

/// Address is empty (not an error, just not ready).
final class AddressEmpty extends AddressValidationResult {
  const AddressEmpty();
}

/// Address is invalid with error message.
final class AddressInvalid extends AddressValidationResult {
  final String errorMessage;
  const AddressInvalid(this.errorMessage);
}

/// Use case for validating wallet addresses.
@injectable
class ValidateAddressUseCase {
  /// Validates an address string for the given network.
  ///
  /// Returns [AddressValidationResult]:
  /// - [AddressValid] with parsed address
  /// - [AddressEmpty] if input is empty
  /// - [AddressInvalid] with error message
  AddressValidationResult call({
    required String addressString,
    required NetworkId network,
  }) {
    if (addressString.trim().isEmpty) {
      return const AddressEmpty();
    }

    try {
      final address = WalletAddress.fromString(addressString);

      if (!address.isCompatibleWith(network)) {
        return AddressInvalid(
          'Address is for ${address.network.displayName}, '
          'expected ${network.displayName}',
        );
      }

      return AddressValid(address);
    } on FormatException catch (e) {
      return AddressInvalid(e.message);
    }
  }
}
```

### File: `packages/features/claim/claim_domain/lib/claim_domain.dart`

```dart
library claim_domain;

export 'di/claim_domain_injectable.dart';
export 'src/usecases/submit_claim_usecase.dart';
export 'src/usecases/validate_address_usecase.dart'
    show ValidateAddressUseCase, AddressValidationResult, AddressValid, AddressEmpty, AddressInvalid;
```

### File: `packages/features/claim/claim_domain/lib/di/claim_domain_injectable.dart`

```dart
import 'package:get_it/get_it.dart';
import 'package:injectable/injectable.dart';

import 'claim_domain_injectable.config.dart';

@InjectableInit(asExtension: false)
GetIt configureClaimDomainDependencies(
  GetIt getIt, {
  String? environment,
  EnvironmentFilter? environmentFilter,
}) =>
    init(getIt, environment: environment, environmentFilter: environmentFilter);
```

---

## Task 4.2: Claim Presentation - Store

### File: `packages/features/claim/claim_presentation/lib/src/stores/claim_store.dart`

```dart
import 'dart:async';

import 'package:claim_domain/claim_domain.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';
import 'package:mobx/mobx.dart';

part 'claim_store.g.dart';

/// MobX store for claim feature.
@lazySingleton
class ClaimStore = _ClaimStoreBase with _$ClaimStore;

abstract class _ClaimStoreBase with Store {
  final SubmitClaimUseCase _submitClaimUseCase;
  final ValidateAddressUseCase _validateAddressUseCase;
  final StatusRepository _statusRepository;

  _ClaimStoreBase({
    required SubmitClaimUseCase submitClaimUseCase,
    required ValidateAddressUseCase validateAddressUseCase,
    required StatusRepository statusRepository,
  })  : _submitClaimUseCase = submitClaimUseCase,
        _validateAddressUseCase = validateAddressUseCase,
        _statusRepository = statusRepository;

  /// Flag to prevent updates after dispose.
  bool _isDisposed = false;

  // ==================== Observables ====================

  @observable
  NetworkId selectedNetwork = NetworkId.testnet;

  @observable
  String addressInput = '';

  @observable
  String? captchaToken;

  @observable
  ClaimState claimState = ClaimState.idle;

  @observable
  Claim? lastClaim;

  @observable
  FaucetException? error;

  @observable
  NetworkStatus? networkStatus;

  @observable
  bool isLoadingStatus = false;

  // ==================== Computed ====================

  @computed
  AddressValidationResult get addressValidation => _validateAddressUseCase(
        addressString: addressInput,
        network: selectedNetwork,
      );

  @computed
  WalletAddress? get validatedAddress {
    final result = addressValidation;
    return result is AddressValid ? result.address : null;
  }

  @computed
  String? get addressError {
    final result = addressValidation;
    return result is AddressInvalid ? result.errorMessage : null;
  }

  @computed
  bool get isAddressValid => validatedAddress != null;

  @computed
  bool get hasCaptcha => captchaToken != null;

  @computed
  bool get canSubmit =>
      isAddressValid &&
      hasCaptcha &&
      claimState != ClaimState.submitting &&
      (networkStatus?.canClaim ?? false);

  @computed
  bool get isSubmitting => claimState == ClaimState.submitting;

  @computed
  bool get isSuccess => claimState == ClaimState.success;

  @computed
  bool get hasError => claimState == ClaimState.error;

  @computed
  List<NetworkId> get availableNetworks => [
        NetworkId.testnet,
        NetworkId.devnet,
      ];

  // ==================== Actions ====================

  @action
  void setNetwork(NetworkId network) {
    if (network != selectedNetwork) {
      selectedNetwork = network;
      // Re-validate address for new network
      addressInput = addressInput;
      // Reload status for new network
      loadNetworkStatus();
    }
  }

  @action
  void setAddressInput(String value) {
    addressInput = value.trim();
  }

  @action
  void setCaptchaToken(String? token) {
    captchaToken = token;
  }

  @action
  Future<void> loadNetworkStatus() async {
    if (_isDisposed) return;

    // Snapshot for race condition protection
    final networkSnapshot = selectedNetwork;

    isLoadingStatus = true;
    try {
      final status = await _statusRepository.getStatus(networkSnapshot);

      // Race condition check: only update if network hasn't changed
      if (_isDisposed || selectedNetwork != networkSnapshot) return;

      networkStatus = status;
    } catch (e) {
      if (_isDisposed || selectedNetwork != networkSnapshot) return;
      // Status load failure is not critical, just log
      networkStatus = null;
    } finally {
      if (!_isDisposed && selectedNetwork == networkSnapshot) {
        isLoadingStatus = false;
      }
    }
  }

  @action
  Future<void> submitClaim() async {
    if (!canSubmit) return;

    final address = validatedAddress!;
    final token = captchaToken!;

    claimState = ClaimState.submitting;
    error = null;

    try {
      final claim = await _submitClaimUseCase(
        network: selectedNetwork,
        address: address,
        captchaToken: token,
      );

      lastClaim = claim;
      claimState = ClaimState.success;
    } on FaucetException catch (e) {
      error = e;
      claimState = ClaimState.error;
    } catch (e) {
      error = UnknownException(e.toString());
      claimState = ClaimState.error;
    }
  }

  @action
  void reset() {
    addressInput = '';
    captchaToken = null;
    claimState = ClaimState.idle;
    lastClaim = null;
    error = null;
  }

  @action
  void resetError() {
    error = null;
    claimState = ClaimState.idle;
    captchaToken = null; // Need new captcha after error
  }

  void dispose() {
    _isDisposed = true;
  }
}

/// State of the claim submission.
enum ClaimState {
  idle,
  submitting,
  success,
  error,
}
```

---

## Task 4.3: Claim Presentation - Module

### File: `packages/features/claim/claim_presentation/lib/src/module/claim_module.dart`

```dart
import 'package:claim_domain/claim_domain.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:modularity_core/modularity_core.dart';
import 'package:modularity_injectable/modularity_injectable.dart';

import '../../di/claim_injectable.dart';
import '../stores/claim_store.dart';

/// Module for claim feature.
class ClaimModule extends Module {
  ClaimStore? _store;

  @override
  List<Type> get expects => [
        ClaimRepository,
        StatusRepository,
      ];

  @override
  void binds(Binder i) {
    // Register domain use cases
    ModularityInjectableBridge.configureInternal(
      i,
      configureClaimDomainDependencies,
    );

    // Register presentation layer
    ModularityInjectableBridge.configureInternal(
      i,
      configureClaimDependencies,
    );
  }

  @override
  void exports(Binder i) {
    _store = i.get<ClaimStore>();
    i.singleton<ClaimStore>(() => _store!);
  }

  @override
  void onDispose() {
    _store?.dispose();
    _store = null;
  }
}
```

---

## Task 4.4: Claim Presentation - Routes

### File: `packages/features/claim/claim_presentation/lib/src/navigation/claim_routes.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:modularity_flutter/modularity_flutter.dart';

import '../module/claim_module.dart';
import '../pages/claim_page.dart';
import '../pages/claim_result_page.dart';

/// Routes for claim feature.
abstract final class ClaimRoutes {
  static const String basePath = '/claim';
  static const String main = basePath;
  static const String result = '$basePath/result';

  static List<RouteBase> routes() {
    return [
      ShellRoute(
        builder: (context, state, child) {
          return ModuleScope<ClaimModule>(
            module: ClaimModule(),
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
            builder: (context, state) => const ClaimPage(),
          ),
          GoRoute(
            path: result,
            builder: (context, state) {
              final isSuccess = state.uri.queryParameters['success'] == 'true';
              return ClaimResultPage(isSuccess: isSuccess);
            },
          ),
        ],
      ),
    ];
  }
}
```

---

## Task 4.5: Claim Presentation - Main Page

### File: `packages/features/claim/claim_presentation/lib/src/pages/claim_page.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:faucet_widgets/faucet_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:go_router/go_router.dart';
import 'package:modularity_flutter/modularity_flutter.dart';

import '../navigation/claim_routes.dart';
import '../stores/claim_store.dart';

/// Main claim page with address input and submit button.
class ClaimPage extends StatefulWidget {
  const ClaimPage({super.key});

  @override
  State<ClaimPage> createState() => _ClaimPageState();
}

class _ClaimPageState extends State<ClaimPage> {
  late ClaimStore _store;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _store = ModuleProvider.of(context).get<ClaimStore>();
    // Load initial network status
    _store.loadNetworkStatus();
  }

  void _onSubmit() async {
    await _store.submitClaim();

    if (!mounted) return;

    if (_store.isSuccess) {
      context.go('${ClaimRoutes.result}?success=true');
    } else if (_store.hasError) {
      _showErrorDialog();
    }
  }

  void _showErrorDialog() {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Claim Failed'),
        content: Observer(
          builder: (_) {
            final error = _store.error;
            return Text(
              error?.message ?? 'Unknown error occurred',
            );
          },
        ),
        actions: [
          TextButton(
            onPressed: () {
              Navigator.pop(context);
              _store.resetError();
            },
            child: const Text('Try Again'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Qaspa Faucet'),
        actions: [
          Observer(
            builder: (_) => NetworkSelector(
              selectedNetwork: _store.selectedNetwork,
              availableNetworks: _store.availableNetworks,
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
                // Status Card
                Observer(
                  builder: (_) => FaucetBalanceCard(
                    status: _store.networkStatus,
                    isLoading: _store.isLoadingStatus,
                  ),
                ),

                const SizedBox(height: AppSpacing.xl),

                // Address Input
                Observer(
                  builder: (_) => AddressInputField(
                    network: _store.selectedNetwork,
                    onAddressChanged: (address) {
                      _store.setAddressInput(address?.value ?? '');
                    },
                    enabled: !_store.isSubmitting,
                  ),
                ),

                const SizedBox(height: AppSpacing.lg),

                // CAPTCHA
                Observer(
                  builder: (_) => TurnstileCaptcha(
                    siteKey: _getCaptchaSiteKey(),
                    onTokenReceived: _store.setCaptchaToken,
                    onError: () => _store.setCaptchaToken(null),
                  ),
                ),

                const SizedBox(height: AppSpacing.xl),

                // Submit Button
                Observer(
                  builder: (_) => PrimaryButton(
                    onPressed: _store.canSubmit ? _onSubmit : null,
                    isLoading: _store.isSubmitting,
                    child: Text(
                      _store.isSubmitting
                          ? 'Sending...'
                          : 'Get ${_store.networkStatus?.payoutAmount.compactFormatted ?? "Tokens"}',
                    ),
                  ),
                ),

                const SizedBox(height: AppSpacing.md),

                // Info text
                Observer(
                  builder: (_) {
                    if (!_store.canSubmit && _store.isAddressValid && _store.hasCaptcha) {
                      return Text(
                        _store.networkStatus?.unavailableReason ??
                            'Faucet is temporarily unavailable',
                        textAlign: TextAlign.center,
                        style: AppTypography.bodySmall.copyWith(
                          color: AppColors.error,
                        ),
                      );
                    }
                    return const SizedBox.shrink();
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  String _getCaptchaSiteKey() {
    // TODO: Get from config
    const devKey = '1x00000000000000000000AA'; // Cloudflare test key
    return devKey;
  }
}
```

---

## Task 4.6: Claim Presentation - Result Page

### File: `packages/features/claim/claim_presentation/lib/src/pages/claim_result_page.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:faucet_widgets/faucet_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:go_router/go_router.dart';
import 'package:modularity_flutter/modularity_flutter.dart';

import '../navigation/claim_routes.dart';
import '../stores/claim_store.dart';

/// Page showing claim result (success or error).
class ClaimResultPage extends StatelessWidget {
  const ClaimResultPage({
    super.key,
    required this.isSuccess,
  });

  final bool isSuccess;

  @override
  Widget build(BuildContext context) {
    final store = ModuleProvider.of(context).get<ClaimStore>();

    return Scaffold(
      appBar: AppBar(
        title: Text(isSuccess ? 'Success!' : 'Failed'),
        leading: IconButton(
          icon: const Icon(Icons.close),
          onPressed: () {
            store.reset();
            context.go(ClaimRoutes.main);
          },
        ),
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 500),
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.lg),
            child: isSuccess
                ? _SuccessContent(store: store)
                : _ErrorContent(store: store),
          ),
        ),
      ),
    );
  }
}

class _SuccessContent extends StatelessWidget {
  const _SuccessContent({required this.store});

  final ClaimStore store;

  @override
  Widget build(BuildContext context) {
    return Observer(
      builder: (_) {
        final claim = store.lastClaim;
        if (claim == null) {
          return const Text('No claim data');
        }

        return Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(
              Icons.check_circle,
              color: AppColors.success,
              size: 80,
            ),
            const SizedBox(height: AppSpacing.lg),
            Text(
              'Tokens Sent!',
              style: AppTypography.headlineMedium,
            ),
            const SizedBox(height: AppSpacing.md),
            Text(
              claim.amount.formatted,
              style: AppTypography.displaySmall.copyWith(
                color: AppColors.primary,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: AppSpacing.xl),

            // Transaction info
            Card(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _InfoRow(
                      label: 'Status',
                      child: ClaimStatusBadge(status: claim.status),
                    ),
                    const Divider(),
                    _InfoRow(
                      label: 'To Address',
                      value: claim.walletAddress.truncated,
                    ),
                    if (claim.transactionId != null) ...[
                      const Divider(),
                      _InfoRow(
                        label: 'Transaction ID',
                        child: Row(
                          children: [
                            Expanded(
                              child: Text(
                                claim.transactionId!.truncated,
                                style: AppTypography.bodySmall.copyWith(
                                  fontFamily: 'monospace',
                                ),
                              ),
                            ),
                            IconButton(
                              icon: const Icon(Icons.copy, size: 16),
                              onPressed: () {
                                Clipboard.setData(
                                  ClipboardData(text: claim.transactionId!.value),
                                );
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(content: Text('Copied!')),
                                );
                              },
                            ),
                            IconButton(
                              icon: const Icon(Icons.open_in_new, size: 16),
                              onPressed: () {
                                // TODO: Open explorer URL
                              },
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),

            const SizedBox(height: AppSpacing.xl),

            PrimaryButton(
              onPressed: () {
                store.reset();
                context.go(ClaimRoutes.main);
              },
              child: const Text('Claim More'),
            ),
          ],
        );
      },
    );
  }
}

class _ErrorContent extends StatelessWidget {
  const _ErrorContent({required this.store});

  final ClaimStore store;

  @override
  Widget build(BuildContext context) {
    return Observer(
      builder: (_) {
        final error = store.error;

        return Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(
              Icons.error_outline,
              color: AppColors.error,
              size: 80,
            ),
            const SizedBox(height: AppSpacing.lg),
            Text(
              'Claim Failed',
              style: AppTypography.headlineMedium,
            ),
            const SizedBox(height: AppSpacing.md),
            Text(
              error?.message ?? 'Unknown error occurred',
              textAlign: TextAlign.center,
              style: AppTypography.bodyLarge.copyWith(
                color: AppColors.textSecondary,
              ),
            ),
            if (error is RateLimitException && error.retryAfter != null) ...[
              const SizedBox(height: AppSpacing.sm),
              Text(
                'Try again in ${error.retryAfter!.inSeconds} seconds',
                style: AppTypography.bodyMedium.copyWith(
                  color: AppColors.warning,
                ),
              ),
            ],
            const SizedBox(height: AppSpacing.xl),
            PrimaryButton(
              onPressed: () {
                store.resetError();
                context.go(ClaimRoutes.main);
              },
              child: const Text('Try Again'),
            ),
          ],
        );
      },
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({
    required this.label,
    this.value,
    this.child,
  });

  final String label;
  final String? value;
  final Widget? child;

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
          if (child != null)
            child!
          else
            Text(value ?? '', style: AppTypography.bodyMedium),
        ],
      ),
    );
  }
}
```

---

## Task 4.7: DI Configuration

### File: `packages/features/claim/claim_presentation/lib/di/claim_injectable.dart`

```dart
import 'package:get_it/get_it.dart';
import 'package:injectable/injectable.dart';

import 'claim_injectable.config.dart';

@InjectableInit(asExtension: false)
GetIt configureClaimDependencies(
  GetIt getIt, {
  String? environment,
  EnvironmentFilter? environmentFilter,
}) =>
    init(getIt, environment: environment, environmentFilter: environmentFilter);
```

---

## Task 4.8: Public Exports

### File: `packages/features/claim/claim_presentation/lib/claim_presentation.dart`

```dart
library claim_presentation;

export 'di/claim_injectable.dart';
export 'src/module/claim_module.dart';
export 'src/navigation/claim_routes.dart';
export 'src/stores/claim_store.dart';
```

---

## Verification Checklist

- [ ] Domain layer:
  - [ ] `SubmitClaimUseCase`
  - [ ] `ValidateAddressUseCase`
  - [ ] DI configuration
- [ ] Presentation layer:
  - [ ] `ClaimStore` with MobX
  - [ ] `ClaimModule`
  - [ ] `ClaimRoutes`
  - [ ] `ClaimPage`
  - [ ] `ClaimResultPage`
- [ ] Code generation:
  - [ ] `melos run gen:mobx`
  - [ ] `melos run gen:injectable`
- [ ] UI testing:
  - [ ] Address input validation
  - [ ] Network switching
  - [ ] CAPTCHA integration
  - [ ] Submit flow
  - [ ] Success/error display

---

## Next Iteration

После успешного завершения итерации 4, переходим к **Iteration 5: Status Feature**
где создадим отображение статуса сети.
