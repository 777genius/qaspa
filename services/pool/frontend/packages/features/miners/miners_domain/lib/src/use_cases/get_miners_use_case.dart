import 'package:injectable/injectable.dart';
import 'package:pool_data/pool_data.dart';
import 'package:pool_domain/pool_domain.dart';

class MinersResult {
  final List<Miner> miners;
  final int total;
  final int page;
  final int limit;
  final int totalPages;

  MinersResult({
    required this.miners,
    required this.total,
    required this.page,
    required this.limit,
    required this.totalPages,
  });
}

@lazySingleton
class GetMinersUseCase {
  final PoolApiDatasource _datasource;

  GetMinersUseCase(this._datasource);

  Future<MinersResult> execute({
    int page = 1,
    int limit = 50,
    String? filter,
    String? sortBy,
    String? sortOrder,
  }) async {
    final response = await _datasource.getMiners(
      page: page,
      limit: limit,
      filter: filter,
      sortBy: sortBy,
      sortOrder: sortOrder,
    );

    final minersJson = response['miners'] as List<dynamic>? ?? [];
    final miners = minersJson
        .map((json) => Miner.fromJson(json as Map<String, dynamic>))
        .toList();

    return MinersResult(
      miners: miners,
      total: response['total'] as int? ?? 0,
      page: response['page'] as int? ?? page,
      limit: response['limit'] as int? ?? limit,
      totalPages: response['totalPages'] as int? ?? 1,
    );
  }
}
