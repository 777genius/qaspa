import '../entities/entities.dart';

/// Pool statistics and health repository interface
abstract interface class PoolRepository {
  /// Get current pool statistics
  Future<PoolStats> getStats();

  /// Get pool health status
  Future<HealthStatus> getHealth();

  /// Stream of pool statistics (for real-time updates)
  Stream<PoolStats> watchStats({Duration interval = const Duration(seconds: 5)});

  /// Stream of health status
  Stream<HealthStatus> watchHealth({Duration interval = const Duration(seconds: 10)});
}
