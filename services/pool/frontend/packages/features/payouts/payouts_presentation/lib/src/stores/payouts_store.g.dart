// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'payouts_store.dart';

// **************************************************************************
// StoreGenerator
// **************************************************************************

// ignore_for_file: non_constant_identifier_names, unnecessary_brace_in_string_interps, unnecessary_lambdas, prefer_expression_function_bodies, lines_longer_than_80_chars, avoid_as, avoid_annotating_with_dynamic, no_leading_underscores_for_local_identifiers

mixin _$PayoutsStore on _PayoutsStoreBase, Store {
  late final _$payoutsAtom = Atom(
    name: '_PayoutsStoreBase.payouts',
    context: context,
  );

  @override
  ObservableList<Payout> get payouts {
    _$payoutsAtom.reportRead();
    return super.payouts;
  }

  @override
  set payouts(ObservableList<Payout> value) {
    _$payoutsAtom.reportWrite(value, super.payouts, () {
      super.payouts = value;
    });
  }

  late final _$isLoadingAtom = Atom(
    name: '_PayoutsStoreBase.isLoading',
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
    name: '_PayoutsStoreBase.error',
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
    name: '_PayoutsStoreBase.currentPage',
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
    name: '_PayoutsStoreBase.totalPages',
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
    name: '_PayoutsStoreBase.total',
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

  late final _$typeFilterAtom = Atom(
    name: '_PayoutsStoreBase.typeFilter',
    context: context,
  );

  @override
  PayoutTypeFilter get typeFilter {
    _$typeFilterAtom.reportRead();
    return super.typeFilter;
  }

  @override
  set typeFilter(PayoutTypeFilter value) {
    _$typeFilterAtom.reportWrite(value, super.typeFilter, () {
      super.typeFilter = value;
    });
  }

  late final _$loadPayoutsAsyncAction = AsyncAction(
    '_PayoutsStoreBase.loadPayouts',
    context: context,
  );

  @override
  Future<void> loadPayouts({int page = 1}) {
    return _$loadPayoutsAsyncAction.run(() => super.loadPayouts(page: page));
  }

  late final _$refreshAsyncAction = AsyncAction(
    '_PayoutsStoreBase.refresh',
    context: context,
  );

  @override
  Future<void> refresh() {
    return _$refreshAsyncAction.run(() => super.refresh());
  }

  late final _$loadNextPageAsyncAction = AsyncAction(
    '_PayoutsStoreBase.loadNextPage',
    context: context,
  );

  @override
  Future<void> loadNextPage() {
    return _$loadNextPageAsyncAction.run(() => super.loadNextPage());
  }

  late final _$_PayoutsStoreBaseActionController = ActionController(
    name: '_PayoutsStoreBase',
    context: context,
  );

  @override
  void setTypeFilter(PayoutTypeFilter filter) {
    final _$actionInfo = _$_PayoutsStoreBaseActionController.startAction(
      name: '_PayoutsStoreBase.setTypeFilter',
    );
    try {
      return super.setTypeFilter(filter);
    } finally {
      _$_PayoutsStoreBaseActionController.endAction(_$actionInfo);
    }
  }

  @override
  String toString() {
    return '''
payouts: ${payouts},
isLoading: ${isLoading},
error: ${error},
currentPage: ${currentPage},
totalPages: ${totalPages},
total: ${total},
typeFilter: ${typeFilter}
    ''';
  }
}
