import 'package:freezed_annotation/freezed_annotation.dart';

part 'network_status_dto.freezed.dart';
part 'network_status_dto.g.dart';

/// DTO for network status response.
@freezed
sealed class NetworkStatusDto with _$NetworkStatusDto {
  const factory NetworkStatusDto({
    required String network,
    required bool enabled,
    required int balance,
    @JsonKey(name: 'balance_formatted') required String balanceFormatted,
    @JsonKey(name: 'payout_amount') required int payoutAmount,
    @JsonKey(name: 'payout_amount_formatted') required String payoutAmountFormatted,
    @JsonKey(name: 'is_synced') required bool isSynced,
    @JsonKey(name: 'is_operational') required bool isOperational,
  }) = _NetworkStatusDto;

  factory NetworkStatusDto.fromJson(Map<String, dynamic> json) =>
      _$NetworkStatusDtoFromJson(json);
}
