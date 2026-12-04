import 'dart:async';

import 'package:abstract_http_client/abstract_http_client.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

import 'package:faucet_data/src/api/error_mapper.dart';
import 'package:faucet_data/src/api/faucet_api_client.dart';
import 'package:faucet_data/src/dto/mappers/status_mapper.dart';
import 'package:faucet_data/src/dto/network_status_dto.dart';

/// Implementation of StatusRepository using FaucetApiClient.
@LazySingleton(as: StatusRepository)
class StatusRepositoryImpl implements StatusRepository {
  StatusRepositoryImpl(this._apiClient) : _errorMapper = const FaucetErrorMapper();

  static const _pollingInterval = Duration(seconds: 30);

  final FaucetApiClient _apiClient;
  final FaucetErrorMapper _errorMapper;
  final Map<NetworkId, StreamController<NetworkStatus>> _statusControllers = {};
  final Map<NetworkId, Timer?> _pollingTimers = {};

  @override
  Future<NetworkStatus> getStatus(NetworkId network) async {
    try {
      final response = await _apiClient.getNetworkStatus(network);
      final data = response.data;
      if (data == null) {
        throw const UnknownException('Empty response from server');
      }
      final dto = NetworkStatusDto.fromJson(data);
      return StatusMapper.fromDto(dto);
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Stream<NetworkStatus> watchStatus(NetworkId network) {
    if (!_statusControllers.containsKey(network)) {
      _statusControllers[network] = StreamController<NetworkStatus>.broadcast(
        onListen: () => _startPolling(network),
        onCancel: () => _stopPolling(network),
      );
    }
    return _statusControllers[network]!.stream;
  }

  void _startPolling(NetworkId network) {
    _fetchAndEmit(network);
    _pollingTimers[network] = Timer.periodic(_pollingInterval, (_) {
      _fetchAndEmit(network);
    });
  }

  void _stopPolling(NetworkId network) {
    _pollingTimers[network]?.cancel();
    _pollingTimers[network] = null;
  }

  Future<void> _fetchAndEmit(NetworkId network) async {
    try {
      final status = await getStatus(network);
      _statusControllers[network]?.add(status);
    } catch (e) {
      _statusControllers[network]?.addError(e);
    }
  }

  /// Dispose resources. Called when the repository is no longer needed.
  void dispose() {
    for (final controller in _statusControllers.values) {
      controller.close();
    }
    for (final timer in _pollingTimers.values) {
      timer?.cancel();
    }
  }
}
