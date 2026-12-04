import 'package:equatable/equatable.dart';
import 'package:faucet_domain/src/value_objects/network_id.dart';

/// Transaction ID value object (hex string).
class TransactionId extends Equatable {
  static const int expectedLength = 64;

  final String _value;

  const TransactionId._(this._value);

  /// Creates TransactionId from hex string.
  factory TransactionId.fromString(String txId) {
    final trimmed = txId.trim().toLowerCase();

    if (trimmed.isEmpty) {
      throw const FormatException('Transaction ID cannot be empty');
    }

    // Remove 0x prefix if present
    final normalized = trimmed.startsWith('0x') ? trimmed.substring(2) : trimmed;

    if (!_isValidHex(normalized)) {
      throw const FormatException('Transaction ID must be a valid hex string');
    }

    return TransactionId._(normalized);
  }

  static bool _isValidHex(String value) {
    final hexRegex = RegExp(r'^[a-f0-9]+$');
    return hexRegex.hasMatch(value);
  }

  /// Validates transaction ID without throwing.
  static bool isValid(String txId) {
    try {
      TransactionId.fromString(txId);
      return true;
    } catch (_) {
      return false;
    }
  }

  /// Raw hex string.
  String get value => _value;

  /// Truncated for display (e.g., "abc123...def456").
  String get truncated {
    if (_value.length <= 16) return _value;
    return '${_value.substring(0, 8)}...${_value.substring(_value.length - 8)}';
  }

  /// URL to block explorer.
  String explorerUrl(NetworkId network) {
    switch (network) {
      case NetworkId.mainnet:
        return 'https://explorer.kaspa.org/txs/$_value';
      case NetworkId.testnet:
        return 'https://explorer-tn.kaspa.org/txs/$_value';
      case NetworkId.devnet:
      case NetworkId.simnet:
        return 'https://explorer.qaspa.org/txs/$_value';
    }
  }

  @override
  List<Object?> get props => [_value];

  @override
  String toString() => _value;
}
