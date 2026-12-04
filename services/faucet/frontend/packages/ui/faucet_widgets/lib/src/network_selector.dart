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
    final textTheme = Theme.of(context).textTheme;

    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.sm,
        vertical: AppSpacing.xxs,
      ),
      decoration: BoxDecoration(
        color: AppColors.surfaceLight,
        borderRadius: BorderRadius.circular(AppRadii.md),
        border: Border.all(color: AppColors.primary.withValues(alpha: 0.3)),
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
                  const SizedBox(width: AppSpacing.xxs),
                  Text(
                    network.displayName,
                    style: textTheme.bodyMedium,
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
