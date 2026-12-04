import 'package:equatable/equatable.dart';

/// Represents hashrate in H/s
class Hashrate extends Equatable {
  final double hashesPerSecond;

  const Hashrate(this.hashesPerSecond);

  factory Hashrate.zero() => const Hashrate(0);

  factory Hashrate.fromJson(num value) => Hashrate(value.toDouble());

  String format() {
    if (hashesPerSecond >= 1e15) {
      return '${(hashesPerSecond / 1e15).toStringAsFixed(2)} PH/s';
    }
    if (hashesPerSecond >= 1e12) {
      return '${(hashesPerSecond / 1e12).toStringAsFixed(2)} TH/s';
    }
    if (hashesPerSecond >= 1e9) {
      return '${(hashesPerSecond / 1e9).toStringAsFixed(2)} GH/s';
    }
    if (hashesPerSecond >= 1e6) {
      return '${(hashesPerSecond / 1e6).toStringAsFixed(2)} MH/s';
    }
    if (hashesPerSecond >= 1e3) {
      return '${(hashesPerSecond / 1e3).toStringAsFixed(2)} KH/s';
    }
    return '${hashesPerSecond.toStringAsFixed(2)} H/s';
  }

  double toJson() => hashesPerSecond;

  Hashrate operator +(Hashrate other) =>
      Hashrate(hashesPerSecond + other.hashesPerSecond);

  Hashrate operator -(Hashrate other) =>
      Hashrate(hashesPerSecond - other.hashesPerSecond);

  bool get isZero => hashesPerSecond == 0;

  @override
  List<Object?> get props => [hashesPerSecond];

  @override
  String toString() => format();
}
