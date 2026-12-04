import 'package:injectable/injectable.dart';
import 'package:pool_data/pool_data.dart';
import 'package:pool_domain/pool_domain.dart';

@lazySingleton
class GetPoolStatsUseCase {
  final PoolApiDatasource _datasource;

  GetPoolStatsUseCase(this._datasource);

  Future<PoolStats> execute() async {
    return _datasource.getStats();
  }
}
