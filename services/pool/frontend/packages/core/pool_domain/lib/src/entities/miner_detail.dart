import 'package:freezed_annotation/freezed_annotation.dart';

part 'miner_detail.freezed.dart';
part 'miner_detail.g.dart';

@freezed
sealed class MinerDetail with _$MinerDetail {
  const MinerDetail._();

  const factory MinerDetail({
    required String address,
    required bool isStealth,
    required String balance,
    required String totalEarned,
    required String totalPaid,
    required double currentHashrate,
    required double averageHashrate24h,
    required int activeWorkers,
    required List<MinerWorker> workers,
    required int shares24h,
    required int blocksFound,
    required List<MinerBlock> recentBlocks,
    required List<MinerPayout> recentPayouts,
    required String firstSeenAt,
    String? lastShareAt,
    required bool isOnline,
  }) = _MinerDetail;

  factory MinerDetail.fromJson(Map<String, dynamic> json) =>
      _$MinerDetailFromJson(json);
}

@freezed
sealed class MinerWorker with _$MinerWorker {
  const factory MinerWorker({
    required String name,
    required double hashrate,
    required int sharesAccepted,
    required int sharesRejected,
    required bool isOnline,
    String? lastShareAt,
  }) = _MinerWorker;

  factory MinerWorker.fromJson(Map<String, dynamic> json) =>
      _$MinerWorkerFromJson(json);
}

@freezed
sealed class MinerBlock with _$MinerBlock {
  const factory MinerBlock({
    required String hash,
    required String daaScore,
    required String reward,
    required String status,
    required String foundAt,
  }) = _MinerBlock;

  factory MinerBlock.fromJson(Map<String, dynamic> json) =>
      _$MinerBlockFromJson(json);
}

@freezed
sealed class MinerPayout with _$MinerPayout {
  const factory MinerPayout({
    @JsonKey(name: 'transactionId') String? txId,
    required String amount,
    required String status,
    required String createdAt,
  }) = _MinerPayout;

  factory MinerPayout.fromJson(Map<String, dynamic> json) =>
      _$MinerPayoutFromJson(json);
}
