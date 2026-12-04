import 'package:mobx/mobx.dart';
import 'package:injectable/injectable.dart';
import 'package:pool_domain/pool_domain.dart';
import 'package:blocks_domain/blocks_domain.dart';

part 'blocks_store.g.dart';

enum BlockFilter { all, pending, confirmed, orphaned }

@lazySingleton
class BlocksStore = _BlocksStoreBase with _$BlocksStore;

abstract class _BlocksStoreBase with Store {
  final GetBlocksUseCase _getBlocksUseCase;

  _BlocksStoreBase({required GetBlocksUseCase getBlocksUseCase})
      : _getBlocksUseCase = getBlocksUseCase;

  @observable
  ObservableList<PoolBlock> blocks = ObservableList<PoolBlock>();

  @observable
  bool isLoading = false;

  @observable
  String? error;

  @observable
  int currentPage = 1;

  @observable
  int totalPages = 1;

  @observable
  int pendingCount = 0;

  @observable
  int confirmedCount = 0;

  @observable
  int orphanedCount = 0;

  @observable
  BlockFilter filter = BlockFilter.all;

  @computed
  int get totalBlocks => pendingCount + confirmedCount + orphanedCount;

  @action
  Future<void> loadBlocks({int page = 1}) async {
    isLoading = true;
    error = null;

    try {
      final statusFilter = switch (filter) {
        BlockFilter.all => null,
        BlockFilter.pending => 'pending',
        BlockFilter.confirmed => 'confirmed',
        BlockFilter.orphaned => 'orphaned',
      };

      final result = await _getBlocksUseCase.execute(
        page: page,
        status: statusFilter,
      );

      if (page == 1) {
        blocks.clear();
      }
      blocks.addAll(result.blocks);
      currentPage = result.page;
      totalPages = result.totalPages;
      pendingCount = result.pending;
      confirmedCount = result.confirmed;
      orphanedCount = result.orphaned;
    } catch (e) {
      error = e.toString();
    } finally {
      isLoading = false;
    }
  }

  @action
  Future<void> refresh() async {
    blocks.clear();
    await loadBlocks(page: 1);
  }

  @action
  Future<void> loadNextPage() async {
    if (currentPage < totalPages && !isLoading) {
      await loadBlocks(page: currentPage + 1);
    }
  }

  @action
  void setFilter(BlockFilter newFilter) {
    if (filter != newFilter) {
      filter = newFilter;
      refresh();
    }
  }
}
