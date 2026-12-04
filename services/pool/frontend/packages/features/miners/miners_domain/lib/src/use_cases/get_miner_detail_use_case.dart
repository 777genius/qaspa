import 'package:injectable/injectable.dart';
import 'package:pool_data/pool_data.dart';
import 'package:pool_domain/pool_domain.dart';

@lazySingleton
class GetMinerDetailUseCase {
  final PoolApiDatasource _datasource;

  GetMinerDetailUseCase(this._datasource);

  Future<Miner?> execute(String minerId) async {
    return _datasource.getMiner(minerId);
  }
}
