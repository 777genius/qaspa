// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'claim.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_Claim _$ClaimFromJson(Map<String, dynamic> json) => _Claim(
  id: const ClaimIdConverter().fromJson(json['id'] as String),
  walletAddress: const WalletAddressConverter().fromJson(
    json['walletAddress'] as String,
  ),
  amount: const AmountConverter().fromJson(json['amount'] as String),
  network: const NetworkIdConverter().fromJson(json['network'] as String),
  status: const ClaimStatusConverter().fromJson(json['status'] as String),
  transactionId: const NullableTransactionIdConverter().fromJson(
    json['transactionId'] as String?,
  ),
  failureReason: json['failureReason'] as String?,
  createdAt: DateTime.parse(json['createdAt'] as String),
  completedAt: json['completedAt'] == null
      ? null
      : DateTime.parse(json['completedAt'] as String),
);

Map<String, dynamic> _$ClaimToJson(_Claim instance) => <String, dynamic>{
  'id': const ClaimIdConverter().toJson(instance.id),
  'walletAddress': const WalletAddressConverter().toJson(
    instance.walletAddress,
  ),
  'amount': const AmountConverter().toJson(instance.amount),
  'network': const NetworkIdConverter().toJson(instance.network),
  'status': const ClaimStatusConverter().toJson(instance.status),
  'transactionId': const NullableTransactionIdConverter().toJson(
    instance.transactionId,
  ),
  'failureReason': instance.failureReason,
  'createdAt': instance.createdAt.toIso8601String(),
  'completedAt': instance.completedAt?.toIso8601String(),
};
