import 'package:mobx/mobx.dart';
import 'package:injectable/injectable.dart';
import 'package:pool_domain/pool_domain.dart';
import 'package:miner_detail_domain/miner_detail_domain.dart';

part 'miner_detail_store.g.dart';

@lazySingleton
class MinerDetailStore = _MinerDetailStoreBase with _$MinerDetailStore;

abstract class _MinerDetailStoreBase with Store {
  final GetMinerPublicDetailUseCase _getMinerPublicDetailUseCase;
  final GetHashrateHistoryUseCase _getHashrateHistoryUseCase;

  _MinerDetailStoreBase({
    required GetMinerPublicDetailUseCase getMinerPublicDetailUseCase,
    required GetHashrateHistoryUseCase getHashrateHistoryUseCase,
  })  : _getMinerPublicDetailUseCase = getMinerPublicDetailUseCase,
        _getHashrateHistoryUseCase = getHashrateHistoryUseCase;

  @observable
  String? currentAddress;

  @observable
  MinerDetail? minerDetail;

  @observable
  HashrateHistory? hashrateHistory;

  @observable
  bool isLoading = false;

  @observable
  bool isLoadingHistory = false;

  @observable
  String? error;

  @observable
  String selectedPeriod = '24h';

  @observable
  int selectedTab = 0;

  @computed
  bool get hasMiner => minerDetail != null;

  @action
  Future<void> loadMiner(String address) async {
    if (currentAddress == address && minerDetail != null) return;

    currentAddress = address;
    isLoading = true;
    error = null;

    try {
      final results = await Future.wait([
        _getMinerPublicDetailUseCase.execute(address),
        _getHashrateHistoryUseCase.execute(address, period: selectedPeriod),
      ]);

      minerDetail = results[0] as MinerDetail;
      hashrateHistory = results[1] as HashrateHistory;
    } catch (e) {
      error = e.toString();
    } finally {
      isLoading = false;
    }
  }

  @action
  Future<void> loadHashrateHistory(String period) async {
    if (currentAddress == null) return;

    selectedPeriod = period;
    isLoadingHistory = true;

    try {
      hashrateHistory = await _getHashrateHistoryUseCase.execute(
        currentAddress!,
        period: period,
      );
    } catch (e) {
      // Ignore history load errors
    } finally {
      isLoadingHistory = false;
    }
  }

  @action
  void setSelectedTab(int index) {
    selectedTab = index;
  }

  @action
  Future<void> refresh() async {
    if (currentAddress != null) {
      await loadMiner(currentAddress!);
    }
  }

  @action
  void clear() {
    currentAddress = null;
    minerDetail = null;
    hashrateHistory = null;
    error = null;
    selectedPeriod = '24h';
    selectedTab = 0;
  }
}
