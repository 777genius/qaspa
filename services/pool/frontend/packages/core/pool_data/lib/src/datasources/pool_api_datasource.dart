import 'package:dio_http_client/dio_http_client.dart';
import 'package:injectable/injectable.dart';
import 'package:pool_domain/pool_domain.dart';

/// Pool API datasource - handles all HTTP requests to the pool
@lazySingleton
class PoolApiDatasource {
  final DioHttpClient _client;

  PoolApiDatasource(this._client);

  /// Get pool statistics
  Future<PoolStats> getStats() async {
    final response = await _client.get<Map<String, dynamic>>(
      '/api/v1/stats',
      decoder: (data) => data as Map<String, dynamic>,
    );
    return PoolStats.fromJson(response.data!);
  }

  /// Get pool health status
  Future<HealthStatus> getHealth() async {
    final response = await _client.get<Map<String, dynamic>>(
      '/health',
      decoder: (data) => data as Map<String, dynamic>,
    );
    return HealthStatus.fromJson(response.data!);
  }

  /// Get miners list
  Future<Map<String, dynamic>> getMiners({
    int page = 1,
    int limit = 50,
    String? filter,
    String? sortBy,
    String? sortOrder,
  }) async {
    final queryParams = <String, String>{
      'page': page.toString(),
      'limit': limit.toString(),
    };

    if (filter != null) queryParams['filter'] = filter;
    if (sortBy != null) queryParams['sortBy'] = sortBy;
    if (sortOrder != null) queryParams['sortOrder'] = sortOrder;

    final response = await _client.get<Map<String, dynamic>>(
      '/api/v1/miners',
      queryParameters: queryParams,
      decoder: (data) => data as Map<String, dynamic>,
    );
    return response.data!;
  }

  /// Get single miner by ID
  Future<Miner?> getMiner(String id) async {
    try {
      final response = await _client.get<Map<String, dynamic>>(
        '/api/v1/miners/$id',
        decoder: (data) => data as Map<String, dynamic>,
      );
      return Miner.fromJson(response.data!);
    } catch (e) {
      if (e is HttpError && e.type == HttpErrorType.notFound) {
        return null;
      }
      rethrow;
    }
  }

  /// Get blocks list
  Future<Map<String, dynamic>> getBlocks({
    int page = 1,
    int limit = 50,
    String? status,
    String? minerId,
  }) async {
    final queryParams = <String, String>{
      'page': page.toString(),
      'limit': limit.toString(),
    };

    if (status != null) queryParams['status'] = status;
    if (minerId != null) queryParams['minerId'] = minerId;

    final response = await _client.get<Map<String, dynamic>>(
      '/api/v1/blocks',
      queryParameters: queryParams,
      decoder: (data) => data as Map<String, dynamic>,
    );
    return response.data!;
  }

  /// Get payouts list
  Future<Map<String, dynamic>> getPayouts({
    int page = 1,
    int limit = 50,
    String? status,
    String? type,
    String? minerId,
  }) async {
    final queryParams = <String, String>{
      'page': page.toString(),
      'limit': limit.toString(),
    };

    if (status != null) queryParams['status'] = status;
    if (type != null) queryParams['type'] = type;
    if (minerId != null) queryParams['minerId'] = minerId;

    final response = await _client.get<Map<String, dynamic>>(
      '/api/v1/payouts',
      queryParameters: queryParams,
      decoder: (data) => data as Map<String, dynamic>,
    );
    return response.data!;
  }

  /// Get miner public stats by address
  Future<MinerDetail> getMinerByAddress(String address) async {
    final response = await _client.get<Map<String, dynamic>>(
      '/api/v1/miner/$address',
      decoder: (data) => data as Map<String, dynamic>,
    );
    return MinerDetail.fromJson(response.data!);
  }

  /// Get miner hashrate history
  Future<HashrateHistory> getMinerHashrateHistory(
    String address, {
    String period = '24h',
  }) async {
    final response = await _client.get<Map<String, dynamic>>(
      '/api/v1/miner/$address/hashrate',
      queryParameters: {'period': period},
      decoder: (data) => data as Map<String, dynamic>,
    );
    return HashrateHistory.fromJson(response.data!);
  }

  /// Get miner workers
  Future<List<MinerWorker>> getMinerWorkers(String address) async {
    final response = await _client.get<Map<String, dynamic>>(
      '/api/v1/miner/$address/workers',
      decoder: (data) => data as Map<String, dynamic>,
    );
    final workersJson = response.data!['workers'] as List<dynamic>;
    return workersJson
        .map((json) => MinerWorker.fromJson(json as Map<String, dynamic>))
        .toList();
  }

  /// Get miner payouts (paginated)
  Future<Map<String, dynamic>> getMinerPayouts(
    String address, {
    int page = 1,
    int limit = 20,
  }) async {
    final response = await _client.get<Map<String, dynamic>>(
      '/api/v1/miner/$address/payouts',
      queryParameters: {'page': page.toString(), 'limit': limit.toString()},
      decoder: (data) => data as Map<String, dynamic>,
    );
    return response.data!;
  }

  /// Get miner blocks (paginated)
  Future<Map<String, dynamic>> getMinerBlocks(
    String address, {
    int page = 1,
    int limit = 20,
  }) async {
    final response = await _client.get<Map<String, dynamic>>(
      '/api/v1/miner/$address/blocks',
      queryParameters: {'page': page.toString(), 'limit': limit.toString()},
      decoder: (data) => data as Map<String, dynamic>,
    );
    return response.data!;
  }
}
