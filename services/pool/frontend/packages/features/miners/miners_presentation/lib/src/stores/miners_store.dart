import 'package:mobx/mobx.dart';
import 'package:injectable/injectable.dart';
import 'package:pool_domain/pool_domain.dart';
import 'package:miners_domain/miners_domain.dart';

part 'miners_store.g.dart';

enum MinerFilterType { all, online, offline }

@lazySingleton
class MinersStore = _MinersStoreBase with _$MinersStore;

abstract class _MinersStoreBase with Store {
  final GetMinersUseCase _getMinersUseCase;

  _MinersStoreBase({required GetMinersUseCase getMinersUseCase})
      : _getMinersUseCase = getMinersUseCase;

  @observable
  ObservableList<Miner> miners = ObservableList<Miner>();

  @observable
  bool isLoading = false;

  @observable
  String? error;

  @observable
  int currentPage = 1;

  @observable
  int totalPages = 1;

  @observable
  int total = 0;

  @observable
  MinerFilterType filter = MinerFilterType.all;

  @observable
  String sortBy = 'balance';

  @observable
  bool sortAscending = false;

  @computed
  List<Miner> get filteredMiners {
    return switch (filter) {
      MinerFilterType.all => miners.toList(),
      MinerFilterType.online => miners.where((m) => m.isOnline).toList(),
      MinerFilterType.offline => miners.where((m) => !m.isOnline).toList(),
    };
  }

  @action
  Future<void> loadMiners({int page = 1}) async {
    isLoading = true;
    error = null;

    try {
      final result = await _getMinersUseCase.execute(
        page: page,
        sortBy: sortBy,
        sortOrder: sortAscending ? 'asc' : 'desc',
      );

      if (page == 1) {
        miners.clear();
      }
      miners.addAll(result.miners);
      currentPage = result.page;
      totalPages = result.totalPages;
      total = result.total;
    } catch (e) {
      error = e.toString();
    } finally {
      isLoading = false;
    }
  }

  @action
  Future<void> refresh() async {
    miners.clear();
    await loadMiners(page: 1);
  }

  @action
  Future<void> loadNextPage() async {
    if (currentPage < totalPages && !isLoading) {
      await loadMiners(page: currentPage + 1);
    }
  }

  @action
  void setFilter(MinerFilterType newFilter) {
    filter = newFilter;
  }

  @action
  void setSortBy(String field) {
    if (sortBy == field) {
      sortAscending = !sortAscending;
    } else {
      sortBy = field;
      sortAscending = false;
    }
    refresh();
  }
}
