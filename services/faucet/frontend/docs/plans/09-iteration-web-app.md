# Iteration 8: Web App Integration

## Goal

Интегрировать все features в единое web приложение.
Настроить routing, navigation, layout и точку входа.

## Deliverables

1. App module (root)
2. GoRouter configuration
3. Main layout with navigation
4. App entry point (main.dart)
5. Web-specific configuration

---

## Task 8.1: App Module

### File: `apps/web/lib/src/app_module.dart`

```dart
import 'package:admin_presentation/admin_presentation.dart';
import 'package:claim_presentation/claim_presentation.dart';
import 'package:faucet_data/faucet_data.dart';
import 'package:history_presentation/history_presentation.dart';
import 'package:modularity_core/modularity_core.dart';
import 'package:modularity_injectable/modularity_injectable.dart';
import 'package:status_presentation/status_presentation.dart';

import 'di/app_injectable.dart';

/// Root module for the faucet web application.
class AppModule extends Module {
  @override
  List<Module> get submodules => [
        ClaimModule(),
        StatusModule(),
        HistoryModule(),
        AdminModule(),
      ];

  @override
  void binds(Binder i) {
    // Core dependencies
    ModularityInjectableBridge.configureInternal(
      i,
      configureFaucetDataDependencies,
    );

    // App-level dependencies
    ModularityInjectableBridge.configureInternal(
      i,
      configureAppDependencies,
    );
  }

  @override
  void exports(Binder i) {
    // Export repositories for feature modules
    ModularityInjectableBridge.configureExports(
      i,
      configureFaucetDataDependencies,
    );
  }

  @override
  Future<void> onInit() async {
    // App initialization
  }

  @override
  void onDispose() {
    // Cleanup
  }
}
```

---

## Task 8.2: DI Configuration

### File: `apps/web/lib/src/di/app_injectable.dart`

```dart
import 'package:faucet_data/faucet_data.dart';
import 'package:get_it/get_it.dart';
import 'package:injectable/injectable.dart';

import 'app_injectable.config.dart';

@InjectableInit(asExtension: false)
GetIt configureAppDependencies(
  GetIt getIt, {
  String? environment,
  EnvironmentFilter? environmentFilter,
}) =>
    init(getIt, environment: environment, environmentFilter: environmentFilter);

/// Module for app-level configuration.
@module
abstract class AppConfigModule {
  @lazySingleton
  FaucetApiConfig faucetApiConfig() {
    // Use environment variable or default
    const baseUrl = String.fromEnvironment(
      'API_BASE_URL',
      defaultValue: 'http://localhost:8080',
    );

    const adminToken = String.fromEnvironment('ADMIN_TOKEN', defaultValue: '');

    return FaucetApiConfig(
      baseUrl: Uri.parse(baseUrl),
      adminToken: adminToken.isEmpty ? null : adminToken,
    );
  }
}
```

---

## Task 8.3: Router Configuration

### File: `apps/web/lib/src/router/app_router.dart`

```dart
import 'package:admin_presentation/admin_presentation.dart';
import 'package:claim_presentation/claim_presentation.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:history_presentation/history_presentation.dart';
import 'package:modularity_flutter/modularity_flutter.dart';
import 'package:status_presentation/status_presentation.dart';

import '../layout/main_layout.dart';

/// Application router configuration.
class AppRouter {
  static final GoRouter router = GoRouter(
    initialLocation: ClaimRoutes.main,
    debugLogDiagnostics: true,
    observers: [Modularity.observer],
    errorBuilder: (context, state) => NotFoundPage(uri: state.uri.toString()),
    routes: [
      // Main shell with navigation
      ShellRoute(
        builder: (context, state, child) => MainLayout(child: child),
        routes: [
          // Claim (main feature)
          ...ClaimRoutes.routes(),

          // Status
          ...StatusRoutes.routes(),

          // History
          ...HistoryRoutes.routes(),
        ],
      ),

      // Admin (separate shell, no main navigation)
      ...AdminRoutes.routes(),

      // Redirect root to claim
      GoRoute(
        path: '/',
        redirect: (context, state) => ClaimRoutes.main,
      ),
    ],
  );
}

/// Page shown when route is not found.
class NotFoundPage extends StatelessWidget {
  const NotFoundPage({super.key, required this.uri});

  final String uri;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Page Not Found')),
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.error_outline,
              size: 64,
              color: Theme.of(context).colorScheme.error,
            ),
            const SizedBox(height: AppSpacing.md),
            Text(
              '404 - Page Not Found',
              style: AppTypography.headlineMedium,
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              'The page "$uri" does not exist.',
              style: AppTypography.bodyMedium.copyWith(
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: AppSpacing.xl),
            FilledButton(
              onPressed: () => context.go(ClaimRoutes.main),
              child: const Text('Go to Faucet'),
            ),
          ],
        ),
      ),
    );
  }
}
```

---

## Task 8.4: Main Layout

### File: `apps/web/lib/src/layout/main_layout.dart`

```dart
import 'package:admin_presentation/admin_presentation.dart';
import 'package:claim_presentation/claim_presentation.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:history_presentation/history_presentation.dart';
import 'package:status_presentation/status_presentation.dart';

/// Main layout with navigation rail/drawer.
class MainLayout extends StatelessWidget {
  const MainLayout({
    super.key,
    required this.child,
  });

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final isWide = MediaQuery.of(context).size.width > 800;

    return Scaffold(
      body: Row(
        children: [
          if (isWide) _NavigationRail(currentPath: _getCurrentPath(context)),
          Expanded(child: child),
        ],
      ),
      bottomNavigationBar: isWide ? null : _BottomNavBar(
        currentPath: _getCurrentPath(context),
      ),
    );
  }

  String _getCurrentPath(BuildContext context) {
    return GoRouterState.of(context).uri.path;
  }
}

class _NavigationRail extends StatelessWidget {
  const _NavigationRail({required this.currentPath});

  final String currentPath;

  @override
  Widget build(BuildContext context) {
    final selectedIndex = _getSelectedIndex(currentPath);

    return NavigationRail(
      selectedIndex: selectedIndex,
      onDestinationSelected: (index) => _navigate(context, index),
      labelType: NavigationRailLabelType.all,
      leading: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          children: [
            Icon(
              Icons.water_drop,
              color: AppColors.primary,
              size: 32,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              'Qaspa',
              style: AppTypography.titleSmall.copyWith(
                color: AppColors.primary,
              ),
            ),
          ],
        ),
      ),
      trailing: Expanded(
        child: Align(
          alignment: Alignment.bottomCenter,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: IconButton(
              icon: const Icon(Icons.admin_panel_settings),
              onPressed: () => context.go(AdminRoutes.login),
              tooltip: 'Admin',
            ),
          ),
        ),
      ),
      destinations: const [
        NavigationRailDestination(
          icon: Icon(Icons.water_drop_outlined),
          selectedIcon: Icon(Icons.water_drop),
          label: Text('Faucet'),
        ),
        NavigationRailDestination(
          icon: Icon(Icons.monitor_heart_outlined),
          selectedIcon: Icon(Icons.monitor_heart),
          label: Text('Status'),
        ),
        NavigationRailDestination(
          icon: Icon(Icons.history_outlined),
          selectedIcon: Icon(Icons.history),
          label: Text('History'),
        ),
      ],
    );
  }

  int _getSelectedIndex(String path) {
    if (path.startsWith(ClaimRoutes.basePath)) return 0;
    if (path.startsWith(StatusRoutes.basePath)) return 1;
    if (path.startsWith(HistoryRoutes.basePath)) return 2;
    return 0;
  }

  void _navigate(BuildContext context, int index) {
    final route = switch (index) {
      0 => ClaimRoutes.main,
      1 => StatusRoutes.main,
      2 => HistoryRoutes.main,
      _ => ClaimRoutes.main,
    };
    context.go(route);
  }
}

class _BottomNavBar extends StatelessWidget {
  const _BottomNavBar({required this.currentPath});

  final String currentPath;

  @override
  Widget build(BuildContext context) {
    final selectedIndex = _getSelectedIndex(currentPath);

    return NavigationBar(
      selectedIndex: selectedIndex,
      onDestinationSelected: (index) => _navigate(context, index),
      destinations: const [
        NavigationDestination(
          icon: Icon(Icons.water_drop_outlined),
          selectedIcon: Icon(Icons.water_drop),
          label: 'Faucet',
        ),
        NavigationDestination(
          icon: Icon(Icons.monitor_heart_outlined),
          selectedIcon: Icon(Icons.monitor_heart),
          label: 'Status',
        ),
        NavigationDestination(
          icon: Icon(Icons.history_outlined),
          selectedIcon: Icon(Icons.history),
          label: 'History',
        ),
      ],
    );
  }

  int _getSelectedIndex(String path) {
    if (path.startsWith(ClaimRoutes.basePath)) return 0;
    if (path.startsWith(StatusRoutes.basePath)) return 1;
    if (path.startsWith(HistoryRoutes.basePath)) return 2;
    return 0;
  }

  void _navigate(BuildContext context, int index) {
    final route = switch (index) {
      0 => ClaimRoutes.main,
      1 => StatusRoutes.main,
      2 => HistoryRoutes.main,
      _ => ClaimRoutes.main,
    };
    context.go(route);
  }
}
```

---

## Task 8.5: App Widget

### File: `apps/web/lib/src/app.dart`

```dart
import 'package:design_system/design_system.dart';
import 'package:flutter/material.dart';

import 'router/app_router.dart';

/// Root application widget.
class App extends StatelessWidget {
  const App({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'Qaspa Faucet',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light,
      darkTheme: AppTheme.dark,
      themeMode: ThemeMode.system,
      routerConfig: AppRouter.router,
    );
  }
}
```

---

## Task 8.6: Main Entry Point

### File: `apps/web/lib/main.dart`

```dart
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:modularity_flutter/modularity_flutter.dart';
import 'package:modularity_get_it/modularity_get_it.dart';

import 'src/app.dart';
import 'src/app_module.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();

  if (kDebugMode) {
    Modularity.enableDebugLogging();
  }

  runApp(const QaspaFaucetApp());
}

/// Root widget with modularity setup.
class QaspaFaucetApp extends StatelessWidget {
  const QaspaFaucetApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ModularityRoot(
      binderFactory: const GetItBinderFactory(),
      child: ModuleScope<AppModule>(
        module: AppModule(),
        retentionPolicy: ModuleRetentionPolicy.strict,
        loadingBuilder: (context) => const MaterialApp(
          home: Scaffold(
            body: Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  CircularProgressIndicator(),
                  SizedBox(height: 16),
                  Text('Loading Qaspa Faucet...'),
                ],
              ),
            ),
          ),
        ),
        errorBuilder: (context, error, retry) => MaterialApp(
          home: Scaffold(
            body: Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Icon(Icons.error_outline, size: 64, color: Colors.red),
                  const SizedBox(height: 16),
                  Text('Failed to initialize: $error'),
                  const SizedBox(height: 16),
                  ElevatedButton(
                    onPressed: retry,
                    child: const Text('Retry'),
                  ),
                ],
              ),
            ),
          ),
        ),
        child: const App(),
      ),
    );
  }
}
```

---

## Task 8.7: Web Configuration

### File: `apps/web/web/manifest.json`

```json
{
  "name": "Qaspa Faucet",
  "short_name": "Faucet",
  "start_url": ".",
  "display": "standalone",
  "background_color": "#0D1117",
  "theme_color": "#49EACB",
  "description": "Get free testnet tokens for Qaspa network",
  "orientation": "portrait-primary",
  "prefer_related_applications": false,
  "icons": [
    {
      "src": "icons/Icon-192.png",
      "sizes": "192x192",
      "type": "image/png"
    },
    {
      "src": "icons/Icon-512.png",
      "sizes": "512x512",
      "type": "image/png"
    },
    {
      "src": "icons/Icon-maskable-192.png",
      "sizes": "192x192",
      "type": "image/png",
      "purpose": "maskable"
    },
    {
      "src": "icons/Icon-maskable-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "maskable"
    }
  ]
}
```

### Update: `apps/web/web/index.html`

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="description" content="Qaspa Faucet - Get free testnet tokens">

  <title>Qaspa Faucet</title>

  <!-- Favicon -->
  <link rel="icon" type="image/png" href="favicon.png"/>
  <link rel="apple-touch-icon" href="icons/Icon-192.png">

  <!-- Manifest -->
  <link rel="manifest" href="manifest.json">

  <!-- Fonts preload -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>

  <!-- Open Graph -->
  <meta property="og:title" content="Qaspa Faucet">
  <meta property="og:description" content="Get free testnet tokens for Qaspa network">
  <meta property="og:type" content="website">
  <meta property="og:image" content="icons/Icon-512.png">

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="Qaspa Faucet">
  <meta name="twitter:description" content="Get free testnet tokens for Qaspa network">

  <!-- Theme -->
  <meta name="theme-color" content="#49EACB">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">

  <style>
    :root {
      --kaspa-green: #49EACB;
      --kaspa-dark: #0D1117;
    }

    body {
      margin: 0;
      padding: 0;
      background-color: var(--kaspa-dark);
      overflow: hidden;
    }

    .loading {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      background-color: var(--kaspa-dark);
      color: var(--kaspa-green);
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    }

    .loading-spinner {
      width: 48px;
      height: 48px;
      border: 3px solid transparent;
      border-top-color: var(--kaspa-green);
      border-radius: 50%;
      animation: spin 1s linear infinite;
    }

    .loading-text {
      margin-top: 16px;
      font-size: 14px;
      opacity: 0.8;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  </style>
</head>
<body>
  <div class="loading" id="loading">
    <div class="loading-spinner"></div>
    <div class="loading-text">Loading Qaspa Faucet...</div>
  </div>

  <script>
    // Remove loading screen when Flutter is ready
    window.addEventListener('flutter-first-frame', function() {
      const loading = document.getElementById('loading');
      if (loading) {
        loading.style.opacity = '0';
        loading.style.transition = 'opacity 0.3s';
        setTimeout(() => loading.remove(), 300);
      }
    });
  </script>

  <script src="flutter_bootstrap.js" async></script>
</body>
</html>
```

---

## Task 8.8: Build Configuration

### File: `apps/web/pubspec.yaml` (final)

```yaml
name: qaspa_faucet_web
description: Qaspa Faucet Web Application
version: 0.1.0
publish_to: none

environment:
  sdk: ^3.6.0
  flutter: ">=3.27.0"

resolution: workspace

dependencies:
  flutter:
    sdk: flutter
  flutter_web_plugins:
    sdk: flutter

  # Modularity
  modularity_core: ^0.1.0
  modularity_flutter: ^0.1.0
  modularity_get_it: ^0.1.0
  modularity_injectable: ^0.1.1

  # DI
  injectable: ^2.7.1
  get_it: ^9.2.0

  # Routing
  go_router: ^17.0.1

  # Features
  claim_presentation:
  status_presentation:
  history_presentation:
  admin_presentation:

  # Core
  design_system:
  faucet_domain:
  faucet_data:

  # Web-specific
  url_strategy: ^0.3.0

dev_dependencies:
  flutter_test:
    sdk: flutter
  modularity_test: ^0.1.0
  mocktail: ^1.0.4
  build_runner: ^2.4.15
  injectable_generator: ^2.6.2

flutter:
  uses-material-design: true
```

---

## Verification Checklist

- [ ] App module integrates all features
- [ ] DI configuration complete
- [ ] Router configuration:
  - [ ] All routes registered
  - [ ] Navigation works
  - [ ] Error pages work
- [ ] Main layout:
  - [ ] Navigation rail on desktop
  - [ ] Bottom nav on mobile
  - [ ] Admin access from navigation
- [ ] Web configuration:
  - [ ] index.html optimized
  - [ ] manifest.json correct
  - [ ] PWA support
- [ ] Build works: `melos run build:web`
- [ ] Run works: `melos run run:web`

---

## Next Iteration

После успешного завершения итерации 8, переходим к **Iteration 9: Testing & Polish**.
