import 'package:dio_http_client/dio_http_client.dart';
import 'package:pool_data/pool_data.dart';
import 'package:dashboard_domain/dashboard_domain.dart';
import 'package:miners_domain/miners_domain.dart';
import 'package:blocks_domain/blocks_domain.dart';
import 'package:payouts_domain/payouts_domain.dart';
import 'package:miner_detail_domain/miner_detail_domain.dart';
import 'package:dashboard_presentation/dashboard_presentation.dart';
import 'package:miners_presentation/miners_presentation.dart';
import 'package:blocks_presentation/blocks_presentation.dart';
import 'package:payouts_presentation/payouts_presentation.dart';
import 'package:settings_presentation/settings_presentation.dart';
import 'package:miner_detail_presentation/miner_detail_presentation.dart';

class ServiceLocator {
  static final ServiceLocator _instance = ServiceLocator._();
  static ServiceLocator get instance => _instance;

  ServiceLocator._();

  late DioHttpClient _httpClient;
  late PoolApiDatasource _datasource;

  // Stores
  late DashboardStore dashboardStore;
  late MinersStore minersStore;
  late BlocksStore blocksStore;
  late PayoutsStore payoutsStore;
  late SettingsStore settingsStore;
  late MinerDetailStore minerDetailStore;

  bool _initialized = false;

  Future<void> init({String baseUrl = 'http://localhost:9300'}) async {
    if (_initialized) return;

    // HTTP Client
    _httpClient = DioHttpClient(
      config: DioHttpClientConfig(
        baseUrl: Uri.parse(baseUrl),
        connectTimeout: const Duration(seconds: 10),
        receiveTimeout: const Duration(seconds: 30),
        enableLogging: true,
      ),
    );
    await _httpClient.initialize();

    // Datasource
    _datasource = PoolApiDatasource(_httpClient);

    // Dashboard Use Cases
    final getPoolStatsUseCase = GetPoolStatsUseCase(_datasource);
    final getHealthStatusUseCase = GetHealthStatusUseCase(_datasource);

    // Miners Use Case
    final getMinersUseCase = GetMinersUseCase(_datasource);

    // Blocks Use Case
    final getBlocksUseCase = GetBlocksUseCase(_datasource);

    // Payouts Use Case
    final getPayoutsUseCase = GetPayoutsUseCase(_datasource);

    // Miner Detail Use Cases
    final getMinerPublicDetailUseCase = GetMinerPublicDetailUseCase(_datasource);
    final getHashrateHistoryUseCase = GetHashrateHistoryUseCase(_datasource);

    // Stores
    dashboardStore = DashboardStore(
      getPoolStatsUseCase: getPoolStatsUseCase,
      getHealthStatusUseCase: getHealthStatusUseCase,
    );

    minersStore = MinersStore(getMinersUseCase: getMinersUseCase);
    blocksStore = BlocksStore(getBlocksUseCase: getBlocksUseCase);
    payoutsStore = PayoutsStore(getPayoutsUseCase: getPayoutsUseCase);
    settingsStore = SettingsStore();
    minerDetailStore = MinerDetailStore(
      getMinerPublicDetailUseCase: getMinerPublicDetailUseCase,
      getHashrateHistoryUseCase: getHashrateHistoryUseCase,
    );

    // Load settings
    await settingsStore.loadSettings();

    _initialized = true;
  }
}

// Global access
final sl = ServiceLocator.instance;
