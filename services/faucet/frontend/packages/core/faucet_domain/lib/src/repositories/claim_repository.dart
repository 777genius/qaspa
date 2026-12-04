import 'package:faucet_domain/src/entities/claim.dart';
import 'package:faucet_domain/src/value_objects/network_id.dart';
import 'package:faucet_domain/src/value_objects/wallet_address.dart';

/// Repository interface for claim operations.
abstract interface class ClaimRepository {
  /// Submit a new claim request.
  Future<Claim> submitClaim({
    required NetworkId network,
    required WalletAddress address,
    required String captchaToken,
    String? idempotencyKey,
  });

  /// Get claim history for an address.
  Future<List<Claim>> getClaimHistory({
    required NetworkId network,
    required WalletAddress address,
    int limit = 20,
  });

  /// Get claim by ID.
  Future<Claim?> getClaimById({
    required NetworkId network,
    required String claimId,
  });
}
