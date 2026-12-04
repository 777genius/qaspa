import '../entities/entities.dart';
import 'miners_repository.dart';

/// Payout statistics
class PayoutStats {
  final int pending;
  final String pendingAmount;
  final int confirmed;
  final String confirmedAmount;
  final int failed;

  const PayoutStats({
    required this.pending,
    required this.pendingAmount,
    required this.confirmed,
    required this.confirmedAmount,
    required this.failed,
  });

  factory PayoutStats.fromJson(Map<String, dynamic> json) => PayoutStats(
        pending: json['pending'] as int? ?? 0,
        pendingAmount: json['pendingAmount'] as String? ?? '0',
        confirmed: json['confirmed'] as int? ?? 0,
        confirmedAmount: json['confirmedAmount'] as String? ?? '0',
        failed: json['failed'] as int? ?? 0,
      );
}

/// Payouts list result with stats
class PayoutsListResult {
  final PaginatedList<Payout> payouts;
  final PayoutStats stats;

  const PayoutsListResult({
    required this.payouts,
    required this.stats,
  });
}

/// Payouts repository interface
abstract interface class PayoutsRepository {
  /// Get paginated list of payouts
  Future<PayoutsListResult> getPayouts({
    int page = 1,
    int limit = 50,
    PayoutStatus? status,
    PayoutType? type,
    String? minerId,
  });

  /// Stream of new payouts
  Stream<Payout> watchPayouts({Duration interval = const Duration(seconds: 30)});
}
