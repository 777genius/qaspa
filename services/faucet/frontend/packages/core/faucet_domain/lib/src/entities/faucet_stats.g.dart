// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'faucet_stats.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_FaucetStats _$FaucetStatsFromJson(Map<String, dynamic> json) => _FaucetStats(
  totalClaims: (json['totalClaims'] as num).toInt(),
  totalAmount: const AmountConverter().fromJson(json['totalAmount'] as String),
  uniqueAddresses: (json['uniqueAddresses'] as num).toInt(),
  claimsLast24h: (json['claimsLast24h'] as num).toInt(),
  amountLast24h: const AmountConverter().fromJson(
    json['amountLast24h'] as String,
  ),
  pendingClaims: (json['pendingClaims'] as num).toInt(),
  failedClaims: (json['failedClaims'] as num).toInt(),
);

Map<String, dynamic> _$FaucetStatsToJson(_FaucetStats instance) =>
    <String, dynamic>{
      'totalClaims': instance.totalClaims,
      'totalAmount': const AmountConverter().toJson(instance.totalAmount),
      'uniqueAddresses': instance.uniqueAddresses,
      'claimsLast24h': instance.claimsLast24h,
      'amountLast24h': const AmountConverter().toJson(instance.amountLast24h),
      'pendingClaims': instance.pendingClaims,
      'failedClaims': instance.failedClaims,
    };
