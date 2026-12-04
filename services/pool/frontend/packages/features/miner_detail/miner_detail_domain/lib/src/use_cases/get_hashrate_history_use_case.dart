import 'package:pool_data/pool_data.dart';
import 'package:pool_domain/pool_domain.dart';

class GetHashrateHistoryUseCase {
  final PoolApiDatasource _datasource;

  GetHashrateHistoryUseCase(this._datasource);

  Future<HashrateHistory> execute(String address, {String period = '24h'}) async {
    return await _datasource.getMinerHashrateHistory(address, period: period);
  }
}
