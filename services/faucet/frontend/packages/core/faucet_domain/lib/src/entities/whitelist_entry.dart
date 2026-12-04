import 'package:freezed_annotation/freezed_annotation.dart';

part 'whitelist_entry.freezed.dart';
part 'whitelist_entry.g.dart';

enum WhitelistEntryType {
  ip('ip'),
  address('address');

  const WhitelistEntryType(this.apiValue);
  final String apiValue;

  static WhitelistEntryType fromApiString(String value) {
    return WhitelistEntryType.values.firstWhere(
      (type) => type.apiValue == value.toLowerCase(),
      orElse: () => throw ArgumentError('Unknown whitelist type: $value'),
    );
  }
}

/// Whitelist entry entity.
@freezed
sealed class WhitelistEntry with _$WhitelistEntry {
  const WhitelistEntry._();

  const factory WhitelistEntry({
    required String value,
    required WhitelistEntryType type,
    required DateTime createdAt,
    String? reason,
    DateTime? expiresAt,
  }) = _WhitelistEntry;

  /// Whether entry is expired.
  bool get isExpired => expiresAt != null && DateTime.now().isAfter(expiresAt!);

  /// Whether entry is still active.
  bool get isActive => !isExpired;

  factory WhitelistEntry.fromJson(Map<String, dynamic> json) =>
      _$WhitelistEntryFromJson(json);
}
