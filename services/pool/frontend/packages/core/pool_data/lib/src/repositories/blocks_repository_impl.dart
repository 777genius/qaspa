import 'dart:async';

import 'package:injectable/injectable.dart';
import 'package:pool_domain/pool_domain.dart';

import '../datasources/pool_api_datasource.dart';

@LazySingleton(as: BlocksRepository)
class BlocksRepositoryImpl implements BlocksRepository {
  final PoolApiDatasource _datasource;

  BlocksRepositoryImpl(this._datasource);

  String? _statusToString(BlockStatus? status) {
    if (status == null) return null;
    switch (status) {
      case BlockStatus.pending:
        return 'PENDING';
      case BlockStatus.confirmed:
        return 'CONFIRMED';
      case BlockStatus.orphaned:
        return 'ORPHANED';
      case BlockStatus.rejected:
        return 'REJECTED';
    }
  }

  @override
  Future<BlocksListResult> getBlocks({
    int page = 1,
    int limit = 50,
    BlockStatus? status,
    String? minerId,
  }) async {
    final response = await _datasource.getBlocks(
      page: page,
      limit: limit,
      status: _statusToString(status),
      minerId: minerId,
    );

    final blocksJson = response['blocks'] as List<dynamic>;
    final blocks = blocksJson
        .map((json) => PoolBlock.fromJson(json as Map<String, dynamic>))
        .toList();

    final statsJson = response['stats'] as Map<String, dynamic>;

    return BlocksListResult(
      blocks: PaginatedList(
        items: blocks,
        total: response['total'] as int,
        page: response['page'] as int,
        limit: response['limit'] as int,
      ),
      stats: BlockStats.fromJson(statsJson),
    );
  }

  @override
  Future<PoolBlock?> getBlock(String hash) async {
    final result = await getBlocks(limit: 1);
    final block = result.blocks.items.where((b) => b.hash == hash).firstOrNull;
    return block;
  }

  @override
  Stream<PoolBlock> watchBlocks({Duration interval = const Duration(seconds: 30)}) {
    int lastBlockId = 0;

    return Stream.periodic(interval, (_) => null)
        .asyncExpand((_) async* {
          final result = await getBlocks(limit: 10);
          for (final block in result.blocks.items) {
            if (block.id > lastBlockId) {
              lastBlockId = block.id;
              yield block;
            }
          }
        });
  }
}
