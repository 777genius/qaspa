import '../entities/entities.dart';

/// Filter for miners list
enum MinerFilter {
  all,
  online,
  offline,
  stealth,
  regular,
}

/// Sort field for miners list
enum MinerSortBy {
  balance,
  totalPaid,
  totalEarned,
  lastShareAt,
  firstSeenAt,
}

/// Paginated list result
class PaginatedList<T> {
  final List<T> items;
  final int total;
  final int page;
  final int limit;

  const PaginatedList({
    required this.items,
    required this.total,
    required this.page,
    required this.limit,
  });

  bool get hasMore => (page * limit) < total;

  int get totalPages => (total / limit).ceil();
}

/// Miners repository interface
abstract interface class MinersRepository {
  /// Get paginated list of miners
  Future<PaginatedList<Miner>> getMiners({
    int page = 1,
    int limit = 50,
    MinerFilter filter = MinerFilter.all,
    MinerSortBy sortBy = MinerSortBy.balance,
    bool ascending = false,
  });

  /// Get single miner by ID
  Future<Miner?> getMiner(String id);

  /// Stream of miner updates
  Stream<Miner> watchMiner(String id, {Duration interval = const Duration(seconds: 10)});
}
