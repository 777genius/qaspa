/// Status of a faucet claim.
enum ClaimStatus {
  pending('pending', 'Pending'),
  processing('processing', 'Processing'),
  submitted('submitted', 'Submitted'),
  completed('completed', 'Completed'),
  failed('failed', 'Failed'),
  rejected('rejected', 'Rejected');

  const ClaimStatus(this.apiValue, this.displayName);

  final String apiValue;
  final String displayName;

  static ClaimStatus fromApiString(String value) {
    return ClaimStatus.values.firstWhere(
      (status) => status.apiValue == value.toLowerCase(),
      orElse: () => throw ArgumentError('Unknown claim status: $value'),
    );
  }

  /// Whether the claim is in a terminal state.
  bool get isTerminal => this == completed || this == failed || this == rejected;

  /// Whether the claim is still in progress.
  bool get isInProgress => this == pending || this == processing || this == submitted;

  /// Whether the claim was successful.
  bool get isSuccess => this == completed;

  /// Whether the claim failed or was rejected.
  bool get isError => this == failed || this == rejected;
}
