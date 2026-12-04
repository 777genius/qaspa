// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'payout.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_Payout _$PayoutFromJson(Map<String, dynamic> json) => _Payout(
  id: (json['id'] as num).toInt(),
  type: $enumDecode(_$PayoutTypeEnumMap, json['type']),
  minerId: json['minerId'] as String,
  workerName: json['workerName'] as String?,
  amount: json['amount'] as String,
  address: json['address'] as String?,
  transactionId: json['transactionId'] as String?,
  blockHash: json['blockHash'] as String?,
  status: $enumDecode(_$PayoutStatusEnumMap, json['status']),
  createdAt: json['createdAt'] as String,
  confirmedAt: json['confirmedAt'] as String?,
);

Map<String, dynamic> _$PayoutToJson(_Payout instance) => <String, dynamic>{
  'id': instance.id,
  'type': _$PayoutTypeEnumMap[instance.type]!,
  'minerId': instance.minerId,
  'workerName': instance.workerName,
  'amount': instance.amount,
  'address': instance.address,
  'transactionId': instance.transactionId,
  'blockHash': instance.blockHash,
  'status': _$PayoutStatusEnumMap[instance.status]!,
  'createdAt': instance.createdAt,
  'confirmedAt': instance.confirmedAt,
};

const _$PayoutTypeEnumMap = {
  PayoutType.stealth: 'stealth',
  PayoutType.regular: 'regular',
};

const _$PayoutStatusEnumMap = {
  PayoutStatus.pending: 'PENDING',
  PayoutStatus.broadcasting: 'BROADCASTING',
  PayoutStatus.confirmed: 'CONFIRMED',
  PayoutStatus.failed: 'FAILED',
};
