import 'package:mobx/mobx.dart';
import 'package:injectable/injectable.dart';
import 'package:shared_preferences/shared_preferences.dart';

part 'settings_store.g.dart';

@lazySingleton
class SettingsStore = _SettingsStoreBase with _$SettingsStore;

abstract class _SettingsStoreBase with Store {
  static const _poolUrlKey = 'pool_url';
  static const _refreshIntervalKey = 'refresh_interval';
  static const _defaultPoolUrl = 'http://localhost:9300';
  static const _defaultRefreshInterval = 30;

  SharedPreferences? _prefs;

  @observable
  String poolUrl = _defaultPoolUrl;

  @observable
  int refreshIntervalSeconds = _defaultRefreshInterval;

  @observable
  bool isLoading = false;

  @action
  Future<void> loadSettings() async {
    isLoading = true;
    try {
      _prefs = await SharedPreferences.getInstance();
      poolUrl = _prefs?.getString(_poolUrlKey) ?? _defaultPoolUrl;
      refreshIntervalSeconds =
          _prefs?.getInt(_refreshIntervalKey) ?? _defaultRefreshInterval;
    } finally {
      isLoading = false;
    }
  }

  @action
  Future<void> setPoolUrl(String url) async {
    poolUrl = url;
    await _prefs?.setString(_poolUrlKey, url);
  }

  @action
  Future<void> setRefreshInterval(int seconds) async {
    refreshIntervalSeconds = seconds;
    await _prefs?.setInt(_refreshIntervalKey, seconds);
  }

  @action
  Future<void> resetToDefaults() async {
    await setPoolUrl(_defaultPoolUrl);
    await setRefreshInterval(_defaultRefreshInterval);
  }
}
