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
    this.theme = TurnstileCaptchaTheme.auto,
  });

  final String siteKey;
  final ValueChanged<String> onTokenReceived;
  final VoidCallback? onError;
  final TurnstileCaptchaTheme theme;

  @override
  State<TurnstileCaptcha> createState() => _TurnstileCaptchaState();
}

class _TurnstileCaptchaState extends State<TurnstileCaptcha> {
  bool _hasError = false;

  void _handleSuccess(String token) {
    setState(() => _hasError = false);
    widget.onTokenReceived(token);
  }

  void _handleError() {
    setState(() => _hasError = true);
    widget.onError?.call();
  }

  void _retry() {
    setState(() => _hasError = false);
  }

  @override
  Widget build(BuildContext context) {
    if (_hasError) {
      return _CaptchaErrorState(onRetry: _retry);
    }

    final turnstileTheme = switch (widget.theme) {
      TurnstileCaptchaTheme.light => TurnstileTheme.light,
      TurnstileCaptchaTheme.dark => TurnstileTheme.dark,
      TurnstileCaptchaTheme.auto => TurnstileTheme.auto,
    };

    return CloudflareTurnstile(
      siteKey: widget.siteKey,
      options: TurnstileOptions(theme: turnstileTheme),
      onTokenReceived: _handleSuccess,
      onTokenExpired: _retry,
      onError: (error) => _handleError(),
    );
  }
}

class _CaptchaErrorState extends StatelessWidget {
  const _CaptchaErrorState({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.error.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(AppRadii.md),
      ),
      child: Column(
        children: [
          const Icon(Icons.error_outline, color: AppColors.error, size: 32),
          const SizedBox(height: AppSpacing.sm),
          Text(
            'CAPTCHA failed to load',
            style: textTheme.bodyMedium?.copyWith(color: AppColors.error),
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

enum TurnstileCaptchaTheme { light, dark, auto }
