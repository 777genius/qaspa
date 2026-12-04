// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'miner_detail_store.dart';

// **************************************************************************
// StoreGenerator
// **************************************************************************

// ignore_for_file: non_constant_identifier_names, unnecessary_brace_in_string_interps, unnecessary_lambdas, prefer_expression_function_bodies, lines_longer_than_80_chars, avoid_as, avoid_annotating_with_dynamic, no_leading_underscores_for_local_identifiers

mixin _$MinerDetailStore on _MinerDetailStoreBase, Store {
  Computed<bool>? _$hasMinerComputed;

  @override
  bool get hasMiner => (_$hasMinerComputed ??= Computed<bool>(
    () => super.hasMiner,
    name: '_MinerDetailStoreBase.hasMiner',
  )).value;

  late final _$currentAddressAtom = Atom(
    name: '_MinerDetailStoreBase.currentAddress',
    context: context,
  );

  @override
  String? get currentAddress {
    _$currentAddressAtom.reportRead();
    return super.currentAddress;
  }

  @override
  set currentAddress(String? value) {
    _$currentAddressAtom.reportWrite(value, super.currentAddress, () {
      super.currentAddress = value;
    });
  }

  late final _$minerDetailAtom = Atom(
    name: '_MinerDetailStoreBase.minerDetail',
    context: context,
  );

  @override
  MinerDetail? get minerDetail {
    _$minerDetailAtom.reportRead();
    return super.minerDetail;
  }

  @override
  set minerDetail(MinerDetail? value) {
    _$minerDetailAtom.reportWrite(value, super.minerDetail, () {
      super.minerDetail = value;
    });
  }

  late final _$hashrateHistoryAtom = Atom(
    name: '_MinerDetailStoreBase.hashrateHistory',
    context: context,
  );

  @override
  HashrateHistory? get hashrateHistory {
    _$hashrateHistoryAtom.reportRead();
    return super.hashrateHistory;
  }

  @override
  set hashrateHistory(HashrateHistory? value) {
    _$hashrateHistoryAtom.reportWrite(value, super.hashrateHistory, () {
      super.hashrateHistory = value;
    });
  }

  late final _$isLoadingAtom = Atom(
    name: '_MinerDetailStoreBase.isLoading',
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

  late final _$isLoadingHistoryAtom = Atom(
    name: '_MinerDetailStoreBase.isLoadingHistory',
    context: context,
  );

  @override
  bool get isLoadingHistory {
    _$isLoadingHistoryAtom.reportRead();
    return super.isLoadingHistory;
  }

  @override
  set isLoadingHistory(bool value) {
    _$isLoadingHistoryAtom.reportWrite(value, super.isLoadingHistory, () {
      super.isLoadingHistory = value;
    });
  }

  late final _$errorAtom = Atom(
    name: '_MinerDetailStoreBase.error',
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

  late final _$selectedPeriodAtom = Atom(
    name: '_MinerDetailStoreBase.selectedPeriod',
    context: context,
  );

  @override
  String get selectedPeriod {
    _$selectedPeriodAtom.reportRead();
    return super.selectedPeriod;
  }

  @override
  set selectedPeriod(String value) {
    _$selectedPeriodAtom.reportWrite(value, super.selectedPeriod, () {
      super.selectedPeriod = value;
    });
  }

  late final _$selectedTabAtom = Atom(
    name: '_MinerDetailStoreBase.selectedTab',
    context: context,
  );

  @override
  int get selectedTab {
    _$selectedTabAtom.reportRead();
    return super.selectedTab;
  }

  @override
  set selectedTab(int value) {
    _$selectedTabAtom.reportWrite(value, super.selectedTab, () {
      super.selectedTab = value;
    });
  }

  late final _$loadMinerAsyncAction = AsyncAction(
    '_MinerDetailStoreBase.loadMiner',
    context: context,
  );

  @override
  Future<void> loadMiner(String address) {
    return _$loadMinerAsyncAction.run(() => super.loadMiner(address));
  }

  late final _$loadHashrateHistoryAsyncAction = AsyncAction(
    '_MinerDetailStoreBase.loadHashrateHistory',
    context: context,
  );

  @override
  Future<void> loadHashrateHistory(String period) {
    return _$loadHashrateHistoryAsyncAction.run(
      () => super.loadHashrateHistory(period),
    );
  }

  late final _$refreshAsyncAction = AsyncAction(
    '_MinerDetailStoreBase.refresh',
    context: context,
  );

  @override
  Future<void> refresh() {
    return _$refreshAsyncAction.run(() => super.refresh());
  }

  late final _$_MinerDetailStoreBaseActionController = ActionController(
    name: '_MinerDetailStoreBase',
    context: context,
  );

  @override
  void setSelectedTab(int index) {
    final _$actionInfo = _$_MinerDetailStoreBaseActionController.startAction(
      name: '_MinerDetailStoreBase.setSelectedTab',
    );
    try {
      return super.setSelectedTab(index);
    } finally {
      _$_MinerDetailStoreBaseActionController.endAction(_$actionInfo);
    }
  }

  @override
  void clear() {
    final _$actionInfo = _$_MinerDetailStoreBaseActionController.startAction(
      name: '_MinerDetailStoreBase.clear',
    );
    try {
      return super.clear();
    } finally {
      _$_MinerDetailStoreBaseActionController.endAction(_$actionInfo);
    }
  }

  @override
  String toString() {
    return '''
currentAddress: ${currentAddress},
minerDetail: ${minerDetail},
hashrateHistory: ${hashrateHistory},
isLoading: ${isLoading},
isLoadingHistory: ${isLoadingHistory},
error: ${error},
selectedPeriod: ${selectedPeriod},
selectedTab: ${selectedTab},
hasMiner: ${hasMiner}
    ''';
  }
}
