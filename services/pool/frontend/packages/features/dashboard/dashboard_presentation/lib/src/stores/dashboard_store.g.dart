// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'dashboard_store.dart';

// **************************************************************************
// StoreGenerator
// **************************************************************************

// ignore_for_file: non_constant_identifier_names, unnecessary_brace_in_string_interps, unnecessary_lambdas, prefer_expression_function_bodies, lines_longer_than_80_chars, avoid_as, avoid_annotating_with_dynamic, no_leading_underscores_for_local_identifiers

mixin _$DashboardStore on _DashboardStoreBase, Store {
  Computed<Hashrate>? _$poolHashrateComputed;

  @override
  Hashrate get poolHashrate => (_$poolHashrateComputed ??= Computed<Hashrate>(
    () => super.poolHashrate,
    name: '_DashboardStoreBase.poolHashrate',
  )).value;
  Computed<int>? _$connectedMinersComputed;

  @override
  int get connectedMiners => (_$connectedMinersComputed ??= Computed<int>(
    () => super.connectedMiners,
    name: '_DashboardStoreBase.connectedMiners',
  )).value;
  Computed<int>? _$blocksFoundComputed;

  @override
  int get blocksFound => (_$blocksFoundComputed ??= Computed<int>(
    () => super.blocksFound,
    name: '_DashboardStoreBase.blocksFound',
  )).value;
  Computed<bool>? _$isNodeConnectedComputed;

  @override
  bool get isNodeConnected => (_$isNodeConnectedComputed ??= Computed<bool>(
    () => super.isNodeConnected,
    name: '_DashboardStoreBase.isNodeConnected',
  )).value;

  late final _$statsAtom = Atom(
    name: '_DashboardStoreBase.stats',
    context: context,
  );

  @override
  PoolStats? get stats {
    _$statsAtom.reportRead();
    return super.stats;
  }

  @override
  set stats(PoolStats? value) {
    _$statsAtom.reportWrite(value, super.stats, () {
      super.stats = value;
    });
  }

  late final _$healthAtom = Atom(
    name: '_DashboardStoreBase.health',
    context: context,
  );

  @override
  HealthStatus? get health {
    _$healthAtom.reportRead();
    return super.health;
  }

  @override
  set health(HealthStatus? value) {
    _$healthAtom.reportWrite(value, super.health, () {
      super.health = value;
    });
  }

  late final _$isLoadingAtom = Atom(
    name: '_DashboardStoreBase.isLoading',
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

  late final _$errorAtom = Atom(
    name: '_DashboardStoreBase.error',
    context: context,
  );

  @override
  String? get error {
    _$errorAtom.reportRead();
    return super.error;
  }

  @override
  set error(String? value) {
    _$errorAtom.reportWrite(value, super.error, () {
      super.error = value;
    });
  }

  late final _$loadDataAsyncAction = AsyncAction(
    '_DashboardStoreBase.loadData',
    context: context,
  );

  @override
  Future<void> loadData() {
    return _$loadDataAsyncAction.run(() => super.loadData());
  }

  late final _$_DashboardStoreBaseActionController = ActionController(
    name: '_DashboardStoreBase',
    context: context,
  );

  @override
  Future<void> refresh() {
    final _$actionInfo = _$_DashboardStoreBaseActionController.startAction(
      name: '_DashboardStoreBase.refresh',
    );
    try {
      return super.refresh();
    } finally {
      _$_DashboardStoreBaseActionController.endAction(_$actionInfo);
    }
  }

  @override
  String toString() {
    return '''
stats: ${stats},
health: ${health},
isLoading: ${isLoading},
error: ${error},
poolHashrate: ${poolHashrate},
connectedMiners: ${connectedMiners},
blocksFound: ${blocksFound},
isNodeConnected: ${isNodeConnected}
    ''';
  }
}
