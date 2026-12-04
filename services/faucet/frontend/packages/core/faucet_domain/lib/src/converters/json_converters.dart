import 'package:freezed_annotation/freezed_annotation.dart';

import 'package:faucet_domain/src/entities/claim_id.dart';
import 'package:faucet_domain/src/entities/claim_status.dart';
import 'package:faucet_domain/src/value_objects/amount.dart';
import 'package:faucet_domain/src/value_objects/network_id.dart';
import 'package:faucet_domain/src/value_objects/transaction_id.dart';
import 'package:faucet_domain/src/value_objects/wallet_address.dart';

/// Converts ClaimId to/from JSON.
class ClaimIdConverter implements JsonConverter<ClaimId, String> {
  const ClaimIdConverter();

  @override
  ClaimId fromJson(String json) => ClaimId.fromString(json);

  @override
  String toJson(ClaimId object) => object.value;
}

/// Converts WalletAddress to/from JSON.
class WalletAddressConverter implements JsonConverter<WalletAddress, String> {
  const WalletAddressConverter();

  @override
  WalletAddress fromJson(String json) => WalletAddress.fromString(json);

  @override
  String toJson(WalletAddress object) => object.value;
}

/// Converts Amount to/from JSON as String (for BigInt precision).
class AmountConverter implements JsonConverter<Amount, String> {
  const AmountConverter();

  @override
  Amount fromJson(String json) => Amount.fromSompi(BigInt.parse(json));

  @override
  String toJson(Amount object) => object.sompi.toString();
}

/// Converts nullable Amount.
class NullableAmountConverter implements JsonConverter<Amount?, String?> {
  const NullableAmountConverter();

  @override
  Amount? fromJson(String? json) {
    if (json == null) return null;
    return Amount.fromSompi(BigInt.parse(json));
  }

  @override
  String? toJson(Amount? object) => object?.sompi.toString();
}

/// Converts NetworkId to/from JSON.
class NetworkIdConverter implements JsonConverter<NetworkId, String> {
  const NetworkIdConverter();

  @override
  NetworkId fromJson(String json) => NetworkId.fromApiString(json);

  @override
  String toJson(NetworkId object) => object.toApiString();
}

/// Converts ClaimStatus to/from JSON.
class ClaimStatusConverter implements JsonConverter<ClaimStatus, String> {
  const ClaimStatusConverter();

  @override
  ClaimStatus fromJson(String json) => ClaimStatus.fromApiString(json);

  @override
  String toJson(ClaimStatus object) => object.apiValue;
}

/// Converts TransactionId to/from JSON.
class TransactionIdConverter implements JsonConverter<TransactionId, String> {
  const TransactionIdConverter();

  @override
  TransactionId fromJson(String json) => TransactionId.fromString(json);

  @override
  String toJson(TransactionId object) => object.value;
}

/// Converts nullable TransactionId.
class NullableTransactionIdConverter
    implements JsonConverter<TransactionId?, String?> {
  const NullableTransactionIdConverter();

  @override
  TransactionId? fromJson(String? json) {
    if (json == null) return null;
    return TransactionId.fromString(json);
  }

  @override
  String? toJson(TransactionId? object) => object?.value;
}
