import 'package:freezed_annotation/freezed_annotation.dart';

part 'pool_stats.freezed.dart';
part 'pool_stats.g.dart';

@freezed
sealed class PoolStats with _$PoolStats {
  const PoolStats._();

  const factory PoolStats({
    required double hashrate,
    required int connectedMiners,
    required int activeWorkers,
    required int blocksFound,
    required int blocksConfirmed,
    required String totalPaid,
    required int sharesAccepted,
    required int sharesRejected,
    String? currentDaaScore,
    required bool nodeConnected,
    required bool nodeSynced,
    required int uptime,
  }) = _PoolStats;

  factory PoolStats.fromJson(Map<String, dynamic> json) =>
      _$PoolStatsFromJson(json);

  int get totalShares => sharesAccepted + sharesRejected;

  double get acceptanceRate {
    if (totalShares == 0) return 100.0;
    return (sharesAccepted / totalShares) * 100;
  }

  Duration get uptimeDuration => Duration(milliseconds: uptime);

  String get formattedUptime {
    final duration = uptimeDuration;
    final days = duration.inDays;
    final hours = duration.inHours % 24;
    final minutes = duration.inMinutes % 60;

    if (days > 0) {
      return '${days}d ${hours}h ${minutes}m';
    } else if (hours > 0) {
      return '${hours}h ${minutes}m';
    } else {
      return '${minutes}m';
    }
  }
}
