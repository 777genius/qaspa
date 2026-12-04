// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'rate_limit_info.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_RateLimitInfo _$RateLimitInfoFromJson(Map<String, dynamic> json) =>
    _RateLimitInfo(
      key: json['key'] as String,
      currentCount: (json['currentCount'] as num).toInt(),
      limit: (json['limit'] as num).toInt(),
      ttlSeconds: (json['ttlSeconds'] as num).toInt(),
      remaining: (json['remaining'] as num).toInt(),
      isWhitelisted: json['isWhitelisted'] as bool,
    );

Map<String, dynamic> _$RateLimitInfoToJson(_RateLimitInfo instance) =>
    <String, dynamic>{
      'key': instance.key,
      'currentCount': instance.currentCount,
      'limit': instance.limit,
      'ttlSeconds': instance.ttlSeconds,
      'remaining': instance.remaining,
      'isWhitelisted': instance.isWhitelisted,
    };
