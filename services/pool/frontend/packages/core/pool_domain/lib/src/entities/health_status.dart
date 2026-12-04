import 'package:freezed_annotation/freezed_annotation.dart';

part 'health_status.freezed.dart';
part 'health_status.g.dart';

enum HealthState {
  healthy,
  degraded,
  unhealthy,
}

enum CheckStatus {
  ok,
  warning,
  error,
}

@freezed
sealed class HealthCheck with _$HealthCheck {
  const HealthCheck._();

  const factory HealthCheck({
    required CheckStatus status,
    String? message,
    int? latencyMs,
  }) = _HealthCheck;

  factory HealthCheck.fromJson(Map<String, dynamic> json) =>
      _$HealthCheckFromJson(json);

  bool get isOk => status == CheckStatus.ok;

  bool get hasWarning => status == CheckStatus.warning;

  bool get hasError => status == CheckStatus.error;
}

@freezed
sealed class HealthChecks with _$HealthChecks {
  const HealthChecks._();

  const factory HealthChecks({
    required HealthCheck node,
    required HealthCheck database,
    required HealthCheck redis,
    required HealthCheck templates,
  }) = _HealthChecks;

  factory HealthChecks.fromJson(Map<String, dynamic> json) =>
      _$HealthChecksFromJson(json);
}

@freezed
sealed class HealthStatus with _$HealthStatus {
  const HealthStatus._();

  const factory HealthStatus({
    required HealthState status,
    required HealthChecks checks,
    required int uptime,
    required String version,
  }) = _HealthStatus;

  factory HealthStatus.fromJson(Map<String, dynamic> json) =>
      _$HealthStatusFromJson(json);

  bool get isHealthy => status == HealthState.healthy;

  bool get isDegraded => status == HealthState.degraded;

  bool get isUnhealthy => status == HealthState.unhealthy;

  Duration get uptimeDuration => Duration(milliseconds: uptime);
}
