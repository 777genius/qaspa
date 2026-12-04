// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'network_status.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_NetworkStatus _$NetworkStatusFromJson(Map<String, dynamic> json) =>
    _NetworkStatus(
      network: const NetworkIdConverter().fromJson(json['network'] as String),
      enabled: json['enabled'] as bool,
      balance: const AmountConverter().fromJson(json['balance'] as String),
      payoutAmount: const AmountConverter().fromJson(
        json['payoutAmount'] as String,
      ),
      isSynced: json['isSynced'] as bool,
      isOperational: json['isOperational'] as bool,
    );

Map<String, dynamic> _$NetworkStatusToJson(_NetworkStatus instance) =>
    <String, dynamic>{
      'network': const NetworkIdConverter().toJson(instance.network),
      'enabled': instance.enabled,
      'balance': const AmountConverter().toJson(instance.balance),
      'payoutAmount': const AmountConverter().toJson(instance.payoutAmount),
      'isSynced': instance.isSynced,
      'isOperational': instance.isOperational,
    };
