import 'package:dio_http_client/dio_http_client.dart';

/// API configuration for faucet backend.
class FaucetApiConfig {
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
    );
  }

  /// Default production configuration.
  factory FaucetApiConfig.production() {
    return FaucetApiConfig(
      baseUrl: Uri.parse('https://faucet.qaspa.org'),
      enableLogging: false,
    );
  }

  final Uri baseUrl;
  final Duration connectTimeout;
  final Duration receiveTimeout;
  final String? adminToken;
  final bool enableLogging;

  /// Convert to DioHttpClientConfig.
  DioHttpClientConfig toDioConfig() {
    return DioHttpClientConfig(
      baseUrl: baseUrl,
      connectTimeout: connectTimeout,
      receiveTimeout: receiveTimeout,
      retryPolicy: const ExponentialBackoffPolicy(),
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
