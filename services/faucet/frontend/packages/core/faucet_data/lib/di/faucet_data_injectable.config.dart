// dart format width=80
// GENERATED CODE - DO NOT MODIFY BY HAND

// **************************************************************************
// InjectableConfigGenerator
// **************************************************************************

// ignore_for_file: type=lint
// coverage:ignore-file

// ignore_for_file: no_leading_underscores_for_library_prefixes
import 'package:faucet_data/di/api_config_module.dart' as _i558;
import 'package:faucet_data/src/api/api_config.dart' as _i909;
import 'package:faucet_data/src/api/faucet_api_client.dart' as _i477;
import 'package:faucet_data/src/repositories/admin_repository_impl.dart'
    as _i878;
import 'package:faucet_data/src/repositories/claim_repository_impl.dart'
    as _i128;
import 'package:faucet_data/src/repositories/status_repository_impl.dart'
    as _i460;
import 'package:faucet_domain/faucet_domain.dart' as _i112;
import 'package:get_it/get_it.dart' as _i174;
import 'package:injectable/injectable.dart' as _i526;

const String _dev = 'dev';
const String _prod = 'prod';

// initializes the registration of main-scope dependencies inside of GetIt
_i174.GetIt init(
  _i174.GetIt getIt, {
  String? environment,
  _i526.EnvironmentFilter? environmentFilter,
}) {
  final gh = _i526.GetItHelper(getIt, environment, environmentFilter);
  final apiConfigModule = _$ApiConfigModule();
  gh.lazySingleton<_i909.FaucetApiConfig>(
    () => apiConfigModule.developmentConfig(),
    registerFor: {_dev},
  );
  gh.lazySingleton<_i909.FaucetApiConfig>(
    () => apiConfigModule.productionConfig(),
    registerFor: {_prod},
  );
  gh.lazySingleton<_i477.FaucetApiClient>(
    () => _i477.FaucetApiClient(gh<_i909.FaucetApiConfig>()),
    dispose: (i) => i.dispose(),
  );
  gh.lazySingleton<_i112.AdminRepository>(
    () => _i878.AdminRepositoryImpl(gh<_i477.FaucetApiClient>()),
  );
  gh.lazySingleton<_i112.StatusRepository>(
    () => _i460.StatusRepositoryImpl(gh<_i477.FaucetApiClient>()),
  );
  gh.lazySingleton<_i112.ClaimRepository>(
    () => _i128.ClaimRepositoryImpl(gh<_i477.FaucetApiClient>()),
  );
  return getIt;
}

class _$ApiConfigModule extends _i558.ApiConfigModule {}
