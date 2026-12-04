import 'package:faucet_domain/faucet_domain.dart';

import 'package:faucet_data/src/dto/network_status_dto.dart';

/// Maps status DTOs to domain entities.
class StatusMapper {
  const StatusMapper._();

  /// Maps NetworkStatusDto to NetworkStatus entity.
  static NetworkStatus fromDto(NetworkStatusDto dto) {
    return NetworkStatus(
      network: NetworkId.fromApiString(dto.network),
      enabled: dto.enabled,
      balance: Amount.fromSompiInt(dto.balance),
      payoutAmount: Amount.fromSompiInt(dto.payoutAmount),
      isSynced: dto.isSynced,
      isOperational: dto.isOperational,
    );
  }
}
