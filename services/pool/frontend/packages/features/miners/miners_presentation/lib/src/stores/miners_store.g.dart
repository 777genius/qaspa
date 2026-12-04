// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'miners_store.dart';

// **************************************************************************
// StoreGenerator
// **************************************************************************

// ignore_for_file: non_constant_identifier_names, unnecessary_brace_in_string_interps, unnecessary_lambdas, prefer_expression_function_bodies, lines_longer_than_80_chars, avoid_as, avoid_annotating_with_dynamic, no_leading_underscores_for_local_identifiers

mixin _$MinersStore on _MinersStoreBase, Store {
  Computed<List<Miner>>? _$filteredMinersComputed;

  @override
  List<Miner> get filteredMiners =>
      (_$filteredMinersComputed ??= Computed<List<Miner>>(
        () => super.filteredMiners,
        name: '_MinersStoreBase.filteredMiners',
      )).value;

  late final _$minersAtom = Atom(
    name: '_MinersStoreBase.miners',
    context: context,
  );

  @override
  ObservableList<Miner> get miners {
    _$minersAtom.reportRead();
    return super.miners;
  }

  @override
  set miners(ObservableList<Miner> value) {
    _$minersAtom.reportWrite(value, super.miners, () {
      super.miners = value;
    });
  }

  late final _$isLoadingAtom = Atom(
    name: '_MinersStoreBase.isLoading',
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
    name: '_MinersStoreBase.error',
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

  late final _$currentPageAtom = Atom(
    name: '_MinersStoreBase.currentPage',
    context: context,
  );

  @override
  int get currentPage {
    _$currentPageAtom.reportRead();
    return super.currentPage;
  }

  @override
  set currentPage(int value) {
    _$currentPageAtom.reportWrite(value, super.currentPage, () {
      super.currentPage = value;
    });
  }

  late final _$totalPagesAtom = Atom(
    name: '_MinersStoreBase.totalPages',
    context: context,
  );

  @override
  int get totalPages {
    _$totalPagesAtom.reportRead();
    return super.totalPages;
  }

  @override
  set totalPages(int value) {
    _$totalPagesAtom.reportWrite(value, super.totalPages, () {
      super.totalPages = value;
    });
  }

  late final _$totalAtom = Atom(
    name: '_MinersStoreBase.total',
    context: context,
  );

  @override
  int get total {
    _$totalAtom.reportRead();
    return super.total;
  }

  @override
  set total(int value) {
    _$totalAtom.reportWrite(value, super.total, () {
      super.total = value;
    });
  }

  late final _$filterAtom = Atom(
    name: '_MinersStoreBase.filter',
    context: context,
  );

  @override
  MinerFilterType get filter {
    _$filterAtom.reportRead();
    return super.filter;
  }

  @override
  set filter(MinerFilterType value) {
    _$filterAtom.reportWrite(value, super.filter, () {
      super.filter = value;
    });
  }

  late final _$sortByAtom = Atom(
    name: '_MinersStoreBase.sortBy',
    context: context,
  );

  @override
  String get sortBy {
    _$sortByAtom.reportRead();
    return super.sortBy;
  }

  @override
  set sortBy(String value) {
    _$sortByAtom.reportWrite(value, super.sortBy, () {
      super.sortBy = value;
    });
  }

  late final _$sortAscendingAtom = Atom(
    name: '_MinersStoreBase.sortAscending',
    context: context,
  );

  @override
  bool get sortAscending {
    _$sortAscendingAtom.reportRead();
    return super.sortAscending;
  }

  @override
  set sortAscending(bool value) {
    _$sortAscendingAtom.reportWrite(value, super.sortAscending, () {
      super.sortAscending = value;
    });
  }

  late final _$loadMinersAsyncAction = AsyncAction(
    '_MinersStoreBase.loadMiners',
    context: context,
  );

  @override
  Future<void> loadMiners({int page = 1}) {
    return _$loadMinersAsyncAction.run(() => super.loadMiners(page: page));
  }

  late final _$refreshAsyncAction = AsyncAction(
    '_MinersStoreBase.refresh',
    context: context,
  );

  @override
  Future<void> refresh() {
    return _$refreshAsyncAction.run(() => super.refresh());
  }

  late final _$loadNextPageAsyncAction = AsyncAction(
    '_MinersStoreBase.loadNextPage',
    context: context,
  );

  @override
  Future<void> loadNextPage() {
    return _$loadNextPageAsyncAction.run(() => super.loadNextPage());
  }

  late final _$_MinersStoreBaseActionController = ActionController(
    name: '_MinersStoreBase',
    context: context,
  );

  @override
  void setFilter(MinerFilterType newFilter) {
    final _$actionInfo = _$_MinersStoreBaseActionController.startAction(
      name: '_MinersStoreBase.setFilter',
    );
    try {
      return super.setFilter(newFilter);
    } finally {
      _$_MinersStoreBaseActionController.endAction(_$actionInfo);
    }
  }

  @override
  void setSortBy(String field) {
    final _$actionInfo = _$_MinersStoreBaseActionController.startAction(
      name: '_MinersStoreBase.setSortBy',
    );
    try {
      return super.setSortBy(field);
    } finally {
      _$_MinersStoreBaseActionController.endAction(_$actionInfo);
    }
  }

  @override
  String toString() {
    return '''
miners: ${miners},
isLoading: ${isLoading},
error: ${error},
currentPage: ${currentPage},
totalPages: ${totalPages},
total: ${total},
filter: ${filter},
sortBy: ${sortBy},
sortAscending: ${sortAscending},
filteredMiners: ${filteredMiners}
    ''';
  }
}
