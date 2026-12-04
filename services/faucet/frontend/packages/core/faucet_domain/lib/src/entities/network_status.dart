import 'package:faucet_domain/src/converters/json_converters.dart';
import 'package:faucet_domain/src/value_objects/amount.dart';
import 'package:faucet_domain/src/value_objects/network_id.dart';
import 'package:freezed_annotation/freezed_annotation.dart';

part 'network_status.freezed.dart';
part 'network_status.g.dart';

/// Network status entity from /status endpoint.
@freezed
sealed class NetworkStatus with _$NetworkStatus {
  const NetworkStatus._();

  @JsonSerializable(converters: [
    NetworkIdConverter(),
    AmountConverter(),
  ])
  const factory NetworkStatus({
    required NetworkId network,
    required bool enabled,
    required Amount balance,
    required Amount payoutAmount,
    required bool isSynced,
    required bool isOperational,
  }) = _NetworkStatus;

  /// Whether the faucet can process claims.
  bool get canClaim =>
      enabled && isSynced && isOperational && balance >= payoutAmount;

  /// Reason why claims cannot be processed.
  String? get unavailableReason {
    if (!enabled) return 'Faucet is disabled';
    if (!isSynced) return 'Node is syncing';
    if (!isOperational) return 'Service is not operational';
    if (balance < payoutAmount) return 'Insufficient funds';
    return null;
  }

  factory NetworkStatus.fromJson(Map<String, dynamic> json) =>
      _$NetworkStatusFromJson(json);
}
