// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'whitelist_entry.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

_WhitelistEntry _$WhitelistEntryFromJson(Map<String, dynamic> json) =>
    _WhitelistEntry(
      value: json['value'] as String,
      type: $enumDecode(_$WhitelistEntryTypeEnumMap, json['type']),
      createdAt: DateTime.parse(json['createdAt'] as String),
      reason: json['reason'] as String?,
      expiresAt: json['expiresAt'] == null
          ? null
          : DateTime.parse(json['expiresAt'] as String),
    );

Map<String, dynamic> _$WhitelistEntryToJson(_WhitelistEntry instance) =>
    <String, dynamic>{
      'value': instance.value,
      'type': _$WhitelistEntryTypeEnumMap[instance.type]!,
      'createdAt': instance.createdAt.toIso8601String(),
      'reason': instance.reason,
      'expiresAt': instance.expiresAt?.toIso8601String(),
    };

const _$WhitelistEntryTypeEnumMap = {
  WhitelistEntryType.ip: 'ip',
  WhitelistEntryType.address: 'address',
};
