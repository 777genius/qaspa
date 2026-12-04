import 'package:mobx/mobx.dart';
import 'package:injectable/injectable.dart';
import 'package:pool_domain/pool_domain.dart';
import 'package:payouts_domain/payouts_domain.dart';

part 'payouts_store.g.dart';

enum PayoutTypeFilter { all, stealth, regular }

@lazySingleton
class PayoutsStore = _PayoutsStoreBase with _$PayoutsStore;

abstract class _PayoutsStoreBase with Store {
  final GetPayoutsUseCase _getPayoutsUseCase;

  _PayoutsStoreBase({required GetPayoutsUseCase getPayoutsUseCase})
      : _getPayoutsUseCase = getPayoutsUseCase;

  @observable
  ObservableList<Payout> payouts = ObservableList<Payout>();

  @observable
  bool isLoading = false;

  @observable
  String? error;

  @observable
  int currentPage = 1;

  @observable
  int totalPages = 1;

  @observable
  int total = 0;

  @observable
  PayoutTypeFilter typeFilter = PayoutTypeFilter.all;

  @action
  Future<void> loadPayouts({int page = 1}) async {
    isLoading = true;
    error = null;

    try {
      final type = switch (typeFilter) {
        PayoutTypeFilter.all => null,
        PayoutTypeFilter.stealth => 'stealth',
        PayoutTypeFilter.regular => 'regular',
      };

      final result = await _getPayoutsUseCase.execute(
        page: page,
        type: type,
      );

      if (page == 1) {
        payouts.clear();
      }
      payouts.addAll(result.payouts);
      currentPage = result.page;
      totalPages = result.totalPages;
      total = result.total;
    } catch (e) {
      error = e.toString();
    } finally {
      isLoading = false;
    }
  }

  @action
  Future<void> refresh() async {
    payouts.clear();
    await loadPayouts(page: 1);
  }

  @action
  Future<void> loadNextPage() async {
    if (currentPage < totalPages && !isLoading) {
      await loadPayouts(page: currentPage + 1);
    }
  }

  @action
  void setTypeFilter(PayoutTypeFilter filter) {
    if (typeFilter != filter) {
      typeFilter = filter;
      refresh();
    }
  }
}
