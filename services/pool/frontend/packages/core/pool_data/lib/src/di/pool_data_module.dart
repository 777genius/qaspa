import 'package:dio_http_client/dio_http_client.dart';
import 'package:injectable/injectable.dart';

/// Pool configuration
class PoolConfig {
  final String poolUrl;

  const PoolConfig({
    required this.poolUrl,
  });
}

/// DI module for pool data layer
@module
abstract class PoolDataModule {
  @lazySingleton
  DioHttpClient httpClient(PoolConfig config) {
    return DioHttpClient(
      config: DioHttpClientConfig(
        baseUrl: Uri.parse(config.poolUrl),
        connectTimeout: const Duration(seconds: 10),
        receiveTimeout: const Duration(seconds: 30),
        enableLogging: true,
        retryPolicy: ExponentialBackoffPolicy(
          maxAttempts: 3,
          initialDelay: const Duration(milliseconds: 500),
        ),
      ),
    );
  }
}
