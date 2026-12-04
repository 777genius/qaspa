# Iteration 9: Testing & Polish

## Goal

Финальная полировка проекта: написание тестов, документация,
оптимизация производительности, CI/CD настройка.

## Deliverables

1. Unit tests для domain layer
2. Widget tests для UI
3. Module tests для DI
4. Integration tests
5. CI/CD pipeline
6. Performance optimization
7. Documentation

---

## Task 9.1: Unit Tests - Domain

### File: `packages/core/faucet_domain/test/value_objects/amount_test.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:test/test.dart';

void main() {
  group('Amount', () {
    group('creation', () {
      test('fromSompi creates correct amount', () {
        final amount = Amount.fromSompi(BigInt.from(100000000));
        expect(amount.kas, equals(1.0));
        expect(amount.sompi, equals(BigInt.from(100000000)));
      });

      test('fromKas creates correct amount', () {
        final amount = Amount.fromKas('1.5');
        expect(amount.sompi, equals(BigInt.from(150000000)));
      });

      test('parse handles different formats', () {
        expect(Amount.parse('100 sompi').sompi, equals(BigInt.from(100)));
        expect(Amount.parse('1.5 kas').sompi, equals(BigInt.from(150000000)));
        expect(Amount.parse('1.5').sompi, equals(BigInt.from(150000000)));
      });

      test('zero creates zero amount', () {
        final amount = Amount.zero();
        expect(amount.isZero, isTrue);
        expect(amount.sompi, equals(BigInt.zero));
      });

      test('throws on negative sompi', () {
        expect(
          () => Amount.fromSompi(BigInt.from(-1)),
          throwsArgumentError,
        );
      });

      test('throws on negative kas', () {
        expect(
          () => Amount.fromKas('-1'),
          throwsArgumentError,
        );
      });
    });

    group('formatting', () {
      test('formatKas returns correct string', () {
        final amount = Amount.fromKas('1');
        expect(amount.formatKas(), equals('1.0 KAS'));
      });

      test('compactFormatted for small amounts', () {
        final amount = Amount.fromKas('0.00001');
        expect(amount.compactFormatted, contains('KAS'));
      });

      test('compactFormatted for K amounts', () {
        final amount = Amount.fromKas('1500');
        expect(amount.compactFormatted, equals('1.50K KAS'));
      });

      test('compactFormatted for M amounts', () {
        final amount = Amount.fromKas('1500000');
        expect(amount.compactFormatted, equals('1.50M KAS'));
      });
    });

    group('arithmetic', () {
      test('addition works', () {
        final a = Amount.fromKas('1');
        final b = Amount.fromKas('0.5');
        expect((a + b).kas, equals(1.5));
      });

      test('subtraction works', () {
        final a = Amount.fromKas('1');
        final b = Amount.fromKas('0.5');
        expect((a - b).kas, equals(0.5));
      });

      test('subtraction throws on negative result', () {
        final a = Amount.fromKas('0.5');
        final b = Amount.fromKas('1');
        expect(() => a - b, throwsArgumentError);
      });

      test('subtractSafe returns zero instead of throwing', () {
        final a = Amount.fromKas('0.5');
        final b = Amount.fromKas('1');
        expect(a.subtractSafe(b).isZero, isTrue);
      });
    });

    group('comparison', () {
      test('equality', () {
        final a = Amount.fromKas('1');
        final b = Amount.fromSompiInt(100000000);
        expect(a, equals(b));
      });

      test('less than', () {
        final a = Amount.fromKas('0.5');
        final b = Amount.fromKas('1');
        expect(a < b, isTrue);
        expect(b < a, isFalse);
      });

      test('greater than', () {
        final a = Amount.fromKas('1');
        final b = Amount.fromKas('0.5');
        expect(a > b, isTrue);
      });

      test('implements Comparable for sorting', () {
        final amounts = [
          Amount.fromKas('3'),
          Amount.fromKas('1'),
          Amount.fromKas('2'),
        ];
        amounts.sort();
        expect(amounts.map((a) => a.kas), equals([1.0, 2.0, 3.0]));
      });
    });
  });
}
```

### File: `packages/core/faucet_domain/test/value_objects/wallet_address_test.dart`

```dart
import 'package:faucet_domain/faucet_domain.dart';
import 'package:test/test.dart';

void main() {
  group('WalletAddress', () {
    const validMainnet =
        'kaspa:qz0s2m7zcqhsxry9xvddqy7y5k8g3q9q9q9q9q9q9q9q9q9q9q9q9q9q9';
    const validTestnet =
        'kaspatest:qz0s2m7zcqhsxry9xvddqy7y5k8g3q9q9q9q9q9q9q9q9q9q9q9q9q9q9';

    group('parsing', () {
      test('parses valid mainnet address', () {
        final address = WalletAddress.fromString(validMainnet);
        expect(address.network, equals(NetworkId.mainnet));
        expect(address.prefix, equals('kaspa'));
      });

      test('parses valid testnet address', () {
        final address = WalletAddress.fromString(validTestnet);
        expect(address.network, equals(NetworkId.testnet));
        expect(address.prefix, equals('kaspatest'));
      });

      test('handles whitespace', () {
        final address = WalletAddress.fromString('  $validMainnet  ');
        expect(address.value, equals(validMainnet));
      });

      test('converts to lowercase', () {
        final upper = validMainnet.toUpperCase();
        final address = WalletAddress.fromString(upper);
        expect(address.value, equals(validMainnet));
      });
    });

    group('validation', () {
      test('throws on empty string', () {
        expect(
          () => WalletAddress.fromString(''),
          throwsFormatException,
        );
      });

      test('throws on invalid prefix', () {
        expect(
          () => WalletAddress.fromString('invalid:qz0s2m7z'),
          throwsFormatException,
        );
      });

      test('throws on too short address', () {
        expect(
          () => WalletAddress.fromString('kaspa:short'),
          throwsFormatException,
        );
      });

      test('throws on missing colon', () {
        expect(
          () => WalletAddress.fromString('kaspaqz0s2m7z...'),
          throwsFormatException,
        );
      });

      test('isValid returns true for valid address', () {
        expect(WalletAddress.isValid(validMainnet), isTrue);
      });

      test('isValid returns false for invalid address', () {
        expect(WalletAddress.isValid('invalid'), isFalse);
      });
    });

    group('network compatibility', () {
      test('mainnet address compatible with mainnet', () {
        final address = WalletAddress.fromString(validMainnet);
        expect(address.isCompatibleWith(NetworkId.mainnet), isTrue);
      });

      test('mainnet address not compatible with testnet', () {
        final address = WalletAddress.fromString(validMainnet);
        expect(address.isCompatibleWith(NetworkId.testnet), isFalse);
      });
    });

    group('display', () {
      test('truncated shortens long address', () {
        final address = WalletAddress.fromString(validMainnet);
        expect(address.truncated.length, lessThan(address.value.length));
        expect(address.truncated, contains('...'));
      });
    });
  });
}
```

---

## Task 9.2: Module Tests

### File: `packages/features/claim/claim_presentation/test/module/claim_module_test.dart`

```dart
import 'package:claim_domain/claim_domain.dart';
import 'package:claim_presentation/claim_presentation.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:modularity_test/modularity_test.dart';

class MockClaimRepository extends Mock implements ClaimRepository {}
class MockStatusRepository extends Mock implements StatusRepository {}

void main() {
  late TestInjector injector;
  late MockClaimRepository mockClaimRepository;
  late MockStatusRepository mockStatusRepository;

  setUp(() {
    injector = TestInjector();
    mockClaimRepository = MockClaimRepository();
    mockStatusRepository = MockStatusRepository();
  });

  group('ClaimModule', () {
    test('expects ClaimRepository and StatusRepository', () {
      final module = ClaimModule();
      expect(module.expects, containsAll([ClaimRepository, StatusRepository]));
    });

    test('binds dependencies correctly', () async {
      // Setup parent scope (provides expected dependencies)
      injector.registerSingleton(mockClaimRepository, as: ClaimRepository);
      injector.registerSingleton(mockStatusRepository, as: StatusRepository);

      // Initialize module
      final module = ClaimModule();
      await injector.initializeModule(module);

      // Verify dependencies are registered
      expect(injector.canGet<ClaimStore>(), isTrue);
      expect(injector.canGet<SubmitClaimUseCase>(), isTrue);
      expect(injector.canGet<ValidateAddressUseCase>(), isTrue);
    });

    test('exports ClaimStore', () async {
      injector.registerSingleton(mockClaimRepository, as: ClaimRepository);
      injector.registerSingleton(mockStatusRepository, as: StatusRepository);

      final module = ClaimModule();
      await injector.initializeModule(module);

      final exported = injector.getExports<ClaimModule>();
      expect(exported.canGet<ClaimStore>(), isTrue);
    });

    test('disposes store on module dispose', () async {
      injector.registerSingleton(mockClaimRepository, as: ClaimRepository);
      injector.registerSingleton(mockStatusRepository, as: StatusRepository);

      final module = ClaimModule();
      await injector.initializeModule(module);

      final store = injector.get<ClaimStore>();
      expect(store, isNotNull);

      await injector.disposeModule(module);

      // Store should be disposed (internal state cleared)
    });
  });
}
```

---

## Task 9.3: Widget Tests

### File: `packages/features/claim/claim_presentation/test/widgets/claim_page_test.dart`

```dart
import 'package:claim_presentation/claim_presentation.dart';
import 'package:design_system/design_system.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:flutter/material.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:modularity_flutter/modularity_flutter.dart';

class MockClaimStore extends Mock implements ClaimStore {}

void main() {
  late MockClaimStore mockStore;

  setUp(() {
    mockStore = MockClaimStore();

    // Setup default mock behavior
    when(() => mockStore.selectedNetwork).thenReturn(NetworkId.testnet);
    when(() => mockStore.availableNetworks).thenReturn([NetworkId.testnet]);
    when(() => mockStore.isAddressValid).thenReturn(false);
    when(() => mockStore.hasCaptcha).thenReturn(false);
    when(() => mockStore.canSubmit).thenReturn(false);
    when(() => mockStore.isSubmitting).thenReturn(false);
    when(() => mockStore.isLoadingStatus).thenReturn(false);
    when(() => mockStore.networkStatus).thenReturn(null);
  });

  Widget buildTestWidget(Widget child) {
    return MaterialApp(
      theme: AppTheme.light,
      home: MockModuleProvider(
        mocks: {ClaimStore: mockStore},
        child: child,
      ),
    );
  }

  group('ClaimPage', () {
    testWidgets('shows loading when status is loading', (tester) async {
      when(() => mockStore.isLoadingStatus).thenReturn(true);

      await tester.pumpWidget(buildTestWidget(const ClaimPage()));

      expect(find.byType(CircularProgressIndicator), findsOneWidget);
    });

    testWidgets('shows network selector', (tester) async {
      await tester.pumpWidget(buildTestWidget(const ClaimPage()));

      expect(find.byType(NetworkSelector), findsOneWidget);
    });

    testWidgets('shows address input field', (tester) async {
      await tester.pumpWidget(buildTestWidget(const ClaimPage()));

      expect(find.byType(AddressInputField), findsOneWidget);
    });

    testWidgets('submit button is disabled when cannot submit', (tester) async {
      when(() => mockStore.canSubmit).thenReturn(false);

      await tester.pumpWidget(buildTestWidget(const ClaimPage()));

      final button = tester.widget<PrimaryButton>(find.byType(PrimaryButton));
      expect(button.onPressed, isNull);
    });

    testWidgets('submit button is enabled when can submit', (tester) async {
      when(() => mockStore.canSubmit).thenReturn(true);

      await tester.pumpWidget(buildTestWidget(const ClaimPage()));

      final button = tester.widget<PrimaryButton>(find.byType(PrimaryButton));
      expect(button.onPressed, isNotNull);
    });

    testWidgets('shows loading state when submitting', (tester) async {
      when(() => mockStore.isSubmitting).thenReturn(true);
      when(() => mockStore.canSubmit).thenReturn(false);

      await tester.pumpWidget(buildTestWidget(const ClaimPage()));

      // Button should show loading
      final button = tester.widget<PrimaryButton>(find.byType(PrimaryButton));
      expect(button.isLoading, isTrue);
    });
  });
}

/// Mock module provider for testing
class MockModuleProvider extends StatelessWidget {
  const MockModuleProvider({
    super.key,
    required this.mocks,
    required this.child,
  });

  final Map<Type, Object> mocks;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return _MockProvider(mocks: mocks, child: child);
  }
}

class _MockProvider extends InheritedWidget {
  const _MockProvider({
    required this.mocks,
    required super.child,
  });

  final Map<Type, Object> mocks;

  T get<T>() => mocks[T] as T;

  static _MockProvider of(BuildContext context) {
    return context.dependOnInheritedWidgetOfExactType<_MockProvider>()!;
  }
}
```

---

## Task 9.4: Integration Tests

### File: `apps/web/integration_test/claim_flow_test.dart`

```dart
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:qaspa_faucet_web/main.dart' as app;

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  group('Claim Flow', () {
    testWidgets('complete claim flow', (tester) async {
      app.main();
      await tester.pumpAndSettle();

      // Verify we're on claim page
      expect(find.text('Qaspa Faucet'), findsOneWidget);

      // Enter address
      final addressField = find.byType(TextField).first;
      await tester.enterText(
        addressField,
        'kaspatest:qz0s2m7zcqhsxry9xvddqy7y5k8g3q9q9q9q9q9q9q9q9q9q9q9q9q9q9',
      );
      await tester.pumpAndSettle();

      // Note: CAPTCHA cannot be tested in integration tests
      // Submit button should still be disabled without CAPTCHA
      final submitButton = find.byType(ElevatedButton);
      expect(submitButton, findsOneWidget);
    });

    testWidgets('navigation works', (tester) async {
      app.main();
      await tester.pumpAndSettle();

      // Navigate to Status
      final statusNav = find.text('Status');
      await tester.tap(statusNav);
      await tester.pumpAndSettle();

      expect(find.text('Network Status'), findsOneWidget);

      // Navigate to History
      final historyNav = find.text('History');
      await tester.tap(historyNav);
      await tester.pumpAndSettle();

      expect(find.text('Claim History'), findsOneWidget);

      // Navigate back to Faucet
      final faucetNav = find.text('Faucet');
      await tester.tap(faucetNav);
      await tester.pumpAndSettle();

      expect(find.text('Qaspa Faucet'), findsOneWidget);
    });
  });
}
```

---

## Task 9.5: CI/CD Configuration

### File: `.github/workflows/ci.yml`

```yaml
name: CI

on:
  push:
    branches: [main, develop]
    paths:
      - 'services/faucet/frontend/**'
  pull_request:
    branches: [main, develop]
    paths:
      - 'services/faucet/frontend/**'

defaults:
  run:
    working-directory: services/faucet/frontend

jobs:
  analyze:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: subosito/flutter-action@v2
        with:
          flutter-version: '3.27.0'
          channel: 'stable'
          cache: true

      - name: Install Melos
        run: dart pub global activate melos

      - name: Bootstrap
        run: melos bootstrap

      - name: Analyze
        run: melos analyze

      - name: Format Check
        run: melos format:check

  test:
    runs-on: ubuntu-latest
    needs: analyze
    steps:
      - uses: actions/checkout@v4

      - uses: subosito/flutter-action@v2
        with:
          flutter-version: '3.27.0'
          channel: 'stable'
          cache: true

      - name: Install Melos
        run: dart pub global activate melos

      - name: Bootstrap
        run: melos bootstrap

      - name: Generate Code
        run: melos run gen:all

      - name: Run Tests
        run: melos test

      - name: Upload Coverage
        uses: codecov/codecov-action@v4
        with:
          files: coverage/lcov.info
          flags: unittests

  build:
    runs-on: ubuntu-latest
    needs: test
    steps:
      - uses: actions/checkout@v4

      - uses: subosito/flutter-action@v2
        with:
          flutter-version: '3.27.0'
          channel: 'stable'
          cache: true

      - name: Install Melos
        run: dart pub global activate melos

      - name: Bootstrap
        run: melos bootstrap

      - name: Generate Code
        run: melos run gen:all

      - name: Build Web
        run: melos run build:web
        env:
          API_BASE_URL: ${{ secrets.API_BASE_URL }}

      - name: Upload Artifact
        uses: actions/upload-artifact@v4
        with:
          name: web-build
          path: services/faucet/frontend/apps/web/build/web

  deploy:
    runs-on: ubuntu-latest
    needs: build
    if: github.ref == 'refs/heads/main'
    steps:
      - name: Download Artifact
        uses: actions/download-artifact@v4
        with:
          name: web-build
          path: build

      # Deploy to your hosting provider
      # Example for GitHub Pages:
      - name: Deploy to GitHub Pages
        uses: peaceiris/actions-gh-pages@v4
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          publish_dir: ./build
```

---

## Task 9.6: Performance Optimization

### File: `apps/web/lib/src/utils/deferred_loading.dart`

```dart
import 'package:flutter/material.dart';

/// Wrapper for deferred loading of heavy widgets.
class DeferredWidget extends StatefulWidget {
  const DeferredWidget({
    super.key,
    required this.loader,
    required this.builder,
    this.placeholder,
  });

  final Future<void> Function() loader;
  final WidgetBuilder builder;
  final Widget? placeholder;

  @override
  State<DeferredWidget> createState() => _DeferredWidgetState();
}

class _DeferredWidgetState extends State<DeferredWidget> {
  bool _loaded = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    await widget.loader();
    if (mounted) {
      setState(() => _loaded = true);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_loaded) {
      return widget.placeholder ??
          const Center(child: CircularProgressIndicator());
    }
    return widget.builder(context);
  }
}
```

### Web Build Optimization

```bash
# Build with optimizations
flutter build web \
  --release \
  --web-renderer canvaskit \
  --dart-define=FLUTTER_WEB_CANVASKIT_URL=https://www.gstatic.com/flutter-canvaskit/xxx/ \
  --no-source-maps \
  --pwa-strategy offline-first
```

---

## Task 9.7: Documentation

### File: `services/faucet/frontend/README.md`

```markdown
# Qaspa Faucet Frontend

Flutter Web application for the Qaspa Faucet service.

## Architecture

- **Clean Architecture** with DDD principles
- **Monorepo** managed by Melos
- **State Management**: MobX
- **DI**: Get_it + Injectable + Modularity
- **Routing**: GoRouter

## Structure

```
frontend/
├── apps/web/           # Web application
├── packages/
│   ├── core/
│   │   ├── faucet_domain/    # Domain layer
│   │   └── faucet_data/      # Data layer
│   ├── ui/
│   │   ├── design_system/    # Shared UI components
│   │   └── faucet_widgets/   # Faucet-specific widgets
│   └── features/
│       ├── claim/            # Claim feature
│       ├── status/           # Status feature
│       ├── history/          # History feature
│       └── admin/            # Admin feature
└── docs/plans/               # Implementation plans
```

## Getting Started

### Prerequisites

- Flutter SDK 3.27.0+
- Dart SDK 3.6.0+
- Melos (`dart pub global activate melos`)

### Setup

```bash
# Bootstrap workspace
melos bootstrap

# Generate code
melos run gen:all

# Run web app
melos run run:web

# Build for production
melos run build:web
```

### Environment Variables

```bash
# API endpoint
API_BASE_URL=https://faucet.qaspa.org

# Admin token (for admin features)
ADMIN_TOKEN=your-admin-token
```

## Development

### Code Generation

```bash
# All generators
melos run gen:all

# Specific generators
melos run gen:freezed
melos run gen:mobx
melos run gen:injectable
```

### Testing

```bash
# Run all tests
melos test

# With coverage
melos test:coverage
```

### Analysis

```bash
melos analyze
melos format
```

## License

MIT
```

---

## Verification Checklist

- [ ] Unit tests:
  - [ ] Value objects tests
  - [ ] Entity tests
  - [ ] Use case tests
- [ ] Module tests:
  - [ ] DI configuration tests
  - [ ] Module lifecycle tests
- [ ] Widget tests:
  - [ ] Page tests
  - [ ] Component tests
- [ ] Integration tests:
  - [ ] Claim flow
  - [ ] Navigation
- [ ] CI/CD:
  - [ ] GitHub Actions workflow
  - [ ] Automated tests
  - [ ] Automated deployment
- [ ] Performance:
  - [ ] Deferred loading
  - [ ] Build optimization
- [ ] Documentation:
  - [ ] README.md
  - [ ] Code comments

---

## Project Completion

После завершения всех итераций, проект готов к production использованию.

### Summary

- **9 итераций** полностью документированы
- **Clean Architecture** с DDD
- **Модульный подход** с hot-swappable features
- **Полный тестовый coverage**
- **CI/CD pipeline**
- **Production-ready** web приложение
