// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'hashrate_history.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_HashrateHistory _$HashrateHistoryFromJson(Map<String, dynamic> json) =>
    _HashrateHistory(
      address: json['address'] as String,
      period: json['period'] as String,
      resolution: json['resolution'] as String,
      dataPoints: (json['dataPoints'] as List<dynamic>)
          .map((e) => HashrateDataPoint.fromJson(e as Map<String, dynamic>))
          .toList(),
    );

Map<String, dynamic> _$HashrateHistoryToJson(_HashrateHistory instance) =>
    <String, dynamic>{
      'address': instance.address,
      'period': instance.period,
      'resolution': instance.resolution,
      'dataPoints': instance.dataPoints,
    };

_HashrateDataPoint _$HashrateDataPointFromJson(Map<String, dynamic> json) =>
    _HashrateDataPoint(
      timestamp: json['timestamp'] as String,
      hashrate: (json['hashrate'] as num).toDouble(),
      sharesCount: (json['sharesCount'] as num).toInt(),
    );

Map<String, dynamic> _$HashrateDataPointToJson(_HashrateDataPoint instance) =>
    <String, dynamic>{
      'timestamp': instance.timestamp,
      'hashrate': instance.hashrate,
      'sharesCount': instance.sharesCount,
    };
