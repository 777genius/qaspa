import 'package:freezed_annotation/freezed_annotation.dart';

part 'pool_block.freezed.dart';
part 'pool_block.g.dart';

enum BlockStatus {
  @JsonValue('PENDING')
  pending,
  @JsonValue('CONFIRMED')
  confirmed,
  @JsonValue('ORPHANED')
  orphaned,
  @JsonValue('REJECTED')
  rejected,
}

@freezed
sealed class PoolBlock with _$PoolBlock {
  const PoolBlock._();

  const factory PoolBlock({
    required int id,
    required String hash,
    required String daaScore,
    String? blueScore,
    required String minerId,
    String? workerName,
    required String reward,
    required String fees,
    required BlockStatus status,
    required int confirmations,
    required String foundAt,
    String? confirmedAt,
  }) = _PoolBlock;

  factory PoolBlock.fromJson(Map<String, dynamic> json) =>
      _$PoolBlockFromJson(json);

  bool get isConfirmed => status == BlockStatus.confirmed;

  bool get isPending => status == BlockStatus.pending;

  bool get isOrphaned => status == BlockStatus.orphaned;

  DateTime get foundAtDateTime => DateTime.parse(foundAt);

  DateTime? get confirmedAtDateTime =>
      confirmedAt != null ? DateTime.parse(confirmedAt!) : null;

  String get shortHash {
    if (hash.length <= 16) return hash;
    return '${hash.substring(0, 8)}...${hash.substring(hash.length - 8)}';
  }
}
