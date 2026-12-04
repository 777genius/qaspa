/// Supported network identifiers.
enum NetworkId {
  mainnet('kaspa', 'Mainnet'),
  testnet('kaspatest', 'Testnet'),
  devnet('kaspadev', 'Devnet'),
  simnet('kaspasim', 'Simnet');

  const NetworkId(this.prefix, this.displayName);

  final String prefix;
  final String displayName;

  /// Creates NetworkId from API string (e.g., "testnet-10").
  static NetworkId fromApiString(String value) {
    final normalized = value.toLowerCase().replaceAll('-', '').replaceAll('_', '');

    if (normalized.contains('mainnet') || normalized == 'kaspa') {
      return NetworkId.mainnet;
    }
    if (normalized.contains('testnet')) {
      return NetworkId.testnet;
    }
    if (normalized.contains('devnet')) {
      return NetworkId.devnet;
    }
    if (normalized.contains('simnet')) {
      return NetworkId.simnet;
    }

    throw ArgumentError('Unknown network: $value');
  }

  /// Converts to API-compatible string.
  String toApiString() {
    switch (this) {
      case NetworkId.mainnet:
        return 'mainnet';
      case NetworkId.testnet:
        return 'testnet';
      case NetworkId.devnet:
        return 'devnet';
      case NetworkId.simnet:
        return 'simnet';
    }
  }

  bool get isTestNetwork => this != NetworkId.mainnet;
}
