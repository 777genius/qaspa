import 'package:freezed_annotation/freezed_annotation.dart';

part 'payout.freezed.dart';
part 'payout.g.dart';

enum PayoutStatus {
  @JsonValue('PENDING')
  pending,
  @JsonValue('BROADCASTING')
  broadcasting,
  @JsonValue('CONFIRMED')
  confirmed,
  @JsonValue('FAILED')
  failed,
}

enum PayoutType {
  stealth,
  regular,
}

@freezed
sealed class Payout with _$Payout {
  const Payout._();

  const factory Payout({
    required int id,
    required PayoutType type,
    required String minerId,
    String? workerName,
    required String amount,
    String? address,
    String? transactionId,
    String? blockHash,
    required PayoutStatus status,
    required String createdAt,
    String? confirmedAt,
  }) = _Payout;

  factory Payout.fromJson(Map<String, dynamic> json) => _$PayoutFromJson(json);

  bool get isConfirmed => status == PayoutStatus.confirmed;

  bool get isPending =>
      status == PayoutStatus.pending || status == PayoutStatus.broadcasting;

  bool get isFailed => status == PayoutStatus.failed;

  bool get isStealth => type == PayoutType.stealth;

  DateTime get createdAtDateTime => DateTime.parse(createdAt);

  DateTime? get confirmedAtDateTime =>
      confirmedAt != null ? DateTime.parse(confirmedAt!) : null;

  String get shortTxId {
    if (transactionId == null) return '';
    if (transactionId!.length <= 16) return transactionId!;
    return '${transactionId!.substring(0, 8)}...${transactionId!.substring(transactionId!.length - 8)}';
  }
}
