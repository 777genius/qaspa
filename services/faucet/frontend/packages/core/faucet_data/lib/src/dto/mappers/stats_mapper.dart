import 'package:faucet_domain/faucet_domain.dart';

import 'package:faucet_data/src/dto/faucet_stats_dto.dart';

/// Maps stats DTOs to domain entities.
class StatsMapper {
  const StatsMapper._();

  /// Maps FaucetStatsDto to FaucetStats entity.
  static FaucetStats fromDto(FaucetStatsDto dto) {
    return FaucetStats(
      totalClaims: dto.totalClaims,
      totalAmount: Amount.fromKas(dto.totalAmountKas),
      uniqueAddresses: dto.uniqueAddresses,
      claimsLast24h: dto.claimsLast24h,
      amountLast24h: Amount.fromKas(dto.amountLast24hKas),
      pendingClaims: dto.pendingClaims,
      failedClaims: dto.failedClaims,
    );
  }
}
