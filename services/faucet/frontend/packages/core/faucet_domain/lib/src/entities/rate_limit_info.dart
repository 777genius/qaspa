import 'package:freezed_annotation/freezed_annotation.dart';

part 'rate_limit_info.freezed.dart';
part 'rate_limit_info.g.dart';

/// Rate limit information for a key.
@freezed
sealed class RateLimitInfo with _$RateLimitInfo {
  const RateLimitInfo._();

  const factory RateLimitInfo({
    required String key,
    required int currentCount,
    required int limit,
    required int ttlSeconds,
    required int remaining,
    required bool isWhitelisted,
  }) = _RateLimitInfo;

  /// Whether rate limit is exceeded.
  bool get isExceeded => remaining <= 0;

  /// Percentage of limit used (0.0 - 1.0).
  double get usagePercentage => limit > 0 ? currentCount / limit : 0.0;

  factory RateLimitInfo.fromJson(Map<String, dynamic> json) =>
      _$RateLimitInfoFromJson(json);
}
