import 'package:injectable/injectable.dart';

import 'package:faucet_data/src/api/api_config.dart';

/// Module for providing FaucetApiConfig based on environment.
@module
abstract class ApiConfigModule {
  /// Development configuration.
  @dev
  @lazySingleton
  FaucetApiConfig developmentConfig() => FaucetApiConfig.development();

  /// Production configuration.
  @prod
  @lazySingleton
  FaucetApiConfig productionConfig() => FaucetApiConfig.production();
}
