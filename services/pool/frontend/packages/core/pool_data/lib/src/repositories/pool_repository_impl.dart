import 'dart:async';

import 'package:injectable/injectable.dart';
import 'package:pool_domain/pool_domain.dart';

import '../datasources/pool_api_datasource.dart';

@LazySingleton(as: PoolRepository)
class PoolRepositoryImpl implements PoolRepository {
  final PoolApiDatasource _datasource;

  PoolRepositoryImpl(this._datasource);

  @override
  Future<PoolStats> getStats() => _datasource.getStats();

  @override
  Future<HealthStatus> getHealth() => _datasource.getHealth();

  @override
  Stream<PoolStats> watchStats({Duration interval = const Duration(seconds: 5)}) {
    return Stream.periodic(interval, (_) => null)
        .asyncMap((_) => getStats());
  }

  @override
  Stream<HealthStatus> watchHealth({Duration interval = const Duration(seconds: 10)}) {
    return Stream.periodic(interval, (_) => null)
        .asyncMap((_) => getHealth());
  }
}
