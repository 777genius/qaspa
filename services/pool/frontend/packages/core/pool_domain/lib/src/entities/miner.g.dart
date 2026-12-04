// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'miner.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_Miner _$MinerFromJson(Map<String, dynamic> json) => _Miner(
  id: json['id'] as String,
  workerName: json['workerName'] as String,
  balance: json['balance'] as String,
  totalPaid: json['totalPaid'] as String,
  totalEarned: json['totalEarned'] as String,
  isStealth: json['isStealth'] as bool,
  payoutAddress: json['payoutAddress'] as String?,
  firstSeenAt: json['firstSeenAt'] as String,
  lastShareAt: json['lastShareAt'] as String?,
  isOnline: json['isOnline'] as bool,
  shares24h: (json['shares24h'] as num?)?.toInt() ?? 0,
  blocksFound: (json['blocksFound'] as num?)?.toInt() ?? 0,
);

Map<String, dynamic> _$MinerToJson(_Miner instance) => <String, dynamic>{
  'id': instance.id,
  'workerName': instance.workerName,
  'balance': instance.balance,
  'totalPaid': instance.totalPaid,
  'totalEarned': instance.totalEarned,
  'isStealth': instance.isStealth,
  'payoutAddress': instance.payoutAddress,
  'firstSeenAt': instance.firstSeenAt,
  'lastShareAt': instance.lastShareAt,
  'isOnline': instance.isOnline,
  'shares24h': instance.shares24h,
  'blocksFound': instance.blocksFound,
};
