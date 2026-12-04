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
        side: BorderSide(color: AppColors.primary.withValues(alpha: 0.2)),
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
    final textTheme = Theme.of(context).textTheme;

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
        const SizedBox(width: AppSpacing.xxs),
        Text(
          canClaim ? 'Faucet Online' : 'Faucet Offline',
          style: textTheme.labelMedium?.copyWith(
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
    final textTheme = Theme.of(context).textTheme;

    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.md),
      child: Container(
        padding: const EdgeInsets.all(AppSpacing.sm),
        decoration: BoxDecoration(
          color: AppColors.error.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(AppRadii.sm),
        ),
        child: Row(
          children: [
            const Icon(Icons.info_outline, color: AppColors.error, size: 16),
            const SizedBox(width: AppSpacing.xxs),
            Expanded(
              child: Text(
                reason,
                style: textTheme.bodySmall?.copyWith(color: AppColors.error),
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
    final textTheme = Theme.of(context).textTheme;

    return Row(
      children: [
        Icon(icon, size: 18, color: AppColors.onSurfaceVariantLight),
        const SizedBox(width: AppSpacing.xxs),
        Text(
          label,
          style: textTheme.bodySmall?.copyWith(color: AppColors.onSurfaceVariantLight),
        ),
        const Spacer(),
        Text(
          value,
          style: textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600),
        ),
      ],
    );
  }
}
