// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'health_status.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_HealthCheck _$HealthCheckFromJson(Map<String, dynamic> json) => _HealthCheck(
  status: $enumDecode(_$CheckStatusEnumMap, json['status']),
  message: json['message'] as String?,
  latencyMs: (json['latencyMs'] as num?)?.toInt(),
);

Map<String, dynamic> _$HealthCheckToJson(_HealthCheck instance) =>
    <String, dynamic>{
      'status': _$CheckStatusEnumMap[instance.status]!,
      'message': instance.message,
      'latencyMs': instance.latencyMs,
    };

const _$CheckStatusEnumMap = {
  CheckStatus.ok: 'ok',
  CheckStatus.warning: 'warning',
  CheckStatus.error: 'error',
};

_HealthChecks _$HealthChecksFromJson(Map<String, dynamic> json) =>
    _HealthChecks(
      node: HealthCheck.fromJson(json['node'] as Map<String, dynamic>),
      database: HealthCheck.fromJson(json['database'] as Map<String, dynamic>),
      redis: HealthCheck.fromJson(json['redis'] as Map<String, dynamic>),
      templates: HealthCheck.fromJson(
        json['templates'] as Map<String, dynamic>,
      ),
    );

Map<String, dynamic> _$HealthChecksToJson(_HealthChecks instance) =>
    <String, dynamic>{
      'node': instance.node,
      'database': instance.database,
      'redis': instance.redis,
      'templates': instance.templates,
    };

_HealthStatus _$HealthStatusFromJson(Map<String, dynamic> json) =>
    _HealthStatus(
      status: $enumDecode(_$HealthStateEnumMap, json['status']),
      checks: HealthChecks.fromJson(json['checks'] as Map<String, dynamic>),
      uptime: (json['uptime'] as num).toInt(),
      version: json['version'] as String,
    );

Map<String, dynamic> _$HealthStatusToJson(_HealthStatus instance) =>
    <String, dynamic>{
      'status': _$HealthStateEnumMap[instance.status]!,
      'checks': instance.checks,
      'uptime': instance.uptime,
      'version': instance.version,
    };

const _$HealthStateEnumMap = {
  HealthState.healthy: 'healthy',
  HealthState.degraded: 'degraded',
  HealthState.unhealthy: 'unhealthy',
};
