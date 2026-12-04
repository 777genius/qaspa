// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'blocks_store.dart';

// **************************************************************************
// StoreGenerator
// **************************************************************************

// ignore_for_file: non_constant_identifier_names, unnecessary_brace_in_string_interps, unnecessary_lambdas, prefer_expression_function_bodies, lines_longer_than_80_chars, avoid_as, avoid_annotating_with_dynamic, no_leading_underscores_for_local_identifiers

mixin _$BlocksStore on _BlocksStoreBase, Store {
  Computed<int>? _$totalBlocksComputed;

  @override
  int get totalBlocks => (_$totalBlocksComputed ??= Computed<int>(
    () => super.totalBlocks,
    name: '_BlocksStoreBase.totalBlocks',
  )).value;

  late final _$blocksAtom = Atom(
    name: '_BlocksStoreBase.blocks',
    context: context,
  );

  @override
  ObservableList<PoolBlock> get blocks {
    _$blocksAtom.reportRead();
    return super.blocks;
  }

  @override
  set blocks(ObservableList<PoolBlock> value) {
    _$blocksAtom.reportWrite(value, super.blocks, () {
      super.blocks = value;
    });
  }

  late final _$isLoadingAtom = Atom(
    name: '_BlocksStoreBase.isLoading',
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
    name: '_BlocksStoreBase.error',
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
    name: '_BlocksStoreBase.currentPage',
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
    name: '_BlocksStoreBase.totalPages',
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

  late final _$pendingCountAtom = Atom(
    name: '_BlocksStoreBase.pendingCount',
    context: context,
  );

  @override
  int get pendingCount {
    _$pendingCountAtom.reportRead();
    return super.pendingCount;
  }

  @override
  set pendingCount(int value) {
    _$pendingCountAtom.reportWrite(value, super.pendingCount, () {
      super.pendingCount = value;
    });
  }

  late final _$confirmedCountAtom = Atom(
    name: '_BlocksStoreBase.confirmedCount',
    context: context,
  );

  @override
  int get confirmedCount {
    _$confirmedCountAtom.reportRead();
    return super.confirmedCount;
  }

  @override
  set confirmedCount(int value) {
    _$confirmedCountAtom.reportWrite(value, super.confirmedCount, () {
      super.confirmedCount = value;
    });
  }

  late final _$orphanedCountAtom = Atom(
    name: '_BlocksStoreBase.orphanedCount',
    context: context,
  );

  @override
  int get orphanedCount {
    _$orphanedCountAtom.reportRead();
    return super.orphanedCount;
  }

  @override
  set orphanedCount(int value) {
    _$orphanedCountAtom.reportWrite(value, super.orphanedCount, () {
      super.orphanedCount = value;
    });
  }

  late final _$filterAtom = Atom(
    name: '_BlocksStoreBase.filter',
    context: context,
  );

  @override
  BlockFilter get filter {
    _$filterAtom.reportRead();
    return super.filter;
  }

  @override
  set filter(BlockFilter value) {
    _$filterAtom.reportWrite(value, super.filter, () {
      super.filter = value;
    });
  }

  late final _$loadBlocksAsyncAction = AsyncAction(
    '_BlocksStoreBase.loadBlocks',
    context: context,
  );

  @override
  Future<void> loadBlocks({int page = 1}) {
    return _$loadBlocksAsyncAction.run(() => super.loadBlocks(page: page));
  }

  late final _$refreshAsyncAction = AsyncAction(
    '_BlocksStoreBase.refresh',
    context: context,
  );

  @override
  Future<void> refresh() {
    return _$refreshAsyncAction.run(() => super.refresh());
  }

  late final _$loadNextPageAsyncAction = AsyncAction(
    '_BlocksStoreBase.loadNextPage',
    context: context,
  );

  @override
  Future<void> loadNextPage() {
    return _$loadNextPageAsyncAction.run(() => super.loadNextPage());
  }

  late final _$_BlocksStoreBaseActionController = ActionController(
    name: '_BlocksStoreBase',
    context: context,
  );

  @override
  void setFilter(BlockFilter newFilter) {
    final _$actionInfo = _$_BlocksStoreBaseActionController.startAction(
      name: '_BlocksStoreBase.setFilter',
    );
    try {
      return super.setFilter(newFilter);
    } finally {
      _$_BlocksStoreBaseActionController.endAction(_$actionInfo);
    }
  }

  @override
  String toString() {
    return '''
blocks: ${blocks},
isLoading: ${isLoading},
error: ${error},
currentPage: ${currentPage},
totalPages: ${totalPages},
pendingCount: ${pendingCount},
confirmedCount: ${confirmedCount},
orphanedCount: ${orphanedCount},
filter: ${filter},
totalBlocks: ${totalBlocks}
    ''';
  }
}
