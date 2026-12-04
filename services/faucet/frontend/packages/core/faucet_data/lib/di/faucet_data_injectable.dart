import 'package:get_it/get_it.dart';
import 'package:injectable/injectable.dart';

import 'package:faucet_data/di/faucet_data_injectable.config.dart';

/// Configure faucet_data internal dependencies.
///
/// This function is called to register all dependencies in the data layer.
/// Uses Injectable for automatic registration generation.
@InjectableInit(asExtension: false)
GetIt configureFaucetDataDependencies(
  GetIt getIt, {
  String? environment,
  EnvironmentFilter? environmentFilter,
}) =>
    init(getIt, environment: environment, environmentFilter: environmentFilter);
