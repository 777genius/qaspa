# Iteration 3: Design System Integration

## Goal

Интегрировать design system из wallet/flutter. Добавить специфичные для faucet компоненты.
Обеспечить единый визуальный стиль с основным кошельком Kaspa.

## Deliverables

1. Symlink или copy design_system из wallet
2. Faucet-specific widgets
3. Theme configuration для web

---

## Task 3.1: Design System Integration Strategy

### Option A: Symlink (Recommended for development)

```bash
cd services/faucet/frontend/packages/ui/
ln -s ../../../../../wallet/flutter/packages/ui/design_system design_system
```

**Преимущества:**
- Автоматические обновления из wallet
- Единый source of truth
- Меньше дубликатов

**Недостатки:**
- Зависимость от wallet репозитория
- Нужен wallet checkout для сборки

### Option B: Copy (Recommended for production/CI)

```bash
cp -r ../../../../../wallet/flutter/packages/ui/design_system packages/ui/
```

**Преимущества:**
- Независимость от wallet
- Стабильная версия

**Недостатки:**
- Ручное обновление
- Возможная рассинхронизация

### Recommended Approach

Для разработки используем symlink, для CI/production - копируем.

Добавить в `melos.yaml`:

```yaml
scripts:
  sync:design:
    run: |
      cp -r ../wallet/flutter/packages/ui/design_system packages/ui/
    description: Sync design system from wallet
```

---

## Task 3.2: Verify Design System Structure

Design system из wallet должен иметь следующую структуру:

```
packages/ui/design_system/
├── lib/
│   ├── design_system.dart
│   └── src/
│       ├── tokens/
│       │   ├── colors.dart
│       │   ├── typography.dart
│       │   ├── spacing.dart
│       │   └── radii.dart
│       ├── theme/
│       │   ├── app_theme.dart
│       │   ├── light_theme.dart
│       │   └── dark_theme.dart
│       └── widgets/
│           ├── buttons/
│           ├── inputs/
│           ├── cards/
│           ├── feedback/
│           ├── display/
│           └── layout/
└── pubspec.yaml
```

---

## Task 3.3: Faucet-Specific Widgets

Создаём дополнительные виджеты специфичные для faucet в presentation пакетах features.
Общие виджеты для faucet можно добавить в отдельный пакет.

### File: `packages/ui/faucet_widgets/pubspec.yaml`

```yaml
name: faucet_widgets
description: Faucet-specific UI widgets
version: 0.1.0
publish_to: none

environment:
  sdk: ^3.6.0
  flutter: ">=3.27.0"

resolution: workspace

dependencies:
  flutter:
    sdk: flutter
  design_system:
  faucet_domain:
```

### File: `packages/ui/faucet_widgets/lib/src/network_selector.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:flutter/material.dart';

/// Network selector dropdown for faucet.
class NetworkSelector extends StatelessWidget {
  const NetworkSelector({
    super.key,
    required this.selectedNetwork,
    required this.availableNetworks,
    required this.onNetworkChanged,
  });

  final NetworkId selectedNetwork;
  final List<NetworkId> availableNetworks;
  final ValueChanged<NetworkId> onNetworkChanged;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.sm,
        vertical: AppSpacing.xxs,
      ),
      decoration: BoxDecoration(
        color: AppColors.surfaceLight,
        borderRadius: BorderRadius.circular(AppRadii.md),
        border: Border.all(color: AppColors.primary.withOpacity(0.3)),
      ),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<NetworkId>(
          value: selectedNetwork,
          isDense: true,
          icon: const Icon(Icons.keyboard_arrow_down, color: AppColors.primary),
          items: availableNetworks.map((network) {
            return DropdownMenuItem(
              value: network,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _NetworkIcon(network: network),
                  const SizedBox(width: AppSpacing.xs),
                  Text(
                    network.displayName,
                    style: AppTypography.bodyMedium,
                  ),
                ],
              ),
            );
          }).toList(),
          onChanged: (network) {
            if (network != null) {
              onNetworkChanged(network);
            }
          },
        ),
      ),
    );
  }
}

class _NetworkIcon extends StatelessWidget {
  const _NetworkIcon({required this.network});

  final NetworkId network;

  @override
  Widget build(BuildContext context) {
    final color = switch (network) {
      NetworkId.mainnet => AppColors.success,
      NetworkId.testnet => AppColors.warning,
      NetworkId.devnet => AppColors.primary,
      NetworkId.simnet => Colors.grey,
    };

    return Container(
      width: 8,
      height: 8,
      decoration: BoxDecoration(
        color: color,
        shape: BoxShape.circle,
      ),
    );
  }
}
```

### File: `packages/ui/faucet_widgets/lib/src/address_input_field.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Specialized text field for wallet address input.
class AddressInputField extends StatefulWidget {
  const AddressInputField({
    super.key,
    required this.network,
    required this.onAddressChanged,
    this.initialAddress,
    this.enabled = true,
  });

  final NetworkId network;
  final ValueChanged<WalletAddress?> onAddressChanged;
  final String? initialAddress;
  final bool enabled;

  @override
  State<AddressInputField> createState() => _AddressInputFieldState();
}

class _AddressInputFieldState extends State<AddressInputField> {
  late TextEditingController _controller;
  String? _errorText;
  bool _isValid = false;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.initialAddress);
    _validateAddress(_controller.text);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _validateAddress(String value) {
    if (value.isEmpty) {
      setState(() {
        _errorText = null;
        _isValid = false;
      });
      widget.onAddressChanged(null);
      return;
    }

    try {
      final address = WalletAddress.fromString(value);

      if (!address.isCompatibleWith(widget.network)) {
        setState(() {
          _errorText = 'Address is for ${address.network.displayName}, '
              'expected ${widget.network.displayName}';
          _isValid = false;
        });
        widget.onAddressChanged(null);
        return;
      }

      setState(() {
        _errorText = null;
        _isValid = true;
      });
      widget.onAddressChanged(address);
    } on FormatException catch (e) {
      setState(() {
        _errorText = e.message;
        _isValid = false;
      });
      widget.onAddressChanged(null);
    }
  }

  Future<void> _pasteFromClipboard() async {
    final data = await Clipboard.getData(Clipboard.kTextPlain);
    if (data?.text != null) {
      _controller.text = data!.text!.trim();
      _validateAddress(_controller.text);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Wallet Address',
          style: AppTypography.labelLarge,
        ),
        const SizedBox(height: AppSpacing.xxs),
        AppTextField(
          controller: _controller,
          enabled: widget.enabled,
          hintText: '${widget.network.prefix}:qz...',
          errorText: _errorText,
          suffixIcon: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (_isValid)
                const Icon(Icons.check_circle, color: AppColors.success, size: 20),
              IconButton(
                icon: const Icon(Icons.paste, size: 20),
                onPressed: widget.enabled ? _pasteFromClipboard : null,
                tooltip: 'Paste from clipboard',
              ),
            ],
          ),
          onChanged: _validateAddress,
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          'Enter your ${widget.network.displayName} address to receive tokens',
          style: AppTypography.bodySmall.copyWith(
            color: AppColors.textSecondary,
          ),
        ),
      ],
    );
  }
}
```

### File: `packages/ui/faucet_widgets/lib/src/claim_status_badge.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:flutter/material.dart';

/// Badge displaying claim status.
class ClaimStatusBadge extends StatelessWidget {
  const ClaimStatusBadge({
    super.key,
    required this.status,
    this.size = ClaimStatusBadgeSize.medium,
  });

  final ClaimStatus status;
  final ClaimStatusBadgeSize size;

  @override
  Widget build(BuildContext context) {
    final (backgroundColor, textColor, icon) = _getStatusStyle();

    final (fontSize, iconSize, padding) = switch (size) {
      ClaimStatusBadgeSize.small => (11.0, 12.0, const EdgeInsets.symmetric(horizontal: 6, vertical: 2)),
      ClaimStatusBadgeSize.medium => (12.0, 14.0, const EdgeInsets.symmetric(horizontal: 8, vertical: 4)),
      ClaimStatusBadgeSize.large => (14.0, 16.0, const EdgeInsets.symmetric(horizontal: 12, vertical: 6)),
    };

    return Container(
      padding: padding,
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(AppRadii.sm),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, color: textColor, size: iconSize),
          const SizedBox(width: 4),
          Text(
            status.displayName,
            style: TextStyle(
              color: textColor,
              fontSize: fontSize,
              fontWeight: FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }

  (Color, Color, IconData) _getStatusStyle() {
    return switch (status) {
      ClaimStatus.pending => (
          Colors.orange.withOpacity(0.1),
          Colors.orange,
          Icons.schedule,
        ),
      ClaimStatus.processing => (
          Colors.blue.withOpacity(0.1),
          Colors.blue,
          Icons.sync,
        ),
      ClaimStatus.submitted => (
          Colors.blue.withOpacity(0.1),
          Colors.blue,
          Icons.send,
        ),
      ClaimStatus.completed => (
          AppColors.success.withOpacity(0.1),
          AppColors.success,
          Icons.check_circle,
        ),
      ClaimStatus.failed => (
          AppColors.error.withOpacity(0.1),
          AppColors.error,
          Icons.error,
        ),
      ClaimStatus.rejected => (
          AppColors.error.withOpacity(0.1),
          AppColors.error,
          Icons.block,
        ),
    };
  }
}

enum ClaimStatusBadgeSize { small, medium, large }
```

### File: `packages/ui/faucet_widgets/lib/src/faucet_balance_card.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:flutter/material.dart';

/// Card displaying faucet balance and payout info.
class FaucetBalanceCard extends StatelessWidget {
  const FaucetBalanceCard({
    super.key,
    required this.status,
    this.isLoading = false,
  });

  final NetworkStatus? status;
  final bool isLoading;

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 0,
      color: AppColors.surfaceLight,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadii.lg),
        side: BorderSide(color: AppColors.primary.withOpacity(0.2)),
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: isLoading
            ? const Center(child: CircularProgressIndicator())
            : status == null
                ? const Text('Unable to load status')
                : _FaucetBalanceContent(status: status!),
      ),
    );
  }
}

class _FaucetBalanceContent extends StatelessWidget {
  const _FaucetBalanceContent({required this.status});

  final NetworkStatus status;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _FaucetStatusIndicator(canClaim: status.canClaim),
        const SizedBox(height: AppSpacing.md),
        _InfoRow(
          label: 'Payout Amount',
          value: status.payoutAmount.compactFormatted,
          icon: Icons.payments_outlined,
        ),
        const SizedBox(height: AppSpacing.sm),
        _InfoRow(
          label: 'Faucet Balance',
          value: status.balance.compactFormatted,
          icon: Icons.account_balance_wallet_outlined,
        ),
        if (!status.canClaim && status.unavailableReason != null)
          _UnavailableReasonBanner(reason: status.unavailableReason!),
      ],
    );
  }
}

class _FaucetStatusIndicator extends StatelessWidget {
  const _FaucetStatusIndicator({required this.canClaim});

  final bool canClaim;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 8,
          height: 8,
          decoration: BoxDecoration(
            color: canClaim ? AppColors.success : AppColors.error,
            shape: BoxShape.circle,
          ),
        ),
        const SizedBox(width: AppSpacing.xs),
        Text(
          canClaim ? 'Faucet Online' : 'Faucet Offline',
          style: AppTypography.labelMedium.copyWith(
            color: canClaim ? AppColors.success : AppColors.error,
          ),
        ),
      ],
    );
  }
}

class _UnavailableReasonBanner extends StatelessWidget {
  const _UnavailableReasonBanner({required this.reason});

  final String reason;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.md),
      child: Container(
        padding: const EdgeInsets.all(AppSpacing.sm),
        decoration: BoxDecoration(
          color: AppColors.error.withOpacity(0.1),
          borderRadius: BorderRadius.circular(AppRadii.sm),
        ),
        child: Row(
          children: [
            const Icon(Icons.info_outline, color: AppColors.error, size: 16),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: Text(
                reason,
                style: AppTypography.bodySmall.copyWith(color: AppColors.error),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({
    required this.label,
    required this.value,
    required this.icon,
  });

  final String label;
  final String value;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 18, color: AppColors.textSecondary),
        const SizedBox(width: AppSpacing.xs),
        Text(
          label,
          style: AppTypography.bodySmall.copyWith(color: AppColors.textSecondary),
        ),
        const Spacer(),
        Text(
          value,
          style: AppTypography.bodyMedium.copyWith(fontWeight: FontWeight.w600),
        ),
      ],
    );
  }
}
```

---

## Task 3.4: CAPTCHA Widget

### File: `packages/ui/faucet_widgets/lib/src/turnstile_captcha.dart`

```dart
import 'package:cloudflare_turnstile/cloudflare_turnstile.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter/material.dart';

/// Cloudflare Turnstile CAPTCHA widget wrapper.
class TurnstileCaptcha extends StatefulWidget {
  const TurnstileCaptcha({
    super.key,
    required this.siteKey,
    required this.onTokenReceived,
    this.onError,
    this.theme = TurnstileTheme.auto,
  });

  final String siteKey;
  final ValueChanged<String> onTokenReceived;
  final VoidCallback? onError;
  final TurnstileTheme theme;

  @override
  State<TurnstileCaptcha> createState() => _TurnstileCaptchaState();
}

class _TurnstileCaptchaState extends State<TurnstileCaptcha> {
  final TurnstileController _controller = TurnstileController();
  bool _hasError = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _handleSuccess(String token) {
    setState(() => _hasError = false);
    widget.onTokenReceived(token);
  }

  void _handleError(String error) {
    setState(() => _hasError = true);
    widget.onError?.call();
  }

  void _retry() {
    setState(() => _hasError = false);
    _controller.refreshToken();
  }

  @override
  Widget build(BuildContext context) {
    if (_hasError) {
      return _CaptchaErrorState(onRetry: _retry);
    }

    return CloudFlareTurnstile(
      siteKey: widget.siteKey,
      controller: _controller,
      options: TurnstileOptions(
        theme: widget.theme,
        size: TurnstileSize.normal,
        language: 'auto',
      ),
      onTokenReceived: _handleSuccess,
      onTokenExpired: () => _controller.refreshToken(),
      onError: _handleError,
    );
  }
}

class _CaptchaErrorState extends StatelessWidget {
  const _CaptchaErrorState({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.error.withOpacity(0.1),
        borderRadius: BorderRadius.circular(AppRadii.md),
      ),
      child: Column(
        children: [
          const Icon(Icons.error_outline, color: AppColors.error, size: 32),
          const SizedBox(height: AppSpacing.sm),
          Text(
            'CAPTCHA failed to load',
            style: AppTypography.bodyMedium.copyWith(color: AppColors.error),
          ),
          const SizedBox(height: AppSpacing.sm),
          TextButton(
            onPressed: onRetry,
            child: const Text('Retry'),
          ),
        ],
      ),
    );
  }
}

enum TurnstileTheme { light, dark, auto }
```

---

## Task 3.5: Export faucet_widgets

### File: `packages/ui/faucet_widgets/lib/faucet_widgets.dart`

```dart
library faucet_widgets;

export 'src/address_input_field.dart';
export 'src/claim_status_badge.dart';
export 'src/faucet_balance_card.dart';
export 'src/network_selector.dart';
export 'src/turnstile_captcha.dart';
```

---

## Task 3.6: Update Workspace

Добавить `faucet_widgets` в workspace:

### Update: `services/faucet/frontend/pubspec.yaml`

```yaml
workspace:
  # ... existing
  # UI
  - packages/ui/design_system
  - packages/ui/faucet_widgets  # Add this
```

---

## Task 3.7: Web-specific Theme Adjustments

### File: `apps/web/lib/src/theme/web_theme_extensions.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:flutter/material.dart';

/// Web-specific theme extensions.
extension WebThemeExtensions on ThemeData {
  /// Apply web-specific adjustments.
  ThemeData withWebAdjustments() {
    return copyWith(
      // Larger tap targets for mouse
      materialTapTargetSize: MaterialTapTargetSize.padded,

      // Scrollbar theme
      scrollbarTheme: ScrollbarThemeData(
        thumbVisibility: WidgetStateProperty.all(true),
        thickness: WidgetStateProperty.all(8),
        thumbColor: WidgetStateProperty.all(AppColors.primary.withOpacity(0.5)),
        radius: const Radius.circular(4),
      ),

      // Text selection
      textSelectionTheme: TextSelectionThemeData(
        cursorColor: AppColors.primary,
        selectionColor: AppColors.primary.withOpacity(0.3),
        selectionHandleColor: AppColors.primary,
      ),
    );
  }
}
```

---

## Verification Checklist

- [ ] Design system integrated (symlink or copy)
- [ ] `faucet_widgets` package created
- [ ] Widgets implemented:
  - [ ] `NetworkSelector`
  - [ ] `AddressInputField`
  - [ ] `ClaimStatusBadge`
  - [ ] `FaucetBalanceCard`
  - [ ] `TurnstileCaptcha`
- [ ] Web theme adjustments created
- [ ] All widgets build without errors
- [ ] Visual test on web browser

---

## Next Iteration

После успешного завершения итерации 3, переходим к **Iteration 4: Claim Feature**
где создадим главный функционал faucet - форму получения токенов.
