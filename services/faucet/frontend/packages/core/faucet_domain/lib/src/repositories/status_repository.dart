import 'package:faucet_domain/src/entities/network_status.dart';
import 'package:faucet_domain/src/value_objects/network_id.dart';

/// Repository interface for network status.
abstract interface class StatusRepository {
  /// Get current network status.
  Future<NetworkStatus> getStatus(NetworkId network);

  /// Stream of status updates.
  Stream<NetworkStatus> watchStatus(NetworkId network);
}
