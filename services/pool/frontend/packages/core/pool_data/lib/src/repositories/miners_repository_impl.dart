import 'dart:async';

import 'package:injectable/injectable.dart';
import 'package:pool_domain/pool_domain.dart';

import '../datasources/pool_api_datasource.dart';

@LazySingleton(as: MinersRepository)
class MinersRepositoryImpl implements MinersRepository {
  final PoolApiDatasource _datasource;

  MinersRepositoryImpl(this._datasource);

  String _filterToString(MinerFilter filter) {
    switch (filter) {
      case MinerFilter.all:
        return '';
      case MinerFilter.online:
        return 'online';
      case MinerFilter.offline:
        return 'offline';
      case MinerFilter.stealth:
        return 'stealth';
      case MinerFilter.regular:
        return 'regular';
    }
  }

  String _sortByToString(MinerSortBy sortBy) {
    switch (sortBy) {
      case MinerSortBy.balance:
        return 'balance';
      case MinerSortBy.totalPaid:
        return 'total_paid';
      case MinerSortBy.totalEarned:
        return 'total_earned';
      case MinerSortBy.lastShareAt:
        return 'last_share_at';
      case MinerSortBy.firstSeenAt:
        return 'first_seen_at';
    }
  }

  @override
  Future<PaginatedList<Miner>> getMiners({
    int page = 1,
    int limit = 50,
    MinerFilter filter = MinerFilter.all,
    MinerSortBy sortBy = MinerSortBy.balance,
    bool ascending = false,
  }) async {
    final filterStr = _filterToString(filter);
    final sortByStr = _sortByToString(sortBy);

    final response = await _datasource.getMiners(
      page: page,
      limit: limit,
      filter: filterStr.isNotEmpty ? filterStr : null,
      sortBy: sortByStr,
      sortOrder: ascending ? 'asc' : 'desc',
    );

    final minersJson = response['miners'] as List<dynamic>;
    final miners = minersJson
        .map((json) => Miner.fromJson(json as Map<String, dynamic>))
        .toList();

    return PaginatedList(
      items: miners,
      total: response['total'] as int,
      page: response['page'] as int,
      limit: response['limit'] as int,
    );
  }

  @override
  Future<Miner?> getMiner(String id) => _datasource.getMiner(id);

  @override
  Stream<Miner> watchMiner(String id, {Duration interval = const Duration(seconds: 10)}) {
    return Stream.periodic(interval, (_) => null)
        .asyncMap((_) => getMiner(id))
        .where((miner) => miner != null)
        .cast<Miner>();
  }
}
