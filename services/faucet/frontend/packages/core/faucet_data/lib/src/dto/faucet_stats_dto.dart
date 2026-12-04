import 'package:freezed_annotation/freezed_annotation.dart';

part 'faucet_stats_dto.freezed.dart';
part 'faucet_stats_dto.g.dart';

/// DTO for faucet statistics.
@freezed
sealed class FaucetStatsDto with _$FaucetStatsDto {
  const factory FaucetStatsDto({
    @JsonKey(name: 'total_claims') required int totalClaims,
    @JsonKey(name: 'total_amount_kas') required String totalAmountKas,
    @JsonKey(name: 'unique_addresses') required int uniqueAddresses,
    @JsonKey(name: 'claims_last_24h') required int claimsLast24h,
    @JsonKey(name: 'amount_last_24h_kas') required String amountLast24hKas,
    @JsonKey(name: 'pending_claims') required int pendingClaims,
    @JsonKey(name: 'failed_claims') required int failedClaims,
  }) = _FaucetStatsDto;

  factory FaucetStatsDto.fromJson(Map<String, dynamic> json) =>
      _$FaucetStatsDtoFromJson(json);
}
