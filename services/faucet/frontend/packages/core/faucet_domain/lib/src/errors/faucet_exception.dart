import 'package:faucet_domain/src/value_objects/amount.dart';

/// Base exception for faucet domain.
sealed class FaucetException implements Exception {
  final String message;
  final String code;
  final Object? originalError;
  final StackTrace? stackTrace;

  const FaucetException(
    this.message, {
    required this.code,
    this.originalError,
    this.stackTrace,
  });

  @override
  String toString() => 'FaucetException[$code]: $message';
}

/// Validation errors.
final class ValidationException extends FaucetException {
  const ValidationException(
    super.message, {
    required super.code,
    super.originalError,
    super.stackTrace,
  });
}

/// Invalid wallet address.
final class InvalidAddressException extends FaucetException {
  final String address;

  const InvalidAddressException(this.address)
      : super('Invalid wallet address: $address', code: 'INVALID_ADDRESS');

  factory InvalidAddressException.invalidPrefix(String address, String prefix) =>
      InvalidAddressException('Invalid prefix "$prefix" in address: $address');

  factory InvalidAddressException.invalidChecksum(String address) =>
      InvalidAddressException('Invalid checksum in address: $address');
}

/// Network mismatch.
final class NetworkMismatchException extends FaucetException {
  final String expected;
  final String actual;

  const NetworkMismatchException(this.expected, this.actual)
      : super(
          'Network mismatch: expected $expected, got $actual',
          code: 'NETWORK_MISMATCH',
        );
}

/// Rate limit errors.
final class RateLimitException extends FaucetException {
  final Duration? retryAfter;

  const RateLimitException({this.retryAfter})
      : super('Rate limit exceeded', code: 'RATE_LIMIT');

  @override
  String toString() {
    if (retryAfter != null) {
      return 'Rate limit exceeded. Try again in ${retryAfter!.inSeconds} seconds.';
    }
    return super.toString();
  }
}

/// Service unavailable.
final class ServiceUnavailableException extends FaucetException {
  const ServiceUnavailableException([String? reason])
      : super(
          reason ?? 'Service temporarily unavailable',
          code: 'SERVICE_UNAVAILABLE',
        );
}

/// CAPTCHA errors.
final class CaptchaException extends FaucetException {
  const CaptchaException([String? message])
      : super(message ?? 'CAPTCHA verification failed', code: 'CAPTCHA_FAILED');
}

/// Insufficient funds.
final class InsufficientFundsException extends FaucetException {
  final Amount? available;
  final Amount? required;

  const InsufficientFundsException({this.available, this.required})
      : super('Faucet has insufficient funds', code: 'INSUFFICIENT_FUNDS');
}

/// Network error.
final class NetworkException extends FaucetException {
  const NetworkException([
    String? message,
    Object? originalError,
    StackTrace? stackTrace,
  ]) : super(
          message ?? 'Network error occurred',
          code: 'NETWORK_ERROR',
          originalError: originalError,
          stackTrace: stackTrace,
        );
}

/// Authentication error (admin).
final class AuthenticationException extends FaucetException {
  const AuthenticationException([String? message])
      : super(message ?? 'Authentication required', code: 'AUTH_REQUIRED');
}

/// Unknown error.
final class UnknownException extends FaucetException {
  const UnknownException([
    String? message,
    Object? originalError,
    StackTrace? stackTrace,
  ]) : super(
          message ?? 'Unknown error occurred',
          code: 'UNKNOWN',
          originalError: originalError,
          stackTrace: stackTrace,
        );
}
