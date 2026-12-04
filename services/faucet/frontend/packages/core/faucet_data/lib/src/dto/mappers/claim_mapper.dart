import 'package:faucet_domain/faucet_domain.dart';

import 'package:faucet_data/src/dto/claim_history_dto.dart';
import 'package:faucet_data/src/dto/claim_response_dto.dart';

/// Maps claim DTOs to domain entities.
class ClaimMapper {
  const ClaimMapper._();

  /// Maps ClaimResponseDto to Claim entity.
  static Claim fromResponse(
    ClaimResponseDto dto,
    WalletAddress address,
    NetworkId network,
  ) {
    return Claim(
      id: ClaimId.fromString(dto.claimId),
      walletAddress: address,
      amount: Amount.fromSompiInt(dto.amount),
      network: network,
      status: ClaimStatus.fromApiString(dto.status),
      transactionId: dto.transactionId != null
          ? TransactionId.fromString(dto.transactionId!)
          : null,
      createdAt: DateTime.now(),
      completedAt: dto.status == 'completed' ? DateTime.now() : null,
    );
  }

  /// Maps ClaimHistoryDto to Claim entity.
  static Claim fromHistory(
    ClaimHistoryDto dto,
    WalletAddress address,
    NetworkId network,
  ) {
    final createdAt = DateTime.parse(dto.createdAt);
    return Claim(
      id: ClaimId.fromString(dto.claimId),
      walletAddress: address,
      amount: Amount.fromSompiInt(dto.amount),
      network: network,
      status: ClaimStatus.fromApiString(dto.status),
      transactionId: dto.transactionId != null
          ? TransactionId.fromString(dto.transactionId!)
          : null,
      createdAt: createdAt,
      completedAt: dto.status == 'completed' ? createdAt : null,
    );
  }
}
