import '../entities/entities.dart';
import 'miners_repository.dart';

/// Block statistics
class BlockStats {
  final int total;
  final int pending;
  final int confirmed;
  final int orphaned;

  const BlockStats({
    required this.total,
    required this.pending,
    required this.confirmed,
    required this.orphaned,
  });

  factory BlockStats.fromJson(Map<String, dynamic> json) => BlockStats(
        total: json['total'] as int? ?? 0,
        pending: json['pending'] as int? ?? 0,
        confirmed: json['confirmed'] as int? ?? 0,
        orphaned: json['orphaned'] as int? ?? 0,
      );
}

/// Blocks list result with stats
class BlocksListResult {
  final PaginatedList<PoolBlock> blocks;
  final BlockStats stats;

  const BlocksListResult({
    required this.blocks,
    required this.stats,
  });
}

/// Blocks repository interface
abstract interface class BlocksRepository {
  /// Get paginated list of blocks
  Future<BlocksListResult> getBlocks({
    int page = 1,
    int limit = 50,
    BlockStatus? status,
    String? minerId,
  });

  /// Get single block by hash
  Future<PoolBlock?> getBlock(String hash);

  /// Stream of new blocks
  Stream<PoolBlock> watchBlocks({Duration interval = const Duration(seconds: 30)});
}
