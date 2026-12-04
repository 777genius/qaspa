import 'package:freezed_annotation/freezed_annotation.dart';

part 'miner.freezed.dart';
part 'miner.g.dart';

@freezed
sealed class Miner with _$Miner {
  const Miner._();

  const factory Miner({
    required String id,
    required String workerName,
    required String balance,
    required String totalPaid,
    required String totalEarned,
    required bool isStealth,
    String? payoutAddress,
    required String firstSeenAt,
    String? lastShareAt,
    required bool isOnline,
    @Default(0) int shares24h,
    @Default(0) int blocksFound,
  }) = _Miner;

  factory Miner.fromJson(Map<String, dynamic> json) => _$MinerFromJson(json);

  bool get hasBalance => BigInt.parse(balance) > BigInt.zero;

  bool get hasPendingPayout => BigInt.parse(balance) > BigInt.zero;

  DateTime? get lastSeenDateTime =>
      lastShareAt != null ? DateTime.parse(lastShareAt!) : null;

  DateTime get firstSeenDateTime => DateTime.parse(firstSeenAt);
}
