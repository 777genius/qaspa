import 'package:freezed_annotation/freezed_annotation.dart';

part 'hashrate_history.freezed.dart';
part 'hashrate_history.g.dart';

@freezed
sealed class HashrateHistory with _$HashrateHistory {
  const HashrateHistory._();

  const factory HashrateHistory({
    required String address,
    required String period,
    required String resolution,
    required List<HashrateDataPoint> dataPoints,
  }) = _HashrateHistory;

  factory HashrateHistory.fromJson(Map<String, dynamic> json) =>
      _$HashrateHistoryFromJson(json);
}

@freezed
sealed class HashrateDataPoint with _$HashrateDataPoint {
  const factory HashrateDataPoint({
    required String timestamp,
    required double hashrate,
    required int sharesCount,
  }) = _HashrateDataPoint;

  factory HashrateDataPoint.fromJson(Map<String, dynamic> json) =>
      _$HashrateDataPointFromJson(json);
}
