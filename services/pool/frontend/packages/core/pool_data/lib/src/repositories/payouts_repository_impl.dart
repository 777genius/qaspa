import 'dart:async';

import 'package:injectable/injectable.dart';
import 'package:pool_domain/pool_domain.dart';

import '../datasources/pool_api_datasource.dart';

@LazySingleton(as: PayoutsRepository)
class PayoutsRepositoryImpl implements PayoutsRepository {
  final PoolApiDatasource _datasource;

  PayoutsRepositoryImpl(this._datasource);

  String? _statusToString(PayoutStatus? status) {
    if (status == null) return null;
    switch (status) {
      case PayoutStatus.pending:
        return 'PENDING';
      case PayoutStatus.broadcasting:
        return 'BROADCASTING';
      case PayoutStatus.confirmed:
        return 'CONFIRMED';
      case PayoutStatus.failed:
        return 'FAILED';
    }
  }

  String? _typeToString(PayoutType? type) {
    if (type == null) return null;
    switch (type) {
      case PayoutType.stealth:
        return 'stealth';
      case PayoutType.regular:
        return 'regular';
    }
  }

  @override
  Future<PayoutsListResult> getPayouts({
    int page = 1,
    int limit = 50,
    PayoutStatus? status,
    PayoutType? type,
    String? minerId,
  }) async {
    final response = await _datasource.getPayouts(
      page: page,
      limit: limit,
      status: _statusToString(status),
      type: _typeToString(type),
      minerId: minerId,
    );

    final payoutsJson = response['payouts'] as List<dynamic>;
    final payouts = payoutsJson
        .map((json) => Payout.fromJson(json as Map<String, dynamic>))
        .toList();

    final statsJson = response['stats'] as Map<String, dynamic>;

    return PayoutsListResult(
      payouts: PaginatedList(
        items: payouts,
        total: response['total'] as int,
        page: response['page'] as int,
        limit: response['limit'] as int,
      ),
      stats: PayoutStats.fromJson(statsJson),
    );
  }

  @override
  Stream<Payout> watchPayouts({Duration interval = const Duration(seconds: 30)}) {
    int lastPayoutId = 0;

    return Stream.periodic(interval, (_) => null)
        .asyncExpand((_) async* {
          final result = await getPayouts(limit: 10);
          for (final payout in result.payouts.items) {
            if (payout.id > lastPayoutId) {
              lastPayoutId = payout.id;
              yield payout;
            }
          }
        });
  }
}
