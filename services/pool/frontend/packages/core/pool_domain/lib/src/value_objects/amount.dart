import 'package:decimal/decimal.dart';
import 'package:equatable/equatable.dart';

/// Represents an amount in sompi (smallest unit of KAS)
class Amount extends Equatable {
  static final BigInt sompiPerKas = BigInt.from(100000000); // 10^8
  static final Amount _zero = Amount._(BigInt.zero);

  final BigInt _sompiValue;

  const Amount._(this._sompiValue);

  factory Amount.zero() => _zero;

  factory Amount.fromSompi(BigInt sompi) => Amount._(sompi);

  factory Amount.fromSompiString(String sompi) {
    return Amount._(BigInt.parse(sompi));
  }

  factory Amount.fromKas(String kas) {
    final decimal = Decimal.parse(kas);
    final sompiDecimal = decimal * Decimal.fromBigInt(sompiPerKas);
    return Amount._(sompiDecimal.toBigInt());
  }

  BigInt get sompiValue => _sompiValue;

  double get kasValue =>
      _sompiValue.toDouble() / sompiPerKas.toDouble();

  String formatKas({int decimals = 8, bool showSymbol = true}) {
    final kasRational =
        Decimal.fromBigInt(_sompiValue) / Decimal.fromBigInt(sompiPerKas);
    final formatted = kasRational.toDecimal(scaleOnInfinitePrecision: decimals).toStringAsFixed(decimals);
    return showSymbol ? '$formatted KAS' : formatted;
  }

  String formatCompact({bool showSymbol = true}) {
    final kas = kasValue;
    String formatted;

    if (kas >= 1000000) {
      formatted = '${(kas / 1000000).toStringAsFixed(2)}M';
    } else if (kas >= 1000) {
      formatted = '${(kas / 1000).toStringAsFixed(2)}K';
    } else {
      formatted = kas.toStringAsFixed(2);
    }

    return showSymbol ? '$formatted KAS' : formatted;
  }

  Amount operator +(Amount other) =>
      Amount._(_sompiValue + other._sompiValue);

  Amount operator -(Amount other) =>
      Amount._(_sompiValue - other._sompiValue);

  bool operator >(Amount other) => _sompiValue > other._sompiValue;

  bool operator <(Amount other) => _sompiValue < other._sompiValue;

  bool operator >=(Amount other) => _sompiValue >= other._sompiValue;

  bool operator <=(Amount other) => _sompiValue <= other._sompiValue;

  bool get isZero => _sompiValue == BigInt.zero;

  bool get isPositive => _sompiValue > BigInt.zero;

  @override
  List<Object?> get props => [_sompiValue];

  @override
  String toString() => formatKas();
}
