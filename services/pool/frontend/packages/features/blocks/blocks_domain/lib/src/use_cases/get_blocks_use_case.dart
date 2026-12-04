import 'package:injectable/injectable.dart';
import 'package:pool_data/pool_data.dart';
import 'package:pool_domain/pool_domain.dart';

class BlocksResult {
  final List<PoolBlock> blocks;
  final int pending;
  final int confirmed;
  final int orphaned;
  final int total;
  final int page;
  final int totalPages;

  BlocksResult({
    required this.blocks,
    required this.pending,
    required this.confirmed,
    required this.orphaned,
    required this.total,
    required this.page,
    required this.totalPages,
  });
}

@lazySingleton
class GetBlocksUseCase {
  final PoolApiDatasource _datasource;

  GetBlocksUseCase(this._datasource);

  Future<BlocksResult> execute({
    int page = 1,
    int limit = 50,
    String? status,
  }) async {
    final response = await _datasource.getBlocks(
      page: page,
      limit: limit,
      status: status,
    );

    final blocksJson = response['blocks'] as List<dynamic>? ?? [];
    final blocks = blocksJson
        .map((json) => PoolBlock.fromJson(json as Map<String, dynamic>))
        .toList();

    final stats = response['stats'] as Map<String, dynamic>? ?? {};

    return BlocksResult(
      blocks: blocks,
      pending: stats['pending'] as int? ?? 0,
      confirmed: stats['confirmed'] as int? ?? 0,
      orphaned: stats['orphaned'] as int? ?? 0,
      total: response['total'] as int? ?? 0,
      page: response['page'] as int? ?? page,
      totalPages: response['totalPages'] as int? ?? 1,
    );
  }
}
