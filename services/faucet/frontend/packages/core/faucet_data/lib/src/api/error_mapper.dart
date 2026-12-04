import 'package:abstract_http_client/abstract_http_client.dart';
import 'package:faucet_domain/faucet_domain.dart';

/// Maps [HttpError] to domain [FaucetException].
///
/// DioHttpClient throws [HttpError] with typed [HttpErrorType]:
/// - [HttpErrorType.networkUnreachable] - connection issues
/// - [HttpErrorType.connectionTimeout] / sendTimeout / receiveTimeout
/// - [HttpErrorType.unauthorized] - 401
/// - [HttpErrorType.forbidden] - 403
/// - [HttpErrorType.notFound] - 404
/// - [HttpErrorType.rateLimited] - 429
/// - [HttpErrorType.serverError] - 500+
/// - [HttpErrorType.cancelled] - request cancelled
/// - [HttpErrorType.badResponse] - other 4xx
/// - [HttpErrorType.unknown] - unclassified
class FaucetErrorMapper {
  const FaucetErrorMapper();

  /// Maps HttpError to FaucetException.
  FaucetException map(HttpError error) {
    return switch (error.type) {
      HttpErrorType.networkUnreachable ||
      HttpErrorType.dnsLookupFailed =>
        NetworkException(error.message ?? 'Connection failed', error, error.stackTrace),
      HttpErrorType.connectionTimeout ||
      HttpErrorType.sendTimeout ||
      HttpErrorType.receiveTimeout =>
        const NetworkException('Request timed out'),
      HttpErrorType.cancelled => const NetworkException('Request cancelled'),
      HttpErrorType.unauthorized => AuthenticationException(error.message),
      HttpErrorType.forbidden => const AuthenticationException('Access denied'),
      HttpErrorType.notFound => const UnknownException('Resource not found'),
      HttpErrorType.rateLimited => _mapRateLimited(error),
      HttpErrorType.badResponse => _mapBadRequest(error),
      HttpErrorType.badCertificate => const NetworkException('Certificate validation failed'),
      HttpErrorType.serverError => _mapServerError(error),
      HttpErrorType.unknown => UnknownException(error.message, error.cause, error.stackTrace),
    };
  }

  FaucetException _mapRateLimited(HttpError error) {
    Duration? retryAfter;
    final response = error.response;
    if (response != null) {
      final retryHeader = response.headers['retry-after'];
      if (retryHeader != null) {
        final seconds = int.tryParse(retryHeader);
        if (seconds != null) {
          retryAfter = Duration(seconds: seconds);
        }
      }
    }
    return RateLimitException(retryAfter: retryAfter);
  }

  FaucetException _mapBadRequest(HttpError error) {
    final response = error.response;
    final body = response?.data;
    final data = body is Map<String, dynamic> ? body : null;
    final code = data?['code'] as String?;
    final message = data?['message'] as String? ?? error.message;

    return switch (code) {
      'INVALID_ADDRESS' => InvalidAddressException(message ?? 'Invalid address'),
      'CAPTCHA_FAILED' => CaptchaException(message),
      'NETWORK_MISMATCH' => NetworkMismatchException('', message ?? 'Network mismatch'),
      _ => ValidationException(
          message ?? 'Bad request',
          code: code ?? 'VALIDATION_ERROR',
        ),
    };
  }

  FaucetException _mapServerError(HttpError error) {
    final statusCode = error.statusCode;
    final response = error.response;
    final body = response?.data;
    final data = body is Map<String, dynamic> ? body : null;
    final code = data?['code'] as String?;
    final message = data?['message'] as String? ?? error.message;

    if (statusCode == 503) {
      if (code == 'INSUFFICIENT_FUNDS') {
        return const InsufficientFundsException();
      }
      return ServiceUnavailableException(message);
    }

    return UnknownException(message, error.cause, error.stackTrace);
  }
}
