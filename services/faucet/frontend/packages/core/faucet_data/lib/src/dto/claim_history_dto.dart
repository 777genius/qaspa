import 'package:freezed_annotation/freezed_annotation.dart';

part 'claim_history_dto.freezed.dart';
part 'claim_history_dto.g.dart';

/// DTO for claim history item.
@freezed
sealed class ClaimHistoryDto with _$ClaimHistoryDto {
  const factory ClaimHistoryDto({
    @JsonKey(name: 'claim_id') required String claimId,
    @JsonKey(name: 'transaction_id') String? transactionId,
    required int amount,
    @JsonKey(name: 'amount_formatted') required String amountFormatted,
    required String status,
    @JsonKey(name: 'created_at') required String createdAt,
  }) = _ClaimHistoryDto;

  factory ClaimHistoryDto.fromJson(Map<String, dynamic> json) =>
      _$ClaimHistoryDtoFromJson(json);
}
