import 'package:abstract_http_client/abstract_http_client.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

import 'package:faucet_data/src/api/error_mapper.dart';
import 'package:faucet_data/src/api/faucet_api_client.dart';
import 'package:faucet_data/src/dto/faucet_stats_dto.dart';
import 'package:faucet_data/src/dto/mappers/stats_mapper.dart';

/// Implementation of AdminRepository using FaucetApiClient.
@LazySingleton(as: AdminRepository)
class AdminRepositoryImpl implements AdminRepository {
  AdminRepositoryImpl(this._apiClient) : _errorMapper = const FaucetErrorMapper();

  final FaucetApiClient _apiClient;
  final FaucetErrorMapper _errorMapper;

  @override
  Future<void> resetIpRateLimit({
    required NetworkId network,
    required String ip,
  }) async {
    try {
      await _apiClient.resetIpRateLimit(network: network, ip: ip);
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Future<void> resetAddressRateLimit({
    required NetworkId network,
    required String address,
  }) async {
    try {
      await _apiClient.resetAddressRateLimit(network: network, address: address);
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Future<RateLimitInfo> getRateLimitInfo(String key) async {
    try {
      final response = await _apiClient.getRateLimitInfo(key);
      final data = response.data;
      if (data == null) {
        throw const UnknownException('Empty response from server');
      }
      return RateLimitInfo.fromJson(data);
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Future<List<WhitelistEntry>> getWhitelist() async {
    try {
      final response = await _apiClient.getWhitelist();
      final data = response.data;
      if (data == null) {
        return [];
      }
      return data.map((json) => WhitelistEntry.fromJson(json)).toList();
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Future<void> addToWhitelist({
    required String value,
    required WhitelistEntryType type,
    String? reason,
    int? expiresInHours,
  }) async {
    try {
      await _apiClient.addToWhitelist(
        value: value,
        type: type.apiValue,
        reason: reason,
        expiresInHours: expiresInHours,
      );
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Future<void> removeFromWhitelist(String key) async {
    try {
      await _apiClient.removeFromWhitelist(key);
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Future<FaucetStats> getStats() async {
    try {
      final response = await _apiClient.getStats();
      final data = response.data;
      if (data == null) {
        throw const UnknownException('Empty response from server');
      }
      final dto = FaucetStatsDto.fromJson(data);
      return StatsMapper.fromDto(dto);
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Future<FaucetStats> getStatsByPeriod(StatsPeriod period) async {
    try {
      final periodStr = period.name;
      final response = await _apiClient.getStatsByPeriod(periodStr);
      final data = response.data;
      if (data == null) {
        throw const UnknownException('Empty response from server');
      }
      final dto = FaucetStatsDto.fromJson(data);
      return StatsMapper.fromDto(dto);
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Future<void> clearCache(CacheType type) async {
    try {
      final typeStr = switch (type) {
        CacheType.rateLimits => 'rate_limits',
        CacheType.utxoLocks => 'utxo_locks',
        CacheType.all => 'all',
      };
      await _apiClient.clearCache(typeStr);
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }
}
