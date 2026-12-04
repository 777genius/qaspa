import 'package:dio_http_client/dio_http_client.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

import 'package:faucet_data/src/api/api_config.dart';

/// Typed API client for faucet backend using DioHttpClient.
///
/// Features:
/// - Typed requests/responses
/// - Automatic retry with exponential backoff
/// - Built-in logging
/// - Structured error handling via [HttpError]
@lazySingleton
class FaucetApiClient {
  FaucetApiClient(this._config) : _client = DioHttpClient(config: _config.toDioConfig());

  final DioHttpClient _client;
  final FaucetApiConfig _config;
  bool _initialized = false;

  /// Initialize the client. Must be called before making requests.
  Future<void> initialize() async {
    if (_initialized) return;
    await _client.initialize();
    _initialized = true;
  }

  /// Admin token for authorized requests.
  String? get adminToken => _config.adminToken;

  Map<String, String> get _adminHeaders => {
        if (adminToken != null) 'Authorization': 'Bearer $adminToken',
      };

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
  Future<void> dispose() async {
    await _client.dispose();
  }
}
