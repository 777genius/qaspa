# Iteration 1: Core Domain Layer

## Goal

Создать полный domain layer с entities, value objects, repository interfaces и errors.
Domain layer не зависит от Flutter и внешних библиотек (кроме Freezed для иммутабельности).

## Deliverables

1. Value Objects (Amount, WalletAddress, NetworkId, TransactionId)
2. Entities (Claim, ClaimStatus, NetworkStatus, WhitelistEntry)
3. Repository Interfaces (ports)
4. Domain Errors
5. Unit tests для value objects

---

## Task 1.1: Amount Value Object

Представляет количество монет в SOMPI (наименьшая единица).

### File: `packages/core/faucet_domain/lib/src/value_objects/amount.dart`

```dart
import 'package:decimal/decimal.dart';
import 'package:equatable/equatable.dart';

/// Amount value object representing cryptocurrency amount in SOMPI.
///
/// 1 KAS = 100,000,000 SOMPI
/// Uses BigInt for exact precision (no floating point errors).
class Amount extends Equatable implements Comparable<Amount> {
  static final BigInt sompiPerKas = BigInt.from(100000000);
  static const int maxDecimals = 8;

  final BigInt _sompiValue;

  const Amount._(this._sompiValue);

  /// Creates Amount from SOMPI value (smallest unit).
  factory Amount.fromSompi(BigInt sompi) {
    if (sompi < BigInt.zero) {
      throw ArgumentError('Amount cannot be negative');
    }
    return Amount._(sompi);
  }

  /// Creates Amount from SOMPI as int.
  factory Amount.fromSompiInt(int sompi) {
    return Amount.fromSompi(BigInt.from(sompi));
  }

  /// Creates Amount from KAS value string (uses Decimal for precision).
  factory Amount.fromKas(String kas) {
    try {
      final decimal = Decimal.parse(kas);
      if (decimal < Decimal.zero) {
        throw ArgumentError('Amount cannot be negative');
      }
      final sompiDecimal = decimal * Decimal.fromBigInt(sompiPerKas);
      return Amount._(sompiDecimal.toBigInt());
    } on FormatException {
      throw ArgumentError('Invalid KAS amount format: $kas');
    }
  }

  /// Parses amount with support for KAS and SOMPI suffixes.
  factory Amount.parse(String value) {
    final trimmed = value.trim().toLowerCase();

    if (trimmed.endsWith('sompi')) {
      final numStr = trimmed.replaceAll('sompi', '').trim();
      return Amount.fromSompi(BigInt.parse(numStr));
    }

    if (trimmed.endsWith('kas')) {
      final numStr = trimmed.replaceAll('kas', '').trim();
      return Amount.fromKas(numStr);
    }

    // Default: if contains decimal point, treat as KAS
    if (trimmed.contains('.')) {
      return Amount.fromKas(trimmed);
    }
    return Amount.fromSompi(BigInt.parse(trimmed));
  }

  /// Creates zero amount.
  factory Amount.zero() => Amount._(BigInt.zero);

  /// Raw SOMPI value.
  BigInt get sompi => _sompiValue;

  /// Value in KAS as Decimal (for precise calculations).
  Decimal get kasDecimal {
    final ratio = Decimal.fromBigInt(_sompiValue) / Decimal.fromBigInt(sompiPerKas);
    return ratio.toDecimal(scaleOnInfinitePrecision: maxDecimals);
  }

  /// Value in KAS as double (for display only, may lose precision).
  double get kas => _sompiValue.toDouble() / sompiPerKas.toDouble();

  bool get isZero => _sompiValue == BigInt.zero;
  bool get isPositive => _sompiValue > BigInt.zero;

  // ==================== Operators ====================

  Amount operator +(Amount other) => Amount._(_sompiValue + other._sompiValue);

  Amount operator -(Amount other) {
    if (other._sompiValue > _sompiValue) {
      throw ArgumentError('Insufficient funds: cannot subtract larger amount');
    }
    return Amount._(_sompiValue - other._sompiValue);
  }

  /// Safe subtraction that returns zero instead of throwing.
  Amount subtractSafe(Amount other) {
    if (other._sompiValue > _sompiValue) return Amount.zero();
    return Amount._(_sompiValue - other._sompiValue);
  }

  Amount operator *(int factor) {
    if (factor < 0) throw ArgumentError('Factor cannot be negative: $factor');
    return Amount._(_sompiValue * BigInt.from(factor));
  }

  bool operator <(Amount other) => _sompiValue < other._sompiValue;
  bool operator >(Amount other) => _sompiValue > other._sompiValue;
  bool operator <=(Amount other) => _sompiValue <= other._sompiValue;
  bool operator >=(Amount other) => _sompiValue >= other._sompiValue;

  @override
  int compareTo(Amount other) => _sompiValue.compareTo(other._sompiValue);

  // ==================== Formatting ====================

  /// Formatted string with symbol (e.g., "1.00000000 KAS").
  String formatKas({int decimals = 8, bool showSymbol = true}) {
    final kasWhole = _sompiValue ~/ sompiPerKas;
    final kasFraction = _sompiValue.remainder(sompiPerKas);

    String result;
    if (kasFraction == BigInt.zero) {
      result = '$kasWhole.0';
    } else {
      final fractionStr = kasFraction.toString().padLeft(8, '0');
      final trimmed = fractionStr
          .substring(0, decimals.clamp(0, 8))
          .replaceAll(RegExp(r'0+$'), '');
      result = trimmed.isEmpty ? '$kasWhole.0' : '$kasWhole.$trimmed';
    }

    return showSymbol ? '$result KAS' : result;
  }

  /// Compact formatted (e.g., "1.5K KAS" instead of "1500.00 KAS").
  String get compactFormatted {
    if (_sompiValue == BigInt.zero) return '0 KAS';

    final kasValue = kas;
    if (kasValue >= 1000000) {
      return '${(kasValue / 1000000).toStringAsFixed(2)}M KAS';
    } else if (kasValue >= 1000) {
      return '${(kasValue / 1000).toStringAsFixed(2)}K KAS';
    } else if (kasValue >= 1) {
      return '${kasValue.toStringAsFixed(2)} KAS';
    } else {
      return formatKas(decimals: 8);
    }
  }

  @override
  List<Object?> get props => [_sompiValue];

  @override
  String toString() => formatKas();
}
```

---

## Task 1.2: WalletAddress Value Object

Представляет Kaspa wallet address с валидацией.

### File: `packages/core/faucet_domain/lib/src/value_objects/wallet_address.dart`

```dart
import 'package:equatable/equatable.dart';

import 'network_id.dart';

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
      throw FormatException('Address cannot be empty');
    }

    if (trimmed.length < minLength || trimmed.length > maxLength) {
      throw FormatException(
        'Address length must be between $minLength and $maxLength characters',
      );
    }

    final colonIndex = trimmed.indexOf(':');
    if (colonIndex == -1) {
      throw FormatException('Address must contain prefix (e.g., kaspa:)');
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
      throw FormatException('Invalid address payload');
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
```

---

## Task 1.3: NetworkId Value Object

### File: `packages/core/faucet_domain/lib/src/value_objects/network_id.dart`

```dart
/// Supported network identifiers.
enum NetworkId {
  mainnet('kaspa', 'Mainnet'),
  testnet('kaspatest', 'Testnet'),
  devnet('kaspadev', 'Devnet'),
  simnet('kaspasim', 'Simnet');

  const NetworkId(this.prefix, this.displayName);

  final String prefix;
  final String displayName;

  /// Creates NetworkId from API string (e.g., "testnet-10").
  static NetworkId fromApiString(String value) {
    final normalized = value.toLowerCase().replaceAll('-', '').replaceAll('_', '');

    if (normalized.contains('mainnet') || normalized == 'kaspa') {
      return NetworkId.mainnet;
    }
    if (normalized.contains('testnet')) {
      return NetworkId.testnet;
    }
    if (normalized.contains('devnet')) {
      return NetworkId.devnet;
    }
    if (normalized.contains('simnet')) {
      return NetworkId.simnet;
    }

    throw ArgumentError('Unknown network: $value');
  }

  /// Converts to API-compatible string.
  String toApiString() {
    switch (this) {
      case NetworkId.mainnet:
        return 'mainnet';
      case NetworkId.testnet:
        return 'testnet';
      case NetworkId.devnet:
        return 'devnet';
      case NetworkId.simnet:
        return 'simnet';
    }
  }

  bool get isTestNetwork => this != NetworkId.mainnet;
}
```

---

## Task 1.4: TransactionId Value Object

### File: `packages/core/faucet_domain/lib/src/value_objects/transaction_id.dart`

```dart
import 'package:equatable/equatable.dart';

/// Transaction ID value object (hex string).
class TransactionId extends Equatable {
  static const int expectedLength = 64;

  final String _value;

  const TransactionId._(this._value);

  /// Creates TransactionId from hex string.
  factory TransactionId.fromString(String txId) {
    final trimmed = txId.trim().toLowerCase();

    if (trimmed.isEmpty) {
      throw FormatException('Transaction ID cannot be empty');
    }

    // Remove 0x prefix if present
    final normalized = trimmed.startsWith('0x') ? trimmed.substring(2) : trimmed;

    if (!_isValidHex(normalized)) {
      throw FormatException('Transaction ID must be a valid hex string');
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

// Import needed in transaction_id.dart
import 'network_id.dart';
```

---

## Task 1.5: ClaimStatus Enum & ClaimId

### File: `packages/core/faucet_domain/lib/src/entities/claim_status.dart`

```dart
/// Status of a faucet claim.
enum ClaimStatus {
  pending('pending', 'Pending'),
  processing('processing', 'Processing'),
  submitted('submitted', 'Submitted'),
  completed('completed', 'Completed'),
  failed('failed', 'Failed'),
  rejected('rejected', 'Rejected');

  const ClaimStatus(this.apiValue, this.displayName);

  final String apiValue;
  final String displayName;

  static ClaimStatus fromApiString(String value) {
    return ClaimStatus.values.firstWhere(
      (status) => status.apiValue == value.toLowerCase(),
      orElse: () => throw ArgumentError('Unknown claim status: $value'),
    );
  }

  /// Whether the claim is in a terminal state.
  bool get isTerminal => this == completed || this == failed || this == rejected;

  /// Whether the claim is still in progress.
  bool get isInProgress => this == pending || this == processing || this == submitted;

  /// Whether the claim was successful.
  bool get isSuccess => this == completed;

  /// Whether the claim failed or was rejected.
  bool get isError => this == failed || this == rejected;
}
```

### File: `packages/core/faucet_domain/lib/src/entities/claim_id.dart`

```dart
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
```

---

## Task 1.6: Claim Entity

### File: `packages/core/faucet_domain/lib/src/entities/claim.dart`

```dart
import 'package:freezed_annotation/freezed_annotation.dart';

import '../value_objects/amount.dart';
import '../value_objects/network_id.dart';
import '../value_objects/transaction_id.dart';
import '../value_objects/wallet_address.dart';
import 'claim_id.dart';
import 'claim_status.dart';

part 'claim.freezed.dart';
part 'claim.g.dart';

/// Claim entity representing a faucet claim request.
@freezed
sealed class Claim with _$Claim {
  const Claim._();

  const factory Claim({
    required ClaimId id,
    required WalletAddress walletAddress,
    required Amount amount,
    required NetworkId network,
    required ClaimStatus status,
    TransactionId? transactionId,
    String? failureReason,
    required DateTime createdAt,
    DateTime? completedAt,
  }) = _Claim;

  /// Duration since claim was created.
  Duration get age => DateTime.now().difference(createdAt);

  /// Whether claim has a transaction.
  bool get hasTransaction => transactionId != null;

  /// Whether claim is still pending confirmation.
  bool get isPendingConfirmation => status == ClaimStatus.submitted && hasTransaction;

  factory Claim.fromJson(Map<String, dynamic> json) => _$ClaimFromJson(json);
}

// Custom JSON converters needed for value objects
class ClaimIdConverter implements JsonConverter<ClaimId, String> {
  const ClaimIdConverter();

  @override
  ClaimId fromJson(String json) => ClaimId.fromString(json);

  @override
  String toJson(ClaimId object) => object.value;
}

class WalletAddressConverter implements JsonConverter<WalletAddress, String> {
  const WalletAddressConverter();

  @override
  WalletAddress fromJson(String json) => WalletAddress.fromString(json);

  @override
  String toJson(WalletAddress object) => object.value;
}

/// Converts Amount to/from JSON as String (for BigInt precision).
class AmountConverter implements JsonConverter<Amount, String> {
  const AmountConverter();

  @override
  Amount fromJson(String json) => Amount.fromSompi(BigInt.parse(json));

  @override
  String toJson(Amount object) => object.sompi.toString();
}

/// Converts nullable Amount.
class NullableAmountConverter implements JsonConverter<Amount?, String?> {
  const NullableAmountConverter();

  @override
  Amount? fromJson(String? json) {
    if (json == null) return null;
    return Amount.fromSompi(BigInt.parse(json));
  }

  @override
  String? toJson(Amount? object) => object?.sompi.toString();
}

class NetworkIdConverter implements JsonConverter<NetworkId, String> {
  const NetworkIdConverter();

  @override
  NetworkId fromJson(String json) => NetworkId.fromApiString(json);

  @override
  String toJson(NetworkId object) => object.toApiString();
}

class ClaimStatusConverter implements JsonConverter<ClaimStatus, String> {
  const ClaimStatusConverter();

  @override
  ClaimStatus fromJson(String json) => ClaimStatus.fromApiString(json);

  @override
  String toJson(ClaimStatus object) => object.apiValue;
}

class TransactionIdConverter implements JsonConverter<TransactionId, String> {
  const TransactionIdConverter();

  @override
  TransactionId fromJson(String json) => TransactionId.fromString(json);

  @override
  String toJson(TransactionId object) => object.value;
}
```

---

## Task 1.7: NetworkStatus Entity

### File: `packages/core/faucet_domain/lib/src/entities/network_status.dart`

```dart
import 'package:freezed_annotation/freezed_annotation.dart';

import '../value_objects/amount.dart';
import '../value_objects/network_id.dart';

part 'network_status.freezed.dart';
part 'network_status.g.dart';

/// Network status entity from /status endpoint.
@freezed
sealed class NetworkStatus with _$NetworkStatus {
  const NetworkStatus._();

  const factory NetworkStatus({
    required NetworkId network,
    required bool enabled,
    required Amount balance,
    required Amount payoutAmount,
    required bool isSynced,
    required bool isOperational,
  }) = _NetworkStatus;

  /// Whether the faucet can process claims.
  bool get canClaim => enabled && isSynced && isOperational && balance >= payoutAmount;

  /// Reason why claims cannot be processed.
  String? get unavailableReason {
    if (!enabled) return 'Faucet is disabled';
    if (!isSynced) return 'Node is syncing';
    if (!isOperational) return 'Service is not operational';
    if (balance < payoutAmount) return 'Insufficient funds';
    return null;
  }

  factory NetworkStatus.fromJson(Map<String, dynamic> json) =>
      _$NetworkStatusFromJson(json);
}
```

---

## Task 1.8: RateLimit & WhitelistEntry Entities (Admin)

### File: `packages/core/faucet_domain/lib/src/entities/rate_limit_info.dart`

```dart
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
```

### File: `packages/core/faucet_domain/lib/src/entities/whitelist_entry.dart`

```dart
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
```

---

## Task 1.9: FaucetStats Entity (Admin)

### File: `packages/core/faucet_domain/lib/src/entities/faucet_stats.dart`

```dart
import 'package:freezed_annotation/freezed_annotation.dart';

import '../value_objects/amount.dart';

part 'faucet_stats.freezed.dart';
part 'faucet_stats.g.dart';

/// Overall faucet statistics.
@freezed
sealed class FaucetStats with _$FaucetStats {
  const FaucetStats._();

  const factory FaucetStats({
    required int totalClaims,
    required Amount totalAmount,
    required int uniqueAddresses,
    required int claimsLast24h,
    required Amount amountLast24h,
    required int pendingClaims,
    required int failedClaims,
  }) = _FaucetStats;

  /// Success rate percentage.
  double get successRate {
    final total = totalClaims - pendingClaims;
    if (total <= 0) return 100.0;
    return ((total - failedClaims) / total) * 100;
  }

  factory FaucetStats.fromJson(Map<String, dynamic> json) =>
      _$FaucetStatsFromJson(json);
}
```

---

## Task 1.10: Domain Errors

### File: `packages/core/faucet_domain/lib/src/errors/faucet_exception.dart`

```dart
/// Base exception for faucet domain.
sealed class FaucetException implements Exception {
  final String message;
  final String code;
  final Object? originalError;
  final StackTrace? stackTrace;

  const FaucetException(
    this.message, {
    required this.code,
    this.originalError,
    this.stackTrace,
  });

  @override
  String toString() => 'FaucetException[$code]: $message';
}

/// Validation errors.
final class ValidationException extends FaucetException {
  const ValidationException(
    super.message, {
    required super.code,
    super.originalError,
    super.stackTrace,
  });
}

/// Invalid wallet address.
final class InvalidAddressException extends FaucetException {
  final String address;

  const InvalidAddressException(this.address)
      : super('Invalid wallet address: $address', code: 'INVALID_ADDRESS');

  factory InvalidAddressException.invalidPrefix(String address, String prefix) =>
      InvalidAddressException('Invalid prefix "$prefix" in address: $address');

  factory InvalidAddressException.invalidChecksum(String address) =>
      InvalidAddressException('Invalid checksum in address: $address');
}

/// Network mismatch.
final class NetworkMismatchException extends FaucetException {
  final String expected;
  final String actual;

  const NetworkMismatchException(this.expected, this.actual)
      : super(
          'Network mismatch: expected $expected, got $actual',
          code: 'NETWORK_MISMATCH',
        );
}

/// Rate limit errors.
final class RateLimitException extends FaucetException {
  final Duration? retryAfter;

  const RateLimitException({this.retryAfter})
      : super('Rate limit exceeded', code: 'RATE_LIMIT');

  @override
  String toString() {
    if (retryAfter != null) {
      return 'Rate limit exceeded. Try again in ${retryAfter!.inSeconds} seconds.';
    }
    return super.toString();
  }
}

/// Service unavailable.
final class ServiceUnavailableException extends FaucetException {
  const ServiceUnavailableException([String? reason])
      : super(
          reason ?? 'Service temporarily unavailable',
          code: 'SERVICE_UNAVAILABLE',
        );
}

/// CAPTCHA errors.
final class CaptchaException extends FaucetException {
  const CaptchaException([String? message])
      : super(message ?? 'CAPTCHA verification failed', code: 'CAPTCHA_FAILED');
}

/// Insufficient funds.
final class InsufficientFundsException extends FaucetException {
  final Amount? available;
  final Amount? required;

  const InsufficientFundsException({this.available, this.required})
      : super('Faucet has insufficient funds', code: 'INSUFFICIENT_FUNDS');
}

/// Network error.
final class NetworkException extends FaucetException {
  const NetworkException([
    String? message,
    Object? originalError,
    StackTrace? stackTrace,
  ]) : super(
          message ?? 'Network error occurred',
          code: 'NETWORK_ERROR',
          originalError: originalError,
          stackTrace: stackTrace,
        );
}

/// Authentication error (admin).
final class AuthenticationException extends FaucetException {
  const AuthenticationException([String? message])
      : super(message ?? 'Authentication required', code: 'AUTH_REQUIRED');
}

/// Unknown error.
final class UnknownException extends FaucetException {
  const UnknownException([
    String? message,
    Object? originalError,
    StackTrace? stackTrace,
  ]) : super(
          message ?? 'Unknown error occurred',
          code: 'UNKNOWN',
          originalError: originalError,
          stackTrace: stackTrace,
        );
}
```

---

## Task 1.11: Repository Interfaces (Ports)

### File: `packages/core/faucet_domain/lib/src/repositories/claim_repository.dart`

```dart
import '../entities/claim.dart';
import '../value_objects/network_id.dart';
import '../value_objects/wallet_address.dart';

/// Repository interface for claim operations.
abstract interface class ClaimRepository {
  /// Submit a new claim request.
  Future<Claim> submitClaim({
    required NetworkId network,
    required WalletAddress address,
    required String captchaToken,
    String? idempotencyKey,
  });

  /// Get claim history for an address.
  Future<List<Claim>> getClaimHistory({
    required NetworkId network,
    required WalletAddress address,
    int limit = 20,
  });

  /// Get claim by ID.
  Future<Claim?> getClaimById({
    required NetworkId network,
    required String claimId,
  });
}
```

### File: `packages/core/faucet_domain/lib/src/repositories/status_repository.dart`

```dart
import '../entities/network_status.dart';
import '../value_objects/network_id.dart';

/// Repository interface for network status.
abstract interface class StatusRepository {
  /// Get current network status.
  Future<NetworkStatus> getStatus(NetworkId network);

  /// Stream of status updates.
  Stream<NetworkStatus> watchStatus(NetworkId network);
}
```

### File: `packages/core/faucet_domain/lib/src/repositories/admin_repository.dart`

```dart
import '../entities/faucet_stats.dart';
import '../entities/rate_limit_info.dart';
import '../entities/whitelist_entry.dart';
import '../value_objects/network_id.dart';

/// Repository interface for admin operations.
abstract interface class AdminRepository {
  // Rate Limits
  Future<void> resetIpRateLimit({
    required NetworkId network,
    required String ip,
  });

  Future<void> resetAddressRateLimit({
    required NetworkId network,
    required String address,
  });

  Future<RateLimitInfo> getRateLimitInfo(String key);

  // Whitelist
  Future<List<WhitelistEntry>> getWhitelist();

  Future<void> addToWhitelist({
    required String value,
    required WhitelistEntryType type,
    String? reason,
    int? expiresInHours,
  });

  Future<void> removeFromWhitelist(String key);

  // Statistics
  Future<FaucetStats> getStats();

  Future<FaucetStats> getStatsByPeriod(StatsPeriod period);

  // Cache
  Future<void> clearCache(CacheType type);
}

enum StatsPeriod { hour, day, week, month }
enum CacheType { rateLimits, utxoLocks, all }
```

---

## Task 1.12: Public Exports

### File: `packages/core/faucet_domain/lib/faucet_domain.dart`

```dart
library faucet_domain;

// Value Objects
export 'src/value_objects/amount.dart';
export 'src/value_objects/network_id.dart';
export 'src/value_objects/transaction_id.dart';
export 'src/value_objects/wallet_address.dart';

// Entities
export 'src/entities/claim.dart';
export 'src/entities/claim_id.dart';
export 'src/entities/claim_status.dart';
export 'src/entities/faucet_stats.dart';
export 'src/entities/network_status.dart';
export 'src/entities/rate_limit_info.dart';
export 'src/entities/whitelist_entry.dart';

// Repositories (Ports)
export 'src/repositories/admin_repository.dart';
export 'src/repositories/claim_repository.dart';
export 'src/repositories/status_repository.dart';

// Errors
export 'src/errors/faucet_exception.dart';
```

---

## Task 1.13: Unit Tests for Value Objects

### File: `packages/core/faucet_domain/test/value_objects/amount_test.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:test/test.dart';

void main() {
  group('Amount', () {
    test('creates from sompi', () {
      final amount = Amount.fromSompiInt(100000000);
      expect(amount.kas, equals(1.0));
      expect(amount.formatKas(), equals('1.0 KAS'));
    });

    test('creates from kas string', () {
      final amount = Amount.fromKas('1.5');
      expect(amount.sompi, equals(BigInt.from(150000000)));
    });

    test('parses with different formats', () {
      expect(Amount.parse('100 sompi').sompi, equals(BigInt.from(100)));
      expect(Amount.parse('1.5 kas').sompi, equals(BigInt.from(150000000)));
      expect(Amount.parse('1.5').sompi, equals(BigInt.from(150000000)));
    });

    test('throws on negative value', () {
      expect(() => Amount.fromSompi(BigInt.from(-1)), throwsArgumentError);
      expect(() => Amount.fromKas('-1'), throwsArgumentError);
    });

    test('supports arithmetic', () {
      final a = Amount.fromKas('1');
      final b = Amount.fromKas('0.5');

      expect((a + b).kas, equals(1.5));
      expect((a - b).kas, equals(0.5));
    });

    test('subtractSafe returns zero instead of throwing', () {
      final a = Amount.fromKas('1');
      final b = Amount.fromKas('2');

      expect(a.subtractSafe(b).isZero, isTrue);
    });

    test('implements Comparable', () {
      final amounts = [
        Amount.fromKas('3'),
        Amount.fromKas('1'),
        Amount.fromKas('2'),
      ];
      amounts.sort();
      expect(amounts.map((a) => a.kas), equals([1.0, 2.0, 3.0]));
    });

    test('compactFormatted works correctly', () {
      expect(Amount.fromKas('0.00001').compactFormatted, contains('KAS'));
      expect(Amount.fromKas('1.5').compactFormatted, equals('1.50 KAS'));
      expect(Amount.fromKas('1500').compactFormatted, equals('1.50K KAS'));
      expect(Amount.fromKas('1500000').compactFormatted, equals('1.50M KAS'));
    });
  });
}
```

### File: `packages/core/faucet_domain/test/value_objects/wallet_address_test.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:test/test.dart';

void main() {
  group('WalletAddress', () {
    test('parses valid mainnet address', () {
      final address = WalletAddress.fromString(
        'kaspa:qz0s2m7zcqhsxry9xvddqy7y5k8g3q9q9q9q9q9q9q9q9q9q9q9q9q9q9',
      );
      expect(address.network, equals(NetworkId.mainnet));
      expect(address.prefix, equals('kaspa'));
    });

    test('parses valid testnet address', () {
      final address = WalletAddress.fromString(
        'kaspatest:qz0s2m7zcqhsxry9xvddqy7y5k8g3q9q9q9q9q9q9q9q9q9q9q9q9q9q9',
      );
      expect(address.network, equals(NetworkId.testnet));
    });

    test('throws on invalid prefix', () {
      expect(
        () => WalletAddress.fromString('invalid:qz0s2m7z'),
        throwsFormatException,
      );
    });

    test('throws on too short address', () {
      expect(
        () => WalletAddress.fromString('kaspa:short'),
        throwsFormatException,
      );
    });

    test('truncated works correctly', () {
      final address = WalletAddress.fromString(
        'kaspa:qz0s2m7zcqhsxry9xvddqy7y5k8g3q9q9q9q9q9q9q9q9q9q9q9q9q9q9',
      );
      expect(address.truncated, contains('...'));
      expect(address.truncated.length, lessThan(address.value.length));
    });
  });
}
```

---

## Verification Checklist

- [ ] All value objects implemented:
  - [ ] `Amount`
  - [ ] `WalletAddress`
  - [ ] `NetworkId`
  - [ ] `TransactionId`
- [ ] All entities implemented:
  - [ ] `Claim` with Freezed
  - [ ] `ClaimStatus`
  - [ ] `ClaimId`
  - [ ] `NetworkStatus`
  - [ ] `RateLimitInfo`
  - [ ] `WhitelistEntry`
  - [ ] `FaucetStats`
- [ ] Repository interfaces defined:
  - [ ] `ClaimRepository`
  - [ ] `StatusRepository`
  - [ ] `AdminRepository`
- [ ] Domain errors implemented
- [ ] Public exports file created
- [ ] `melos run gen:freezed` generates code successfully
- [ ] Unit tests pass: `melos test`

---

## Next Iteration

После успешного завершения итерации 1, переходим к **Iteration 2: Core Data Layer**
где создадим API client и реализации репозиториев.
