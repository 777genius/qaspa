// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'miner_detail.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_MinerDetail _$MinerDetailFromJson(Map<String, dynamic> json) => _MinerDetail(
  address: json['address'] as String,
  isStealth: json['isStealth'] as bool,
  balance: json['balance'] as String,
  totalEarned: json['totalEarned'] as String,
  totalPaid: json['totalPaid'] as String,
  currentHashrate: (json['currentHashrate'] as num).toDouble(),
  averageHashrate24h: (json['averageHashrate24h'] as num).toDouble(),
  activeWorkers: (json['activeWorkers'] as num).toInt(),
  workers: (json['workers'] as List<dynamic>)
      .map((e) => MinerWorker.fromJson(e as Map<String, dynamic>))
      .toList(),
  shares24h: (json['shares24h'] as num).toInt(),
  blocksFound: (json['blocksFound'] as num).toInt(),
  recentBlocks: (json['recentBlocks'] as List<dynamic>)
      .map((e) => MinerBlock.fromJson(e as Map<String, dynamic>))
      .toList(),
  recentPayouts: (json['recentPayouts'] as List<dynamic>)
      .map((e) => MinerPayout.fromJson(e as Map<String, dynamic>))
      .toList(),
  firstSeenAt: json['firstSeenAt'] as String,
  lastShareAt: json['lastShareAt'] as String?,
  isOnline: json['isOnline'] as bool,
);

Map<String, dynamic> _$MinerDetailToJson(_MinerDetail instance) =>
    <String, dynamic>{
      'address': instance.address,
      'isStealth': instance.isStealth,
      'balance': instance.balance,
      'totalEarned': instance.totalEarned,
      'totalPaid': instance.totalPaid,
      'currentHashrate': instance.currentHashrate,
      'averageHashrate24h': instance.averageHashrate24h,
      'activeWorkers': instance.activeWorkers,
      'workers': instance.workers,
      'shares24h': instance.shares24h,
      'blocksFound': instance.blocksFound,
      'recentBlocks': instance.recentBlocks,
      'recentPayouts': instance.recentPayouts,
      'firstSeenAt': instance.firstSeenAt,
      'lastShareAt': instance.lastShareAt,
      'isOnline': instance.isOnline,
    };

_MinerWorker _$MinerWorkerFromJson(Map<String, dynamic> json) => _MinerWorker(
  name: json['name'] as String,
  hashrate: (json['hashrate'] as num).toDouble(),
  sharesAccepted: (json['sharesAccepted'] as num).toInt(),
  sharesRejected: (json['sharesRejected'] as num).toInt(),
  isOnline: json['isOnline'] as bool,
  lastShareAt: json['lastShareAt'] as String?,
);

Map<String, dynamic> _$MinerWorkerToJson(_MinerWorker instance) =>
    <String, dynamic>{
      'name': instance.name,
      'hashrate': instance.hashrate,
      'sharesAccepted': instance.sharesAccepted,
      'sharesRejected': instance.sharesRejected,
      'isOnline': instance.isOnline,
      'lastShareAt': instance.lastShareAt,
    };

_MinerBlock _$MinerBlockFromJson(Map<String, dynamic> json) => _MinerBlock(
  hash: json['hash'] as String,
  daaScore: json['daaScore'] as String,
  reward: json['reward'] as String,
  status: json['status'] as String,
  foundAt: json['foundAt'] as String,
);

Map<String, dynamic> _$MinerBlockToJson(_MinerBlock instance) =>
    <String, dynamic>{
      'hash': instance.hash,
      'daaScore': instance.daaScore,
      'reward': instance.reward,
      'status': instance.status,
      'foundAt': instance.foundAt,
    };

_MinerPayout _$MinerPayoutFromJson(Map<String, dynamic> json) => _MinerPayout(
  txId: json['transactionId'] as String?,
  amount: json['amount'] as String,
  status: json['status'] as String,
  createdAt: json['createdAt'] as String,
);

Map<String, dynamic> _$MinerPayoutToJson(_MinerPayout instance) =>
    <String, dynamic>{
      'transactionId': instance.txId,
      'amount': instance.amount,
      'status': instance.status,
      'createdAt': instance.createdAt,
    };
