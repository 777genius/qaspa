// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'faucet_stats_dto.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_FaucetStatsDto _$FaucetStatsDtoFromJson(Map<String, dynamic> json) =>
    _FaucetStatsDto(
      totalClaims: (json['total_claims'] as num).toInt(),
      totalAmountKas: json['total_amount_kas'] as String,
      uniqueAddresses: (json['unique_addresses'] as num).toInt(),
      claimsLast24h: (json['claims_last_24h'] as num).toInt(),
      amountLast24hKas: json['amount_last_24h_kas'] as String,
      pendingClaims: (json['pending_claims'] as num).toInt(),
      failedClaims: (json['failed_claims'] as num).toInt(),
    );

Map<String, dynamic> _$FaucetStatsDtoToJson(_FaucetStatsDto instance) =>
    <String, dynamic>{
      'total_claims': instance.totalClaims,
      'total_amount_kas': instance.totalAmountKas,
      'unique_addresses': instance.uniqueAddresses,
      'claims_last_24h': instance.claimsLast24h,
      'amount_last_24h_kas': instance.amountLast24hKas,
      'pending_claims': instance.pendingClaims,
      'failed_claims': instance.failedClaims,
    };
