// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'pool_block.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_PoolBlock _$PoolBlockFromJson(Map<String, dynamic> json) => _PoolBlock(
  id: (json['id'] as num).toInt(),
  hash: json['hash'] as String,
  daaScore: json['daaScore'] as String,
  blueScore: json['blueScore'] as String?,
  minerId: json['minerId'] as String,
  workerName: json['workerName'] as String?,
  reward: json['reward'] as String,
  fees: json['fees'] as String,
  status: $enumDecode(_$BlockStatusEnumMap, json['status']),
  confirmations: (json['confirmations'] as num).toInt(),
  foundAt: json['foundAt'] as String,
  confirmedAt: json['confirmedAt'] as String?,
);

Map<String, dynamic> _$PoolBlockToJson(_PoolBlock instance) =>
    <String, dynamic>{
      'id': instance.id,
      'hash': instance.hash,
      'daaScore': instance.daaScore,
      'blueScore': instance.blueScore,
      'minerId': instance.minerId,
      'workerName': instance.workerName,
      'reward': instance.reward,
      'fees': instance.fees,
      'status': _$BlockStatusEnumMap[instance.status]!,
      'confirmations': instance.confirmations,
      'foundAt': instance.foundAt,
      'confirmedAt': instance.confirmedAt,
    };

const _$BlockStatusEnumMap = {
  BlockStatus.pending: 'PENDING',
  BlockStatus.confirmed: 'CONFIRMED',
  BlockStatus.orphaned: 'ORPHANED',
  BlockStatus.rejected: 'REJECTED',
};
