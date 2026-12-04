// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'claim_response_dto.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_ClaimResponseDto _$ClaimResponseDtoFromJson(Map<String, dynamic> json) =>
    _ClaimResponseDto(
      claimId: json['claim_id'] as String,
      transactionId: json['transaction_id'] as String?,
      amount: (json['amount'] as num).toInt(),
      amountFormatted: json['amount_formatted'] as String,
      status: json['status'] as String,
      message: json['message'] as String?,
    );

Map<String, dynamic> _$ClaimResponseDtoToJson(_ClaimResponseDto instance) =>
    <String, dynamic>{
      'claim_id': instance.claimId,
      'transaction_id': instance.transactionId,
      'amount': instance.amount,
      'amount_formatted': instance.amountFormatted,
      'status': instance.status,
      'message': instance.message,
    };
