// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'claim_history_dto.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_ClaimHistoryDto _$ClaimHistoryDtoFromJson(Map<String, dynamic> json) =>
    _ClaimHistoryDto(
      claimId: json['claim_id'] as String,
      transactionId: json['transaction_id'] as String?,
      amount: (json['amount'] as num).toInt(),
      amountFormatted: json['amount_formatted'] as String,
      status: json['status'] as String,
      createdAt: json['created_at'] as String,
    );

Map<String, dynamic> _$ClaimHistoryDtoToJson(_ClaimHistoryDto instance) =>
    <String, dynamic>{
      'claim_id': instance.claimId,
      'transaction_id': instance.transactionId,
      'amount': instance.amount,
      'amount_formatted': instance.amountFormatted,
      'status': instance.status,
      'created_at': instance.createdAt,
    };
