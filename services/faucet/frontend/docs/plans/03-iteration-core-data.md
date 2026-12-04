# Iteration 2: Core Data Layer

## Goal

Создать data layer с API клиентом (DioHttpClient из custom http_client package),
DTO, и реализациями репозиториев.
Настроить DI через Injectable и Modularity с `@modularityExportEnv`.

## Deliverables

1. DioHttpClient API client (typed HTTP client)
2. DTO классы для API responses (Freezed + JsonSerializable)
3. Repository implementations с `@modularityExportEnv`
4. DI configuration с ModularityInjectableBridge

---

## Task 2.1: API Configuration

### File: `packages/core/faucet_data/lib/src/api/api_config.dart`

```dart
import 'package:dio_http_client/dio_http_client.dart';

/// API configuration for faucet backend.
///
/// Wraps [DioHttpClientConfig] with faucet-specific defaults.
class FaucetApiConfig {
  final Uri baseUrl;
  final Duration connectTimeout;
  final Duration receiveTimeout;
  final String? adminToken;
  final bool enableLogging;

  const FaucetApiConfig({
    required this.baseUrl,
    this.connectTimeout = const Duration(seconds: 30),
    this.receiveTimeout = const Duration(seconds: 30),
    this.adminToken,
    this.enableLogging = true,
  });

  /// Default development configuration.
  factory FaucetApiConfig.development() {
    return FaucetApiConfig(
      baseUrl: Uri.parse('http://localhost:8080'),
      enableLogging: true,
    );
  }

  /// Default production configuration.
  factory FaucetApiConfig.production() {
    return FaucetApiConfig(
      baseUrl: Uri.parse('https://faucet.qaspa.org'),
      enableLogging: false,
    );
  }

  /// Convert to [DioHttpClientConfig].
  DioHttpClientConfig toDioConfig() {
    return DioHttpClientConfig(
      baseUrl: baseUrl,
      connectTimeout: connectTimeout,
      receiveTimeout: receiveTimeout,
      retryPolicy: ExponentialBackoffPolicy(
        maxAttempts: 3,
        initialDelay: const Duration(milliseconds: 500),
      ),
      enableLogging: enableLogging,
    );
  }

  FaucetApiConfig copyWith({
    Uri? baseUrl,
    Duration? connectTimeout,
    Duration? receiveTimeout,
    String? adminToken,
    bool? enableLogging,
  }) {
    return FaucetApiConfig(
      baseUrl: baseUrl ?? this.baseUrl,
      connectTimeout: connectTimeout ?? this.connectTimeout,
      receiveTimeout: receiveTimeout ?? this.receiveTimeout,
      adminToken: adminToken ?? this.adminToken,
      enableLogging: enableLogging ?? this.enableLogging,
    );
  }
}
```

---

## Task 2.2: Typed HTTP Client Setup

### File: `packages/core/faucet_data/lib/src/api/faucet_api_client.dart`

Используем `DioHttpClient` из custom http_client package с:
- Typed `HttpRequest` / `HttpResponse<T>`
- Typed `HttpBody` (json, form, multipart)
- `HttpError` с детальными типами ошибок
- Built-in retry с `ExponentialBackoffPolicy`
- Built-in logging (без custom interceptors!)

```dart
import 'package:abstract_http_client/abstract_http_client.dart';
import 'package:dio_http_client/dio_http_client.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

import 'api_config.dart';

/// Typed API client for faucet backend using DioHttpClient.
///
/// Features:
/// - Typed requests/responses
/// - Automatic retry with exponential backoff
/// - Built-in logging
/// - Structured error handling via [HttpError]
///
/// NOTE: Uses @preResolve for async initialization.
/// Injectable will await create() before providing the instance.
@preResolve
@lazySingleton
class FaucetApiClient {
  final DioHttpClient _client;
  final FaucetApiConfig _config;

  FaucetApiClient._(this._client, this._config);

  /// Async factory for Injectable.
  ///
  /// @preResolve tells Injectable to await this factory before
  /// making the instance available for injection.
  @factoryMethod
  static Future<FaucetApiClient> create({
    required FaucetApiConfig config,
  }) async {
    final client = DioHttpClient(config: config.toDioConfig());
    await client.initialize();
    return FaucetApiClient._(client, config);
  }

  /// Admin token for authorized requests.
  String? get adminToken => _config.adminToken;

  // ============================================================
  // PUBLIC ENDPOINTS
  // ============================================================

  /// Submit claim request.
  Future<HttpResponse<Map<String, dynamic>>> submitClaim({
    required NetworkId network,
    required String address,
    required String captchaToken,
    String? idempotencyKey,
  }) {
    return _client.post<Map<String, dynamic>>(
      '/api/v1/${network.toApiString()}/claim',
      body: HttpBody.json({
        'address': address,
        'captcha_token': captchaToken,
        if (idempotencyKey != null) 'idempotency_key': idempotencyKey,
      }),
      decoder: (data) => data as Map<String, dynamic>,
    );
  }

  /// Get claim history for address.
  Future<HttpResponse<List<Map<String, dynamic>>>> getClaimHistory({
    required NetworkId network,
    required String address,
  }) {
    return _client.get<List<Map<String, dynamic>>>(
      '/api/v1/${network.toApiString()}/claim/$address/history',
      decoder: (data) => (data as List).cast<Map<String, dynamic>>(),
    );
  }

  /// Get network status.
  Future<HttpResponse<Map<String, dynamic>>> getNetworkStatus(
    NetworkId network,
  ) {
    return _client.get<Map<String, dynamic>>(
      '/api/v1/${network.toApiString()}/status',
      decoder: (data) => data as Map<String, dynamic>,
    );
  }

  // ============================================================
  // ADMIN ENDPOINTS (require Bearer token)
  // ============================================================

  Map<String, String> get _adminHeaders => {
        if (adminToken != null) 'Authorization': 'Bearer $adminToken',
      };

  /// Reset IP rate limit (admin).
  Future<HttpResponse<void>> resetIpRateLimit({
    required NetworkId network,
    required String ip,
  }) {
    return _client.post<void>(
      '/admin/${network.toApiString()}/rate-limits/ip/$ip/reset',
      headers: _adminHeaders,
      decoder: (_) {},
    );
  }

  /// Reset address rate limit (admin).
  Future<HttpResponse<void>> resetAddressRateLimit({
    required NetworkId network,
    required String address,
  }) {
    return _client.post<void>(
      '/admin/${network.toApiString()}/rate-limits/address/$address/reset',
      headers: _adminHeaders,
      decoder: (_) {},
    );
  }

  /// Get rate limit info (admin).
  Future<HttpResponse<Map<String, dynamic>>> getRateLimitInfo(String key) {
    return _client.get<Map<String, dynamic>>(
      '/admin/rate-limits/$key',
      headers: _adminHeaders,
      decoder: (data) => data as Map<String, dynamic>,
    );
  }

  /// Get whitelist (admin).
  Future<HttpResponse<List<Map<String, dynamic>>>> getWhitelist() {
    return _client.get<List<Map<String, dynamic>>>(
      '/admin/whitelist',
      headers: _adminHeaders,
      decoder: (data) => (data as List).cast<Map<String, dynamic>>(),
    );
  }

  /// Add to whitelist (admin).
  Future<HttpResponse<void>> addToWhitelist({
    required String value,
    required String type,
    String? reason,
    int? expiresInHours,
  }) {
    return _client.post<void>(
      '/admin/whitelist',
      headers: _adminHeaders,
      body: HttpBody.json({
        'value': value,
        'type': type,
        if (reason != null) 'reason': reason,
        if (expiresInHours != null) 'expires_in_hours': expiresInHours,
      }),
      decoder: (_) {},
    );
  }

  /// Remove from whitelist (admin).
  Future<HttpResponse<void>> removeFromWhitelist(String key) {
    return _client.delete<void>(
      '/admin/whitelist/$key',
      headers: _adminHeaders,
      decoder: (_) {},
    );
  }

  /// Get stats (admin).
  Future<HttpResponse<Map<String, dynamic>>> getStats() {
    return _client.get<Map<String, dynamic>>(
      '/admin/stats',
      headers: _adminHeaders,
      decoder: (data) => data as Map<String, dynamic>,
    );
  }

  /// Get stats by period (admin).
  Future<HttpResponse<Map<String, dynamic>>> getStatsByPeriod(String period) {
    return _client.get<Map<String, dynamic>>(
      '/admin/stats/claims',
      headers: _adminHeaders,
      queryParameters: {'period': period},
      decoder: (data) => data as Map<String, dynamic>,
    );
  }

  /// Clear cache (admin).
  Future<HttpResponse<void>> clearCache(String cacheType) {
    return _client.post<void>(
      '/admin/cache/clear',
      headers: _adminHeaders,
      body: HttpBody.json({'cache_type': cacheType}),
      decoder: (_) {},
    );
  }

  /// Dispose client resources.
  @disposeMethod
  void dispose() {
    _client.dispose();
  }
}
```

### Key differences from raw Dio:

| Aspect | Raw Dio | DioHttpClient |
|--------|---------|---------------|
| Request/Response | `Response<dynamic>` | `HttpResponse<T>` (typed!) |
| Body | `data: Map` | `HttpBody.json(Map)` |
| Errors | `DioException` | `HttpError` with typed variants |
| Retry | Manual interceptor | Built-in `ExponentialBackoffPolicy` |
| Logging | Custom `LoggingInterceptor` | Built-in `enableLogging: true` |

---

## Task 2.3: Error Mapper (HttpError → FaucetException)

`DioHttpClient` уже обрабатывает HTTP ошибки через типизированный `HttpError`.
Нам нужен только маппер для преобразования `HttpError` в domain exceptions.

### File: `packages/core/faucet_data/lib/src/api/error_mapper.dart`

```dart
import 'package:abstract_http_client/abstract_http_client.dart';
import 'package:faucet_domain/faucet_domain.dart';

/// Maps [HttpError] to domain [FaucetException].
///
/// DioHttpClient throws typed [HttpError] variants:
/// - [HttpError.network] - connection issues
/// - [HttpError.timeout] - timeout
/// - [HttpError.badRequest] - 400
/// - [HttpError.unauthorized] - 401
/// - [HttpError.notFound] - 404
/// - [HttpError.serverError] - 500+
/// - [HttpError.unknown] - other
class FaucetErrorMapper {
  const FaucetErrorMapper();

  /// Maps HttpError to FaucetException.
  FaucetException map(HttpError error) {
    return error.when(
      network: (message) => NetworkException(message ?? 'Connection failed'),
      timeout: (message) => const NetworkException('Request timed out'),
      cancelled: (message) => const NetworkException('Request cancelled'),
      badRequest: (statusCode, message, body) => _mapBadRequest(body, message),
      unauthorized: (statusCode, message, body) => AuthenticationException(message),
      forbidden: (statusCode, message, body) => AuthenticationException('Access denied'),
      notFound: (statusCode, message, body) => const UnknownException('Resource not found'),
      conflict: (statusCode, message, body) => ValidationException(message ?? 'Conflict'),
      tooManyRequests: (statusCode, message, body, retryAfter) => RateLimitException(
        retryAfter: retryAfter != null
            ? Duration(seconds: int.tryParse(retryAfter) ?? 60)
            : null,
      ),
      serverError: (statusCode, message, body) => _mapServerError(statusCode, body, message),
      unknown: (message, originalError) => UnknownException(message),
    );
  }

  FaucetException _mapBadRequest(dynamic body, String? fallbackMessage) {
    final data = body is Map<String, dynamic> ? body : null;
    final code = data?['code'] as String?;
    final message = data?['message'] as String? ?? fallbackMessage;

    switch (code) {
      case 'INVALID_ADDRESS':
        return InvalidAddressException(message ?? 'Invalid address');
      case 'CAPTCHA_FAILED':
        return CaptchaException(message);
      case 'NETWORK_MISMATCH':
        return NetworkMismatchException('', message ?? 'Network mismatch');
      default:
        return ValidationException(message ?? 'Bad request', code: code ?? 'VALIDATION_ERROR');
    }
  }

  FaucetException _mapServerError(int statusCode, dynamic body, String? fallbackMessage) {
    final data = body is Map<String, dynamic> ? body : null;
    final code = data?['code'] as String?;
    final message = data?['message'] as String? ?? fallbackMessage;

    if (statusCode == 503) {
      if (code == 'INSUFFICIENT_FUNDS') {
        return const InsufficientFundsException();
      }
      return ServiceUnavailableException(message);
    }

    return UnknownException(message);
  }
}
```

> **Note:** Interceptors для logging и auth не нужны - DioHttpClient имеет:
> - `enableLogging: true` для логирования
> - Мы передаём `headers: _adminHeaders` напрямую в запросы

---

## Task 2.4: DTOs for API Responses

### File: `packages/core/faucet_data/lib/src/dto/claim_response_dto.dart`

```dart
import 'package:freezed_annotation/freezed_annotation.dart';

part 'claim_response_dto.freezed.dart';
part 'claim_response_dto.g.dart';

/// DTO for claim API response.
@freezed
sealed class ClaimResponseDto with _$ClaimResponseDto {
  const factory ClaimResponseDto({
    @JsonKey(name: 'claim_id') required String claimId,
    @JsonKey(name: 'transaction_id') String? transactionId,
    required int amount,
    @JsonKey(name: 'amount_formatted') required String amountFormatted,
    required String status,
    String? message,
  }) = _ClaimResponseDto;

  factory ClaimResponseDto.fromJson(Map<String, dynamic> json) =>
      _$ClaimResponseDtoFromJson(json);
}
```

### File: `packages/core/faucet_data/lib/src/dto/claim_history_dto.dart`

```dart
import 'package:freezed_annotation/freezed_annotation.dart';

part 'claim_history_dto.freezed.dart';
part 'claim_history_dto.g.dart';

/// DTO for claim history item.
@freezed
sealed class ClaimHistoryDto with _$ClaimHistoryDto {
  const factory ClaimHistoryDto({
    @JsonKey(name: 'claim_id') required String claimId,
    @JsonKey(name: 'transaction_id') String? transactionId,
    required int amount,
    @JsonKey(name: 'amount_formatted') required String amountFormatted,
    required String status,
    @JsonKey(name: 'created_at') required String createdAt,
  }) = _ClaimHistoryDto;

  factory ClaimHistoryDto.fromJson(Map<String, dynamic> json) =>
      _$ClaimHistoryDtoFromJson(json);
}
```

### File: `packages/core/faucet_data/lib/src/dto/network_status_dto.dart`

```dart
import 'package:freezed_annotation/freezed_annotation.dart';

part 'network_status_dto.freezed.dart';
part 'network_status_dto.g.dart';

/// DTO for network status response.
@freezed
sealed class NetworkStatusDto with _$NetworkStatusDto {
  const factory NetworkStatusDto({
    required String network,
    required bool enabled,
    required int balance,
    @JsonKey(name: 'balance_formatted') required String balanceFormatted,
    @JsonKey(name: 'payout_amount') required int payoutAmount,
    @JsonKey(name: 'payout_amount_formatted') required String payoutAmountFormatted,
    @JsonKey(name: 'is_synced') required bool isSynced,
    @JsonKey(name: 'is_operational') required bool isOperational,
  }) = _NetworkStatusDto;

  factory NetworkStatusDto.fromJson(Map<String, dynamic> json) =>
      _$NetworkStatusDtoFromJson(json);
}
```

### File: `packages/core/faucet_data/lib/src/dto/faucet_stats_dto.dart`

```dart
import 'package:freezed_annotation/freezed_annotation.dart';

part 'faucet_stats_dto.freezed.dart';
part 'faucet_stats_dto.g.dart';

/// DTO for faucet statistics.
@freezed
sealed class FaucetStatsDto with _$FaucetStatsDto {
  const factory FaucetStatsDto({
    @JsonKey(name: 'total_claims') required int totalClaims,
    @JsonKey(name: 'total_amount_kas') required String totalAmountKas,
    @JsonKey(name: 'unique_addresses') required int uniqueAddresses,
    @JsonKey(name: 'claims_last_24h') required int claimsLast24h,
    @JsonKey(name: 'amount_last_24h_kas') required String amountLast24hKas,
    @JsonKey(name: 'pending_claims') required int pendingClaims,
    @JsonKey(name: 'failed_claims') required int failedClaims,
  }) = _FaucetStatsDto;

  factory FaucetStatsDto.fromJson(Map<String, dynamic> json) =>
      _$FaucetStatsDtoFromJson(json);
}
```

---

## Task 2.5: DTO Mappers

### File: `packages/core/faucet_data/lib/src/dto/mappers/claim_mapper.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';

import '../claim_history_dto.dart';
import '../claim_response_dto.dart';

/// Maps claim DTOs to domain entities.
class ClaimMapper {
  /// Maps ClaimResponseDto to Claim entity.
  static Claim fromResponse(
    ClaimResponseDto dto,
    WalletAddress address,
    NetworkId network,
  ) {
    return Claim(
      id: ClaimId.fromString(dto.claimId),
      walletAddress: address,
      amount: Amount.fromSompiInt(dto.amount),
      network: network,
      status: ClaimStatus.fromApiString(dto.status),
      transactionId: dto.transactionId != null
          ? TransactionId.fromString(dto.transactionId!)
          : null,
      createdAt: DateTime.now(),
      completedAt: dto.status == 'completed' ? DateTime.now() : null,
    );
  }

  /// Maps ClaimHistoryDto to Claim entity.
  static Claim fromHistory(
    ClaimHistoryDto dto,
    WalletAddress address,
    NetworkId network,
  ) {
    return Claim(
      id: ClaimId.fromString(dto.claimId),
      walletAddress: address,
      amount: Amount.fromSompiInt(dto.amount),
      network: network,
      status: ClaimStatus.fromApiString(dto.status),
      transactionId: dto.transactionId != null
          ? TransactionId.fromString(dto.transactionId!)
          : null,
      createdAt: DateTime.parse(dto.createdAt),
      completedAt: dto.status == 'completed'
          ? DateTime.parse(dto.createdAt)
          : null,
    );
  }
}
```

### File: `packages/core/faucet_data/lib/src/dto/mappers/status_mapper.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';

import '../network_status_dto.dart';

/// Maps status DTOs to domain entities.
class StatusMapper {
  static NetworkStatus fromDto(NetworkStatusDto dto) {
    return NetworkStatus(
      network: NetworkId.fromApiString(dto.network),
      enabled: dto.enabled,
      balance: Amount.fromSompiInt(dto.balance),
      payoutAmount: Amount.fromSompiInt(dto.payoutAmount),
      isSynced: dto.isSynced,
      isOperational: dto.isOperational,
    );
  }
}
```

### File: `packages/core/faucet_data/lib/src/dto/mappers/stats_mapper.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';

import '../faucet_stats_dto.dart';

/// Maps stats DTOs to domain entities.
class StatsMapper {
  static FaucetStats fromDto(FaucetStatsDto dto) {
    return FaucetStats(
      totalClaims: dto.totalClaims,
      totalAmount: Amount.fromKas(dto.totalAmountKas),
      uniqueAddresses: dto.uniqueAddresses,
      claimsLast24h: dto.claimsLast24h,
      amountLast24h: Amount.fromKas(dto.amountLast24hKas),
      pendingClaims: dto.pendingClaims,
      failedClaims: dto.failedClaims,
    );
  }
}
```

---

## Task 2.6: Repository Implementations

Репозитории используют:
- `@modularityExportEnv` - для экспорта через Modularity
- `FaucetErrorMapper` - для маппинга `HttpError` в domain exceptions
- Typed `HttpResponse<T>` от DioHttpClient

### File: `packages/core/faucet_data/lib/src/repositories/claim_repository_impl.dart`

```dart
import 'package:abstract_http_client/abstract_http_client.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';
import 'package:modularity_injectable/modularity_injectable.dart';

import '../api/error_mapper.dart';
import '../api/faucet_api_client.dart';
import '../dto/claim_history_dto.dart';
import '../dto/claim_response_dto.dart';
import '../dto/mappers/claim_mapper.dart';

/// Implementation of ClaimRepository using FaucetApiClient.
///
/// Uses [FaucetErrorMapper] to convert [HttpError] to domain exceptions.
/// Decorated with [@modularityExportEnv] for DI export through Modularity.
@modularityExportEnv
@LazySingleton(as: ClaimRepository)
class ClaimRepositoryImpl implements ClaimRepository {
  final FaucetApiClient _apiClient;
  final FaucetErrorMapper _errorMapper;

  ClaimRepositoryImpl(this._apiClient) : _errorMapper = const FaucetErrorMapper();

  @override
  Future<Claim> submitClaim({
    required NetworkId network,
    required WalletAddress address,
    required String captchaToken,
    String? idempotencyKey,
  }) async {
    try {
      final response = await _apiClient.submitClaim(
        network: network,
        address: address.value,
        captchaToken: captchaToken,
        idempotencyKey: idempotencyKey,
      );

      final dto = ClaimResponseDto.fromJson(response.data);
      return ClaimMapper.fromResponse(dto, address, network);
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Future<List<Claim>> getClaimHistory({
    required NetworkId network,
    required WalletAddress address,
    int limit = 20,
  }) async {
    try {
      final response = await _apiClient.getClaimHistory(
        network: network,
        address: address.value,
      );

      return response.data
          .map((json) => ClaimHistoryDto.fromJson(json))
          .map((dto) => ClaimMapper.fromHistory(dto, address, network))
          .take(limit)
          .toList();
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Future<Claim?> getClaimById({
    required NetworkId network,
    required String claimId,
  }) async {
    // Note: Backend doesn't have dedicated endpoint for single claim
    return null;
  }
}
```

### File: `packages/core/faucet_data/lib/src/repositories/status_repository_impl.dart`

```dart
import 'dart:async';

import 'package:abstract_http_client/abstract_http_client.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';
import 'package:modularity_injectable/modularity_injectable.dart';

import '../api/error_mapper.dart';
import '../api/faucet_api_client.dart';
import '../dto/mappers/status_mapper.dart';
import '../dto/network_status_dto.dart';

/// Implementation of StatusRepository using FaucetApiClient.
@modularityExportEnv
@LazySingleton(as: StatusRepository)
class StatusRepositoryImpl implements StatusRepository {
  final FaucetApiClient _apiClient;
  final FaucetErrorMapper _errorMapper;
  final Map<NetworkId, StreamController<NetworkStatus>> _statusControllers = {};
  final Map<NetworkId, Timer?> _pollingTimers = {};

  static const _pollingInterval = Duration(seconds: 30);

  StatusRepositoryImpl(this._apiClient) : _errorMapper = const FaucetErrorMapper();

  @override
  Future<NetworkStatus> getStatus(NetworkId network) async {
    try {
      final response = await _apiClient.getNetworkStatus(network);
      final dto = NetworkStatusDto.fromJson(response.data);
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

  @disposeMethod
  void dispose() {
    for (final controller in _statusControllers.values) {
      controller.close();
    }
    for (final timer in _pollingTimers.values) {
      timer?.cancel();
    }
  }
}
```

### File: `packages/core/faucet_data/lib/src/repositories/admin_repository_impl.dart`

```dart
import 'package:abstract_http_client/abstract_http_client.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';
import 'package:modularity_injectable/modularity_injectable.dart';

import '../api/error_mapper.dart';
import '../api/faucet_api_client.dart';
import '../dto/faucet_stats_dto.dart';

/// Implementation of AdminRepository using FaucetApiClient.
@modularityExportEnv
@LazySingleton(as: AdminRepository)
class AdminRepositoryImpl implements AdminRepository {
  final FaucetApiClient _apiClient;
  final FaucetErrorMapper _errorMapper;

  AdminRepositoryImpl(this._apiClient) : _errorMapper = const FaucetErrorMapper();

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
      return RateLimitInfo.fromJson(response.data);
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Future<List<WhitelistEntry>> getWhitelist() async {
    try {
      final response = await _apiClient.getWhitelist();
      return response.data.map((json) => WhitelistEntry.fromJson(json)).toList();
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
      final dto = FaucetStatsDto.fromJson(response.data);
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
      final dto = FaucetStatsDto.fromJson(response.data);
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
```

---

## Task 2.7: DI Configuration с ModularityInjectableBridge

### File: `packages/core/faucet_data/lib/di/faucet_data_injectable.dart`

```dart
import 'package:get_it/get_it.dart';
import 'package:injectable/injectable.dart';

import 'faucet_data_injectable.config.dart';

/// Configure faucet_data internal dependencies.
///
/// This function is called by [ModularityInjectableBridge.configureInternal]
/// inside Module's [binds] method.
@InjectableInit(asExtension: false)
GetIt configureFaucetDataDependencies(
  GetIt getIt, {
  String? environment,
  EnvironmentFilter? environmentFilter,
}) =>
    init(getIt, environment: environment, environmentFilter: environmentFilter);
```

### File: `packages/core/faucet_data/lib/di/api_config_module.dart`

```dart
import 'package:injectable/injectable.dart';

import '../src/api/api_config.dart';

/// Module for providing FaucetApiConfig based on environment.
@module
abstract class ApiConfigModule {
  @dev
  @lazySingleton
  FaucetApiConfig developmentConfig() => FaucetApiConfig.development();

  @prod
  @lazySingleton
  FaucetApiConfig productionConfig() => FaucetApiConfig.production();
}
```

### Understanding @modularityExportEnv and ModularityInjectableBridge

Интеграция Injectable + Modularity работает через:

1. **`@modularityExportEnv`** - decorator на repository implementations
   - Помечает классы для экспорта через Modularity
   - Injectable генерирует их регистрацию в `.config.dart`

2. **`ModularityInjectableBridge.configureInternal()`** - регистрация внутренних зависимостей
   - Вызывается в `binds()` метода Module
   - Регистрирует зависимости только внутри текущего модуля

3. **`ModularityInjectableBridge.configureExports()`** - экспорт зависимостей
   - Вызывается в `exports()` метода Module
   - Делает зависимости доступными для других модулей

### Example: FaucetDataModule Usage (in apps/web)

```dart
import 'package:faucet_data/faucet_data.dart';
import 'package:modularity_core/modularity_core.dart';
import 'package:modularity_injectable/modularity_injectable.dart';

/// Module that provides faucet data layer dependencies.
class FaucetDataModule extends Module {
  @override
  List<Type> get expects => [];

  @override
  void binds(Binder i) {
    // Register internal dependencies (ApiClient, config, etc.)
    ModularityInjectableBridge.configureInternal(
      i,
      configureFaucetDataDependencies,
    );
  }

  @override
  void exports(Binder i) {
    // Export repositories for other modules
    // (Classes marked with @modularityExportEnv)
    ModularityInjectableBridge.configureExports(
      i,
      configureFaucetDataDependencies,
    );
  }
}
```

### Diagram: DI Flow with ModularityInjectableBridge

```
┌─────────────────────────────────────────────────────────────────┐
│                        Injectable                                │
│   @modularityExportEnv + @LazySingleton(as: ClaimRepository)    │
│                            ↓                                     │
│   Generates: faucet_data_injectable.config.dart                 │
└─────────────────────────────────────────────────────────────────┘
                             ↓
┌─────────────────────────────────────────────────────────────────┐
│                    ModularityInjectableBridge                    │
│                                                                  │
│   binds():                                                       │
│     ModularityInjectableBridge.configureInternal(i, fn)         │
│       → Registers FaucetApiClient, FaucetApiConfig (internal)   │
│                                                                  │
│   exports():                                                     │
│     ModularityInjectableBridge.configureExports(i, fn)          │
│       → Exports ClaimRepository, StatusRepository, etc.         │
│         (only @modularityExportEnv decorated classes)           │
└─────────────────────────────────────────────────────────────────┘
                             ↓
┌─────────────────────────────────────────────────────────────────┐
│                    Feature Module (claim_domain)                 │
│                                                                  │
│   expects: [ClaimRepository]  ← Gets from FaucetDataModule      │
│                                                                  │
│   Can now use ClaimRepository in use cases                      │
└─────────────────────────────────────────────────────────────────┘
```

---

## Task 2.8: Public Exports

### File: `packages/core/faucet_data/lib/faucet_data.dart`

```dart
library faucet_data;

// DI
export 'di/faucet_data_injectable.dart';

// API
export 'src/api/api_config.dart';
export 'src/api/error_mapper.dart';
export 'src/api/faucet_api_client.dart';

// DTOs (if needed externally for tests)
export 'src/dto/claim_history_dto.dart';
export 'src/dto/claim_response_dto.dart';
export 'src/dto/faucet_stats_dto.dart';
export 'src/dto/network_status_dto.dart';

// Repositories (implementations are auto-registered via injectable)
export 'src/repositories/admin_repository_impl.dart';
export 'src/repositories/claim_repository_impl.dart';
export 'src/repositories/status_repository_impl.dart';
```

---

## Verification Checklist

- [ ] HTTP client dependencies added:
  - [ ] `dio_http_client` path dependency
  - [ ] `abstract_http_client` path dependency
- [ ] API layer implemented:
  - [ ] `FaucetApiConfig` with `toDioConfig()`
  - [ ] `FaucetApiClient` using `DioHttpClient`
  - [ ] `FaucetErrorMapper` (HttpError → FaucetException)
- [ ] DTOs implemented (Freezed + JsonSerializable):
  - [ ] `ClaimResponseDto`
  - [ ] `ClaimHistoryDto`
  - [ ] `NetworkStatusDto`
  - [ ] `FaucetStatsDto`
- [ ] DTO Mappers implemented
- [ ] Repository implementations with `@modularityExportEnv`:
  - [ ] `ClaimRepositoryImpl`
  - [ ] `StatusRepositoryImpl`
  - [ ] `AdminRepositoryImpl`
- [ ] DI configured:
  - [ ] `configureFaucetDataDependencies` function
  - [ ] `ApiConfigModule` for environment-based config
  - [ ] Documentation for `ModularityInjectableBridge` usage
- [ ] Code generation:
  - [ ] `melos run build:runner` generates code
  - [ ] No compilation errors
- [ ] Unit tests for error mapper

---

## Summary: Key Changes from Raw Dio

| Component | Before (Raw Dio) | After (DioHttpClient) |
|-----------|-----------------|----------------------|
| Client | `Dio` | `DioHttpClient` |
| Config | `ApiConfig` | `FaucetApiConfig.toDioConfig()` |
| Request Body | `data: Map` | `HttpBody.json(Map)` |
| Response | `Response<dynamic>` | `HttpResponse<T>` typed! |
| Errors | `DioException` + custom interceptors | `HttpError` + `FaucetErrorMapper` |
| Retry | Manual `RetryInterceptor` | Built-in `ExponentialBackoffPolicy` |
| Logging | Manual `LoggingInterceptor` | Built-in `enableLogging: true` |
| Auth | Manual `AuthInterceptor` | Direct `headers:` parameter |

---

## Next Iteration

После успешного завершения итерации 2, переходим к **Iteration 3: Design System**
где интегрируем design system из wallet.
