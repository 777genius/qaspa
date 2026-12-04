import 'package:freezed_annotation/freezed_annotation.dart';

part 'claim_response_dto.freezed.dart';
part 'claim_response_dto.g.dart';

/// DTO for claim API response.
@freezed
sealed class ClaimResponseDto with _$ClaimResponseDto {
  const factory ClaimResponseDto({
    @JsonKey(name: 'claim_id') required String claimId,
    @JsonKey(name: 'transaction_id') String? transactionId,
    required int amount,
    @JsonKey(name: 'amount_formatted') required String amountFormatted,
    required String status,
    String? message,
  }) = _ClaimResponseDto;

  factory ClaimResponseDto.fromJson(Map<String, dynamic> json) =>
      _$ClaimResponseDtoFromJson(json);
}
