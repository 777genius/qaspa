import 'package:equatable/equatable.dart';
import 'package:faucet_domain/src/value_objects/network_id.dart';

/// Wallet address value object with format validation.
///
/// Valid formats:
/// - kaspa:qz...      (mainnet)
/// - kaspatest:qz...  (testnet)
/// - kaspadev:qz...   (devnet)
/// - kaspasim:qz...   (simnet)
class WalletAddress extends Equatable {
  static const int minLength = 60;
  static const int maxLength = 80;

  static const Map<String, NetworkId> _prefixToNetwork = {
    'kaspa': NetworkId.mainnet,
    'kaspatest': NetworkId.testnet,
    'kaspadev': NetworkId.devnet,
    'kaspasim': NetworkId.simnet,
  };

  final String _value;
  final NetworkId _network;

  const WalletAddress._(this._value, this._network);

  /// Creates WalletAddress from string with validation.
  factory WalletAddress.fromString(String address) {
    final trimmed = address.trim().toLowerCase();

    if (trimmed.isEmpty) {
      throw const FormatException('Address cannot be empty');
    }

    if (trimmed.length < minLength || trimmed.length > maxLength) {
      throw FormatException(
        'Address length must be between $minLength and $maxLength characters',
      );
    }

    final colonIndex = trimmed.indexOf(':');
    if (colonIndex == -1) {
      throw const FormatException('Address must contain prefix (e.g., kaspa:)');
    }

    final prefix = trimmed.substring(0, colonIndex);
    final network = _prefixToNetwork[prefix];

    if (network == null) {
      throw FormatException(
        'Invalid address prefix: $prefix. '
        'Expected one of: ${_prefixToNetwork.keys.join(", ")}',
      );
    }

    final payload = trimmed.substring(colonIndex + 1);
    if (!_isValidPayload(payload)) {
      throw const FormatException('Invalid address payload');
    }

    return WalletAddress._(trimmed, network);
  }

  /// Validates address without throwing.
  static bool isValid(String address) {
    try {
      WalletAddress.fromString(address);
      return true;
    } catch (_) {
      return false;
    }
  }

  static bool _isValidPayload(String payload) {
    // Kaspa addresses use bech32 encoding
    final validChars = RegExp(r'^[a-z0-9]+$');
    return validChars.hasMatch(payload);
  }

  /// Raw address string.
  String get value => _value;

  /// Network this address belongs to.
  NetworkId get network => _network;

  /// Address prefix (e.g., "kaspa").
  String get prefix => _value.substring(0, _value.indexOf(':'));

  /// Truncated address for display (e.g., "kaspa:qz...abc").
  String get truncated {
    if (_value.length <= 20) return _value;
    final prefix = _value.substring(0, 12);
    final suffix = _value.substring(_value.length - 6);
    return '$prefix...$suffix';
  }

  /// Checks if this address is compatible with given network.
  bool isCompatibleWith(NetworkId network) => _network == network;

  @override
  List<Object?> get props => [_value];

  @override
  String toString() => _value;
}
