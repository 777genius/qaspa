import 'package:pool_data/pool_data.dart';
import 'package:pool_domain/pool_domain.dart';

class GetMinerPublicDetailUseCase {
  final PoolApiDatasource _datasource;

  GetMinerPublicDetailUseCase(this._datasource);

  Future<MinerDetail> execute(String address) async {
    return await _datasource.getMinerByAddress(address);
  }
}
