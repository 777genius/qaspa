import 'package:mobx/mobx.dart';
import 'package:injectable/injectable.dart';
import 'package:pool_domain/pool_domain.dart';
import 'package:dashboard_domain/dashboard_domain.dart';

part 'dashboard_store.g.dart';

@lazySingleton
class DashboardStore = _DashboardStoreBase with _$DashboardStore;

abstract class _DashboardStoreBase with Store {
  final GetPoolStatsUseCase _getPoolStatsUseCase;
  final GetHealthStatusUseCase _getHealthStatusUseCase;

  _DashboardStoreBase({
    required GetPoolStatsUseCase getPoolStatsUseCase,
    required GetHealthStatusUseCase getHealthStatusUseCase,
  })  : _getPoolStatsUseCase = getPoolStatsUseCase,
        _getHealthStatusUseCase = getHealthStatusUseCase;

  @observable
  PoolStats? stats;

  @observable
  HealthStatus? health;

  @observable
  bool isLoading = false;

  @observable
  String? error;

  @computed
  Hashrate get poolHashrate => Hashrate(stats?.hashrate ?? 0);

  @computed
  int get connectedMiners => stats?.connectedMiners ?? 0;

  @computed
  int get blocksFound => stats?.blocksFound ?? 0;

  @computed
  bool get isNodeConnected => health?.isHealthy ?? false;

  @action
  Future<void> loadData() async {
    isLoading = true;
    error = null;

    try {
      final results = await Future.wait([
        _getPoolStatsUseCase.execute(),
        _getHealthStatusUseCase.execute(),
      ]);

      stats = results[0] as PoolStats;
      health = results[1] as HealthStatus;
    } catch (e) {
      error = e.toString();
    } finally {
      isLoading = false;
    }
  }

  @action
  Future<void> refresh() => loadData();
}
