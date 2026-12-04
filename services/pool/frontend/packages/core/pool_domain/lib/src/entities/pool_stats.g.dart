// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'pool_stats.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_PoolStats _$PoolStatsFromJson(Map<String, dynamic> json) => _PoolStats(
  hashrate: (json['hashrate'] as num).toDouble(),
  connectedMiners: (json['connectedMiners'] as num).toInt(),
  activeWorkers: (json['activeWorkers'] as num).toInt(),
  blocksFound: (json['blocksFound'] as num).toInt(),
  blocksConfirmed: (json['blocksConfirmed'] as num).toInt(),
  totalPaid: json['totalPaid'] as String,
  sharesAccepted: (json['sharesAccepted'] as num).toInt(),
  sharesRejected: (json['sharesRejected'] as num).toInt(),
  currentDaaScore: json['currentDaaScore'] as String?,
  nodeConnected: json['nodeConnected'] as bool,
  nodeSynced: json['nodeSynced'] as bool,
  uptime: (json['uptime'] as num).toInt(),
);

Map<String, dynamic> _$PoolStatsToJson(_PoolStats instance) =>
    <String, dynamic>{
      'hashrate': instance.hashrate,
      'connectedMiners': instance.connectedMiners,
      'activeWorkers': instance.activeWorkers,
      'blocksFound': instance.blocksFound,
      'blocksConfirmed': instance.blocksConfirmed,
      'totalPaid': instance.totalPaid,
      'sharesAccepted': instance.sharesAccepted,
      'sharesRejected': instance.sharesRejected,
      'currentDaaScore': instance.currentDaaScore,
      'nodeConnected': instance.nodeConnected,
      'nodeSynced': instance.nodeSynced,
      'uptime': instance.uptime,
    };
