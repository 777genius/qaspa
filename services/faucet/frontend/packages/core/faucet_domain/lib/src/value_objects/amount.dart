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
