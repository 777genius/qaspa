import 'package:abstract_http_client/abstract_http_client.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:injectable/injectable.dart';

import 'package:faucet_data/src/api/error_mapper.dart';
import 'package:faucet_data/src/api/faucet_api_client.dart';
import 'package:faucet_data/src/dto/claim_history_dto.dart';
import 'package:faucet_data/src/dto/claim_response_dto.dart';
import 'package:faucet_data/src/dto/mappers/claim_mapper.dart';

/// Implementation of ClaimRepository using FaucetApiClient.
///
/// Uses [FaucetErrorMapper] to convert [HttpError] to domain exceptions.
@LazySingleton(as: ClaimRepository)
class ClaimRepositoryImpl implements ClaimRepository {
  ClaimRepositoryImpl(this._apiClient) : _errorMapper = const FaucetErrorMapper();

  final FaucetApiClient _apiClient;
  final FaucetErrorMapper _errorMapper;

  @override
  Future<Claim> submitClaim({
    required NetworkId network,
    required WalletAddress address,
    required String captchaToken,
    String? idempotencyKey,
  }) async {
    try {
      final response = await _apiClient.submitClaim(
        network: network,
        address: address.value,
        captchaToken: captchaToken,
        idempotencyKey: idempotencyKey,
      );

      final data = response.data;
      if (data == null) {
        throw const UnknownException('Empty response from server');
      }
      final dto = ClaimResponseDto.fromJson(data);
      return ClaimMapper.fromResponse(dto, address, network);
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Future<List<Claim>> getClaimHistory({
    required NetworkId network,
    required WalletAddress address,
    int limit = 20,
  }) async {
    try {
      final response = await _apiClient.getClaimHistory(
        network: network,
        address: address.value,
      );

      final data = response.data;
      if (data == null) {
        return [];
      }

      return data
          .map((json) => ClaimHistoryDto.fromJson(json))
          .map((dto) => ClaimMapper.fromHistory(dto, address, network))
          .take(limit)
          .toList();
    } on HttpError catch (e) {
      throw _errorMapper.map(e);
    }
  }

  @override
  Future<Claim?> getClaimById({
    required NetworkId network,
    required String claimId,
  }) async {
    // Backend doesn't have dedicated endpoint for single claim
    return null;
  }
}
