import 'package:injectable/injectable.dart';
import 'package:pool_data/pool_data.dart';
import 'package:pool_domain/pool_domain.dart';

@lazySingleton
class GetHealthStatusUseCase {
  final PoolApiDatasource _datasource;

  GetHealthStatusUseCase(this._datasource);

  Future<HealthStatus> execute() async {
    return _datasource.getHealth();
  }
}
