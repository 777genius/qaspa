import 'package:injectable/injectable.dart';
import 'package:pool_data/pool_data.dart';
import 'package:pool_domain/pool_domain.dart';

class PayoutsResult {
  final List<Payout> payouts;
  final int total;
  final int page;
  final int totalPages;

  PayoutsResult({
    required this.payouts,
    required this.total,
    required this.page,
    required this.totalPages,
  });
}

@lazySingleton
class GetPayoutsUseCase {
  final PoolApiDatasource _datasource;

  GetPayoutsUseCase(this._datasource);

  Future<PayoutsResult> execute({
    int page = 1,
    int limit = 50,
    String? status,
    String? type,
  }) async {
    final response = await _datasource.getPayouts(
      page: page,
      limit: limit,
      status: status,
      type: type,
    );

    final payoutsJson = response['payouts'] as List<dynamic>? ?? [];
    final payouts = payoutsJson
        .map((json) => Payout.fromJson(json as Map<String, dynamic>))
        .toList();

    return PayoutsResult(
      payouts: payouts,
      total: response['total'] as int? ?? 0,
      page: response['page'] as int? ?? page,
      totalPages: response['totalPages'] as int? ?? 1,
    );
  }
}
