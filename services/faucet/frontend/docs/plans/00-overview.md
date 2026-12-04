# Qaspa Faucet Frontend - Iteration Plan Overview

## Project Vision

Flutter Web приложение для Qaspa Faucet с Clean Architecture, DDD и модульным подходом.
Архитектура полностью идентична `wallet/flutter` - тот же стек, те же паттерны.

## Target Platform

- **Web Only** (Flutter Web)

## Architecture Stack

```
┌─────────────────────────────────────────────────────────────────┐
│                         apps/web                                │
│                    (Flutter Web App)                            │
└─────────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────────┐
│                     packages/features/                          │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐            │
│  │    claim/    │ │   status/    │ │   history/   │            │
│  │  domain/pres │ │  domain/pres │ │  domain/pres │            │
│  └──────────────┘ └──────────────┘ └──────────────┘            │
│                    ┌──────────────┐                             │
│                    │    admin/    │                             │
│                    │  domain/pres │                             │
│                    └──────────────┘                             │
└─────────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────────┐
│                     packages/core/                              │
│  ┌─────────────────────┐  ┌─────────────────────┐               │
│  │   faucet_domain     │  │    faucet_data      │               │
│  │  entities, VOs,     │  │  API client,        │               │
│  │  repository ports   │  │  repository impl    │               │
│  └─────────────────────┘  └─────────────────────┘               │
└─────────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────────┐
│                     packages/ui/                                │
│  ┌─────────────────────────────────────────┐                    │
│  │            design_system               │                    │
│  │  (symlink or copy from wallet/flutter) │                    │
│  └─────────────────────────────────────────┘                    │
└─────────────────────────────────────────────────────────────────┘
```

## Technology Stack (Latest Versions - Dec 2025)

### Core Framework
| Package | Version | Purpose |
|---------|---------|---------|
| Flutter SDK | ^3.6.0 | Framework |
| Dart SDK | ^3.6.0 | Language |

### State Management & Reactivity
| Package | Version | Purpose |
|---------|---------|---------|
| mobx | ^2.5.0 | Reactive state |
| flutter_mobx | ^2.3.0 | Flutter integration |
| mobx_codegen | ^2.6.1 | Code generation |

### Dependency Injection & Modularity
| Package | Version | Purpose |
|---------|---------|---------|
| get_it | ^9.2.0 | Service locator |
| injectable | ^2.7.1 | DI code generation |
| injectable_generator | ^2.6.2 | Code generation |
| modularity_core | ^0.1.0 | Module system |
| modularity_flutter | ^0.1.0 | Flutter integration |
| modularity_get_it | ^0.1.0 | GetIt adapter |
| modularity_injectable | ^0.1.1 | Injectable bridge (@modularityExportEnv) |

### Navigation
| Package | Version | Purpose |
|---------|---------|---------|
| go_router | ^17.0.1 | Declarative routing |

### Data Layer
| Package | Version | Purpose |
|---------|---------|---------|
| dio_http_client | path | Custom HTTP client (from ~/dev/projects/http_client) |
| abstract_http_client | path | HTTP abstractions |
| freezed | ^3.2.3 | Immutable data classes (sealed class!) |
| freezed_annotation | ^3.1.0 | Annotations |
| json_annotation | ^4.9.0 | JSON serialization |
| json_serializable | ^6.11.1 | Code generation |
| equatable | ^2.0.7 | Value equality |

### HTTP Client Features (built-in)
- Typed requests/responses (HttpRequest, HttpResponse<T>)
- HttpBody (json, form, multipart, binary)
- HttpError with detailed error types
- ExponentialBackoffPolicy retry
- Token refresh support
- CancelToken support

### UI & Design
| Package | Version | Purpose |
|---------|---------|---------|
| google_fonts | ^6.3.3 | Typography |
| qr_flutter | ^4.1.0 | QR codes (address display) |

### CAPTCHA
| Package | Version | Purpose |
|---------|---------|---------|
| cloudflare_turnstile | ^3.6.2 | Cloudflare Turnstile |

### Monorepo & Build
| Package | Version | Purpose |
|---------|---------|---------|
| melos | ^7.3.0 | Monorepo management |
| build_runner | ^2.4.15 | Code generation |

### Testing
| Package | Version | Purpose |
|---------|---------|---------|
| mocktail | ^1.0.4 | Mocking |
| modularity_test | ^0.1.0 | Module testing |

## Iteration Plan

| # | Iteration | Focus | Deliverable |
|---|-----------|-------|-------------|
| 0 | Infrastructure | Monorepo setup | Buildable project skeleton |
| 1 | Core Domain | Entities, Value Objects | Domain models |
| 2 | Core Data | API client, repositories | Data layer |
| 3 | Design System | UI components | Integrated design system |
| 4 | Claim Feature | Main functionality | Claim form with CAPTCHA |
| 5 | Status Feature | Network status | Status display |
| 6 | History Feature | Claim history | History list |
| 7 | Admin Feature | Admin panel | Admin UI |
| 8 | Web App | App integration | Working web app |
| 9 | Polish | Testing, docs | Production ready |

## Directory Structure

```
services/faucet/frontend/
├── apps/
│   └── web/                         # Flutter Web application
│       ├── lib/
│       │   ├── main.dart
│       │   └── src/
│       │       ├── app.dart
│       │       ├── app_module.dart
│       │       └── di/
│       ├── web/
│       │   └── index.html
│       └── pubspec.yaml
│
├── packages/
│   ├── core/
│   │   ├── faucet_domain/           # Domain layer
│   │   │   ├── lib/
│   │   │   │   ├── faucet_domain.dart
│   │   │   │   └── src/
│   │   │   │       ├── entities/
│   │   │   │       ├── value_objects/
│   │   │   │       ├── repositories/
│   │   │   │       └── errors/
│   │   │   └── pubspec.yaml
│   │   │
│   │   └── faucet_data/             # Data layer
│   │       ├── lib/
│   │       │   ├── faucet_data.dart
│   │       │   └── src/
│   │       │       ├── api/
│   │       │       ├── dto/
│   │       │       └── repositories/
│   │       └── pubspec.yaml
│   │
│   ├── ui/
│   │   └── design_system/           # Symlinked from wallet
│   │
│   └── features/
│       ├── claim/
│       │   ├── claim_domain/
│       │   └── claim_presentation/
│       │
│       ├── status/
│       │   ├── status_domain/
│       │   └── status_presentation/
│       │
│       ├── history/
│       │   ├── history_domain/
│       │   └── history_presentation/
│       │
│       └── admin/
│           ├── admin_domain/
│           └── admin_presentation/
│
├── pubspec.yaml                     # Workspace root
├── melos.yaml                       # Monorepo config
└── docs/
    └── plans/                       # This documentation
```

## API Integration

Backend: `services/faucet/` (Rust/Axum)

### Public Endpoints
- `POST /api/v1/{network}/claim` - Request tokens
- `GET /api/v1/{network}/status` - Network status
- `GET /api/v1/{network}/claim/{address}/history` - Claim history

### Admin Endpoints (Bearer token auth)
- `POST /admin/{network}/rate-limits/ip/{ip}/reset`
- `POST /admin/{network}/rate-limits/address/{address}/reset`
- `GET /admin/whitelist`
- `POST /admin/whitelist`
- `DELETE /admin/whitelist/{key}`
- `GET /admin/stats`
- `GET /admin/stats/claims`

## Networks Support

- `devnet` - Development network
- `testnet` / `testnet-10` - Test network
- `mainnet` - Production network

## Amount Format

- Backend: SOMPI (u64)
- Frontend display: "1.00000000 KAS"
- Conversion: 1 KAS = 100,000,000 SOMPI
