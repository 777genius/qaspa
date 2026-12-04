import 'package:faucet_domain/src/converters/json_converters.dart';
import 'package:faucet_domain/src/value_objects/amount.dart';
import 'package:freezed_annotation/freezed_annotation.dart';

part 'faucet_stats.freezed.dart';
part 'faucet_stats.g.dart';

/// Overall faucet statistics.
@freezed
sealed class FaucetStats with _$FaucetStats {
  const FaucetStats._();

  @JsonSerializable(converters: [AmountConverter()])
  const factory FaucetStats({
    required int totalClaims,
    required Amount totalAmount,
    required int uniqueAddresses,
    required int claimsLast24h,
    required Amount amountLast24h,
    required int pendingClaims,
    required int failedClaims,
  }) = _FaucetStats;

  /// Success rate percentage.
  double get successRate {
    final total = totalClaims - pendingClaims;
    if (total <= 0) return 100.0;
    return ((total - failedClaims) / total) * 100;
  }

  factory FaucetStats.fromJson(Map<String, dynamic> json) =>
      _$FaucetStatsFromJson(json);
}
