import 'package:faucet_domain/src/entities/faucet_stats.dart';
import 'package:faucet_domain/src/entities/rate_limit_info.dart';
import 'package:faucet_domain/src/entities/whitelist_entry.dart';
import 'package:faucet_domain/src/value_objects/network_id.dart';

/// Repository interface for admin operations.
abstract interface class AdminRepository {
  // Rate Limits
  Future<void> resetIpRateLimit({
    required NetworkId network,
    required String ip,
  });

  Future<void> resetAddressRateLimit({
    required NetworkId network,
    required String address,
  });

  Future<RateLimitInfo> getRateLimitInfo(String key);

  // Whitelist
  Future<List<WhitelistEntry>> getWhitelist();

  Future<void> addToWhitelist({
    required String value,
    required WhitelistEntryType type,
    String? reason,
    int? expiresInHours,
  });

  Future<void> removeFromWhitelist(String key);

  // Statistics
  Future<FaucetStats> getStats();

  Future<FaucetStats> getStatsByPeriod(StatsPeriod period);

  // Cache
  Future<void> clearCache(CacheType type);
}

enum StatsPeriod { hour, day, week, month }
enum CacheType { rateLimits, utxoLocks, all }
