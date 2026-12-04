import 'package:faucet_domain/src/converters/json_converters.dart';
import 'package:faucet_domain/src/entities/claim_id.dart';
import 'package:faucet_domain/src/entities/claim_status.dart';
import 'package:faucet_domain/src/value_objects/amount.dart';
import 'package:faucet_domain/src/value_objects/network_id.dart';
import 'package:faucet_domain/src/value_objects/transaction_id.dart';
import 'package:faucet_domain/src/value_objects/wallet_address.dart';
import 'package:freezed_annotation/freezed_annotation.dart';

part 'claim.freezed.dart';
part 'claim.g.dart';

/// Claim entity representing a faucet claim request.
@freezed
sealed class Claim with _$Claim {
  const Claim._();

  @JsonSerializable(converters: [
    ClaimIdConverter(),
    WalletAddressConverter(),
    AmountConverter(),
    NetworkIdConverter(),
    ClaimStatusConverter(),
    NullableTransactionIdConverter(),
  ])
  const factory Claim({
    required ClaimId id,
    required WalletAddress walletAddress,
    required Amount amount,
    required NetworkId network,
    required ClaimStatus status,
    TransactionId? transactionId,
    String? failureReason,
    required DateTime createdAt,
    DateTime? completedAt,
  }) = _Claim;

  /// Duration since claim was created.
  Duration get age => DateTime.now().difference(createdAt);

  /// Whether claim has a transaction.
  bool get hasTransaction => transactionId != null;

  /// Whether claim is still pending confirmation.
  bool get isPendingConfirmation =>
      status == ClaimStatus.submitted && hasTransaction;

  factory Claim.fromJson(Map<String, dynamic> json) => _$ClaimFromJson(json);
}
