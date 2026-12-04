import 'package:equatable/equatable.dart';

/// Unique identifier for a claim (UUID).
class ClaimId extends Equatable {
  final String _value;

  const ClaimId._(this._value);

  factory ClaimId.fromString(String id) {
    final trimmed = id.trim();
    if (trimmed.isEmpty) {
      throw ArgumentError('Claim ID cannot be empty');
    }
    return ClaimId._(trimmed);
  }

  String get value => _value;

  @override
  List<Object?> get props => [_value];

  @override
  String toString() => _value;
}
