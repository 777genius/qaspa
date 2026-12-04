// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'network_status_dto.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_NetworkStatusDto _$NetworkStatusDtoFromJson(Map<String, dynamic> json) =>
    _NetworkStatusDto(
      network: json['network'] as String,
      enabled: json['enabled'] as bool,
      balance: (json['balance'] as num).toInt(),
      balanceFormatted: json['balance_formatted'] as String,
      payoutAmount: (json['payout_amount'] as num).toInt(),
      payoutAmountFormatted: json['payout_amount_formatted'] as String,
      isSynced: json['is_synced'] as bool,
      isOperational: json['is_operational'] as bool,
    );

Map<String, dynamic> _$NetworkStatusDtoToJson(_NetworkStatusDto instance) =>
    <String, dynamic>{
      'network': instance.network,
      'enabled': instance.enabled,
      'balance': instance.balance,
      'balance_formatted': instance.balanceFormatted,
      'payout_amount': instance.payoutAmount,
      'payout_amount_formatted': instance.payoutAmountFormatted,
      'is_synced': instance.isSynced,
      'is_operational': instance.isOperational,
    };
