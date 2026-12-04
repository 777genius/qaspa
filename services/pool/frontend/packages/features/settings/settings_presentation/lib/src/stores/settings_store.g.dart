// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'settings_store.dart';

// **************************************************************************
// StoreGenerator
// **************************************************************************

// ignore_for_file: non_constant_identifier_names, unnecessary_brace_in_string_interps, unnecessary_lambdas, prefer_expression_function_bodies, lines_longer_than_80_chars, avoid_as, avoid_annotating_with_dynamic, no_leading_underscores_for_local_identifiers

mixin _$SettingsStore on _SettingsStoreBase, Store {
  late final _$poolUrlAtom = Atom(
    name: '_SettingsStoreBase.poolUrl',
    context: context,
  );

  @override
  String get poolUrl {
    _$poolUrlAtom.reportRead();
    return super.poolUrl;
  }

  @override
  set poolUrl(String value) {
    _$poolUrlAtom.reportWrite(value, super.poolUrl, () {
      super.poolUrl = value;
    });
  }

  late final _$refreshIntervalSecondsAtom = Atom(
    name: '_SettingsStoreBase.refreshIntervalSeconds',
    context: context,
  );

  @override
  int get refreshIntervalSeconds {
    _$refreshIntervalSecondsAtom.reportRead();
    return super.refreshIntervalSeconds;
  }

  @override
  set refreshIntervalSeconds(int value) {
    _$refreshIntervalSecondsAtom.reportWrite(
      value,
      super.refreshIntervalSeconds,
      () {
        super.refreshIntervalSeconds = value;
      },
    );
  }

  late final _$isLoadingAtom = Atom(
    name: '_SettingsStoreBase.isLoading',
    context: context,
  );

  @override
  bool get isLoading {
    _$isLoadingAtom.reportRead();
    return super.isLoading;
  }

  @override
  set isLoading(bool value) {
    _$isLoadingAtom.reportWrite(value, super.isLoading, () {
      super.isLoading = value;
    });
  }

  late final _$loadSettingsAsyncAction = AsyncAction(
    '_SettingsStoreBase.loadSettings',
    context: context,
  );

  @override
  Future<void> loadSettings() {
    return _$loadSettingsAsyncAction.run(() => super.loadSettings());
  }

  late final _$setPoolUrlAsyncAction = AsyncAction(
    '_SettingsStoreBase.setPoolUrl',
    context: context,
  );

  @override
  Future<void> setPoolUrl(String url) {
    return _$setPoolUrlAsyncAction.run(() => super.setPoolUrl(url));
  }

  late final _$setRefreshIntervalAsyncAction = AsyncAction(
    '_SettingsStoreBase.setRefreshInterval',
    context: context,
  );

  @override
  Future<void> setRefreshInterval(int seconds) {
    return _$setRefreshIntervalAsyncAction.run(
      () => super.setRefreshInterval(seconds),
    );
  }

  late final _$resetToDefaultsAsyncAction = AsyncAction(
    '_SettingsStoreBase.resetToDefaults',
    context: context,
  );

  @override
  Future<void> resetToDefaults() {
    return _$resetToDefaultsAsyncAction.run(() => super.resetToDefaults());
  }

  @override
  String toString() {
    return '''
poolUrl: ${poolUrl},
refreshIntervalSeconds: ${refreshIntervalSeconds},
isLoading: ${isLoading}
    ''';
  }
}
