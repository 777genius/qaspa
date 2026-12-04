# Iteration 0: Infrastructure Setup

## Goal

Создать базовую инфраструктуру monorepo проекта с полной конфигурацией melos,
workspace и скелетом всех пакетов.

## Deliverables

1. Workspace root configuration
2. Melos configuration
3. Package skeletons (all pubspec.yaml files)
4. Build & lint configuration
5. Git ignores and configs

---

## Task 0.1: Create Root Workspace

### File: `services/faucet/frontend/pubspec.yaml`

```yaml
name: qaspa_faucet_workspace
description: Qaspa Faucet Flutter Frontend Monorepo
publish_to: none

environment:
  sdk: ^3.6.0

workspace:
  # Apps
  - apps/web
  # Core
  - packages/core/faucet_domain
  - packages/core/faucet_data
  # UI
  - packages/ui/design_system
  # Features - Claim
  - packages/features/claim/claim_domain
  - packages/features/claim/claim_presentation
  # Features - Status
  - packages/features/status/status_domain
  - packages/features/status/status_presentation
  # Features - History
  - packages/features/history/history_domain
  - packages/features/history/history_presentation
  # Features - Admin
  - packages/features/admin/admin_domain
  - packages/features/admin/admin_presentation

dev_dependencies:
  melos: ^7.3.0
  build_runner: ^2.4.15
```

---

## Task 0.2: Melos Configuration

### File: `services/faucet/frontend/melos.yaml`

```yaml
name: qaspa_faucet
repository: https://github.com/qaspa/faucet

packages:
  - apps/*
  - packages/core/*
  - packages/features/**
  - packages/ui/*

command:
  bootstrap:
    runPubGetInParallel: true
    usePubspecOverrides: false

  version:
    linkToCommits: true
    workspaceChangelog: true

scripts:
  # Analysis & Formatting
  analyze:
    run: melos exec -- dart analyze .
    description: Analyze all packages

  format:
    run: melos exec -- dart format .
    description: Format all packages

  format:check:
    run: melos exec -- dart format --set-exit-if-changed .
    description: Check formatting

  # Testing
  test:
    run: melos exec -- flutter test
    description: Run tests in all packages
    packageFilters:
      dirExists: test

  test:coverage:
    run: melos exec -- flutter test --coverage
    description: Run tests with coverage
    packageFilters:
      dirExists: test

  # Code Generation
  build:runner:
    run: melos exec -- dart run build_runner build --delete-conflicting-outputs
    description: Run build_runner in all packages
    packageFilters:
      dependsOn: build_runner

  gen:freezed:
    run: melos exec -- dart run build_runner build --delete-conflicting-outputs
    description: Generate Freezed code
    packageFilters:
      dependsOn: freezed

  gen:mobx:
    run: melos exec -- dart run build_runner build --delete-conflicting-outputs
    description: Generate MobX code
    packageFilters:
      dependsOn: mobx_codegen

  gen:injectable:
    run: melos exec -- dart run build_runner build --delete-conflicting-outputs
    description: Generate Injectable code
    packageFilters:
      dependsOn: injectable_generator

  gen:all:
    run: |
      melos run gen:freezed
      melos run gen:mobx
      melos run gen:injectable
    description: Generate all code

  # Cleaning
  clean:
    run: melos exec -- flutter clean
    description: Clean all packages

  clean:generated:
    run: melos exec -- find . -name "*.g.dart" -o -name "*.freezed.dart" | xargs rm -f
    description: Remove generated files

  # Building
  build:web:
    run: flutter build web --release
    description: Build web release
    packageFilters:
      scope: qaspa_faucet_web

  build:web:dev:
    run: flutter build web --profile
    description: Build web for development
    packageFilters:
      scope: qaspa_faucet_web

  # Running
  run:web:
    run: flutter run -d chrome
    description: Run web in Chrome
    packageFilters:
      scope: qaspa_faucet_web

  # Module Testing
  test:modules:
    run: melos exec -- flutter test test/module/
    description: Run module tests
    packageFilters:
      dependsOn: modularity_test
```

---

## Task 0.3: Analysis Options

### File: `services/faucet/frontend/analysis_options.yaml`

```yaml
include: package:flutter_lints/flutter.yaml

analyzer:
  exclude:
    - "**/*.g.dart"
    - "**/*.freezed.dart"
    - "**/generated/**"
  errors:
    invalid_annotation_target: ignore
  language:
    strict-casts: true
    strict-inference: true
    strict-raw-types: true

linter:
  rules:
    # Effective Dart rules
    prefer_single_quotes: true
    prefer_const_constructors: true
    prefer_const_declarations: true
    prefer_final_fields: true
    prefer_final_locals: true
    prefer_final_in_for_each: true
    avoid_print: true
    avoid_unnecessary_containers: true
    avoid_redundant_argument_values: true
    always_declare_return_types: true
    always_use_package_imports: true

    # Documentation (optional)
    # public_member_api_docs: true

    # Null safety
    avoid_null_checks_in_equality_operators: true

    # Code style
    sort_constructors_first: true
    sort_unnamed_constructors_first: true
    prefer_constructors_over_static_methods: true
```

---

## Task 0.4: Git Configuration

### File: `services/faucet/frontend/.gitignore`

```gitignore
# Dart/Flutter
.dart_tool/
.packages
build/
*.iml
.metadata
pubspec.lock

# Generated files
*.g.dart
*.freezed.dart
*.config.dart
*.mocks.dart

# IDE
.idea/
.vscode/
*.swp
*.swo

# macOS
.DS_Store
*.pem

# Web build
/apps/web/build/
/apps/web/web/flutter_service_worker.js

# Coverage
coverage/
*.lcov

# Melos
.melos_packages
```

---

## Task 0.5: Core Domain Package Skeleton

### File: `packages/core/faucet_domain/pubspec.yaml`

```yaml
name: faucet_domain
description: Faucet domain layer - entities, value objects, repository interfaces
version: 0.1.0
publish_to: none

environment:
  sdk: ^3.6.0

resolution: workspace

dependencies:
  # Immutability & Serialization
  freezed_annotation: ^3.1.0
  json_annotation: ^4.9.0

  # Utilities
  equatable: ^2.0.7
  decimal: ^3.2.1

dev_dependencies:
  build_runner: ^2.4.15
  freezed: ^3.2.3
  json_serializable: ^6.11.1
```

### Directory Structure

```
packages/core/faucet_domain/
├── lib/
│   ├── faucet_domain.dart          # Public exports
│   └── src/
│       ├── entities/
│       │   └── .gitkeep
│       ├── value_objects/
│       │   └── .gitkeep
│       ├── repositories/
│       │   └── .gitkeep
│       └── errors/
│           └── .gitkeep
├── test/
│   └── .gitkeep
└── pubspec.yaml
```

---

## Task 0.6: Core Data Package Skeleton

### File: `packages/core/faucet_data/pubspec.yaml`

```yaml
name: faucet_data
description: Faucet data layer - API client, repository implementations
version: 0.1.0
publish_to: none

environment:
  sdk: ^3.6.0

resolution: workspace

dependencies:
  # Domain
  faucet_domain:

  # HTTP Client (custom typed client)
  dio_http_client:
    path: ../../../../../http_client/dio_http_client
  abstract_http_client:
    path: ../../../../../http_client/abstract_http_client

  # Serialization
  freezed_annotation: ^3.1.0
  json_annotation: ^4.9.0

  # DI
  injectable: ^2.7.1
  get_it: ^9.2.0
  modularity_core: ^0.1.0
  modularity_injectable: ^0.1.1

dev_dependencies:
  build_runner: ^2.4.15
  injectable_generator: ^2.6.2
  freezed: ^3.2.3
  json_serializable: ^6.11.1
```

> **Note:** HTTP client path `../../../../../http_client/` resolves to `~/dev/projects/http_client/` relative to `packages/core/faucet_data/`

### Directory Structure

```
packages/core/faucet_data/
├── lib/
│   ├── faucet_data.dart            # Public exports
│   ├── di/
│   │   ├── faucet_data_injectable.dart
│   │   └── faucet_data_injectable.config.dart  # Generated
│   └── src/
│       ├── api/
│       │   └── .gitkeep
│       ├── dto/
│       │   └── .gitkeep
│       └── repositories/
│           └── .gitkeep
├── test/
│   └── .gitkeep
└── pubspec.yaml
```

---

## Task 0.7: Feature Package Template

Каждый feature состоит из двух пакетов: domain и presentation.

### Feature Domain Template: `packages/features/{feature}/{feature}_domain/pubspec.yaml`

```yaml
name: {feature}_domain
description: {Feature} feature domain layer
version: 0.1.0
publish_to: none

environment:
  sdk: ^3.6.0

resolution: workspace

dependencies:
  faucet_domain:
  injectable: ^2.7.1
  get_it: ^9.2.0

dev_dependencies:
  build_runner: ^2.4.15
  injectable_generator: ^2.6.2
```

### Feature Presentation Template: `packages/features/{feature}/{feature}_presentation/pubspec.yaml`

```yaml
name: {feature}_presentation
description: {Feature} feature presentation layer
version: 0.1.0
publish_to: none

environment:
  sdk: ^3.6.0
  flutter: ">=3.27.0"

resolution: workspace

dependencies:
  flutter:
    sdk: flutter

  # Domain
  {feature}_domain:
  faucet_domain:

  # UI
  design_system:

  # State Management
  mobx: ^2.5.0
  flutter_mobx: ^2.3.0

  # Routing
  go_router: ^17.0.1

  # DI & Modularity
  modularity_core: ^0.1.0
  modularity_flutter: ^0.1.0
  modularity_injectable: ^0.1.1
  injectable: ^2.7.1
  get_it: ^9.2.0

dev_dependencies:
  flutter_test:
    sdk: flutter
  build_runner: ^2.4.15
  mobx_codegen: ^2.6.1
  injectable_generator: ^2.6.2
  modularity_test: ^0.1.0
  mocktail: ^1.0.4
```

---

## Task 0.8: Web App Skeleton

### File: `apps/web/pubspec.yaml`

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

dev_dependencies:
  flutter_test:
    sdk: flutter
  modularity_test: ^0.1.0
  mocktail: ^1.0.4
  build_runner: ^2.4.15
  injectable_generator: ^2.6.2
```

### File: `apps/web/web/index.html`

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

  <!-- Fonts preload -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>

  <!-- Open Graph -->
  <meta property="og:title" content="Qaspa Faucet">
  <meta property="og:description" content="Get free testnet tokens for Qaspa network">
  <meta property="og:type" content="website">

  <!-- Theme -->
  <meta name="theme-color" content="#49EACB">

  <style>
    body {
      margin: 0;
      padding: 0;
      background-color: #0D1117;
    }

    .loading {
      display: flex;
      justify-content: center;
      align-items: center;
      height: 100vh;
      color: #49EACB;
      font-family: 'Inter', sans-serif;
    }
  </style>
</head>
<body>
  <div class="loading" id="loading">
    Loading...
  </div>

  <script src="flutter_bootstrap.js" async></script>
</body>
</html>
```

---

## Task 0.9: Design System Symlink

Создать симлинк на design_system из wallet:

```bash
cd services/faucet/frontend/packages/ui/
ln -s ../../../../wallet/flutter/packages/ui/design_system design_system
```

Альтернатива - скопировать design_system если нужна независимость:

```bash
cp -r ../../../../wallet/flutter/packages/ui/design_system .
```

---

## Task 0.10: Initial Bootstrap

```bash
cd services/faucet/frontend

# Install melos globally (if not installed)
dart pub global activate melos

# Bootstrap the workspace
melos bootstrap

# Verify all packages
melos list

# Run initial analysis
melos analyze
```

---

## Verification Checklist

- [ ] `pubspec.yaml` workspace created
- [ ] `melos.yaml` configured
- [ ] `analysis_options.yaml` created
- [ ] `.gitignore` configured
- [ ] `faucet_domain` package skeleton created
- [ ] `faucet_data` package skeleton created
- [ ] All feature package skeletons created:
  - [ ] `claim_domain` & `claim_presentation`
  - [ ] `status_domain` & `status_presentation`
  - [ ] `history_domain` & `history_presentation`
  - [ ] `admin_domain` & `admin_presentation`
- [ ] `apps/web` skeleton created
- [ ] `design_system` linked from wallet
- [ ] `melos bootstrap` succeeds
- [ ] `melos analyze` passes

---

## Next Iteration

После успешного завершения итерации 0, переходим к **Iteration 1: Core Domain Layer**
где создадим все domain entities и value objects.
