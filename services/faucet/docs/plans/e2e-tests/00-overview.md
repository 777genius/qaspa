# E2E Tests Implementation Plan

## Overview
Comprehensive E2E testing for qaspa-faucet API covering all endpoints, security, and edge cases.

## Iterations

| # | Name | Tests | Focus | Est. Time |
|---|------|-------|-------|-----------|
| 01 | [Infrastructure & Health](./01-infrastructure-health.md) | ~9 | Test setup, health, metrics | 7h |
| 02 | [Public Endpoints](./02-public-endpoints.md) | ~25 | Status, claim, history | 11h |
| 03 | [Admin Auth & Rate Limits](./03-admin-auth-ratelimits.md) | ~20 | Authentication, rate limit mgmt | 8h |
| 04 | [Whitelist & Stats](./04-whitelist-stats.md) | ~30 | Whitelist, statistics, cache | 8h |
| 05 | [Key Management](./05-key-management.md) | ~20 | Key rotation, history | 10h |
| 06 | [Security & Edge Cases](./06-security-edge-cases.md) | ~50 | Headers, CORS, injection, errors | 10h |

**Total: ~154 tests, ~54 hours**

## Test Stack

```toml
[dev-dependencies]
# Async runtime for tests
tokio = { version = "1", features = ["full", "test-util"] }

# HTTP client for E2E requests
reqwest = { version = "0.12", features = ["json", "cookies"] }

# Testcontainers for PostgreSQL/Redis
testcontainers = "0.23"
testcontainers-modules = { version = "0.11", features = ["postgres", "redis"] }

# Mock HTTP servers (for Kaspa gRPC simulation via REST proxy)
wiremock = "0.6"

# Sequential test execution
serial_test = "3.2"

# Existing test utilities (already in project)
tower = { version = "0.5", features = ["util"] }
http-body-util = "0.1"
```

## Key Differences from Unit Tests

| Aspect | Unit Tests (existing) | E2E Tests (new) |
|--------|----------------------|-----------------|
| Router | `build_dev_router()` | `build_router()` with full state |
| Database | None | Testcontainers PostgreSQL |
| Redis | None | Testcontainers Redis |
| Kaspa Node | None | Wiremock mock server |
| CAPTCHA | None | Mock (token-based pass/fail) |

## Directory Structure

```
tests/
├── e2e/
│   ├── mod.rs                 # Module exports
│   ├── common/
│   │   ├── mod.rs
│   │   ├── setup.rs           # TestServer, containers
│   │   ├── client.rs          # HTTP client helpers
│   │   ├── mocks.rs           # Kaspa/Captcha mocks
│   │   └── fixtures.rs        # Test data
│   │
│   ├── health_tests.rs        # Iteration 01
│   ├── metrics_tests.rs       # Iteration 01
│   ├── status_tests.rs        # Iteration 02
│   ├── claim_tests.rs         # Iteration 02
│   ├── history_tests.rs       # Iteration 02
│   ├── admin_auth_tests.rs    # Iteration 03
│   ├── admin_ratelimit_tests.rs # Iteration 03
│   ├── admin_whitelist_tests.rs # Iteration 04
│   ├── admin_stats_tests.rs   # Iteration 04
│   ├── admin_cache_tests.rs   # Iteration 04
│   ├── admin_keys_tests.rs    # Iteration 05
│   ├── security_headers_tests.rs # Iteration 06
│   ├── cors_tests.rs          # Iteration 06
│   ├── edge_cases_tests.rs    # Iteration 06
│   ├── error_handling_tests.rs # Iteration 06
│   └── timeout_tests.rs       # Iteration 06
```

## Execution Order

```bash
# Run all E2E tests (sequential for isolation)
cargo test --test e2e -- --test-threads=1

# Run specific iteration
cargo test --test e2e health
cargo test --test e2e claim
cargo test --test e2e admin

# With verbose output
RUST_LOG=debug cargo test --test e2e -- --nocapture
```

## CI/CD Integration

```yaml
# .github/workflows/e2e.yml
name: E2E Tests

on: [push, pull_request]

jobs:
  e2e:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_PASSWORD: test
      redis:
        image: redis:7

    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@stable
      - run: cargo test --test e2e -- --test-threads=1
```

## Coverage Goals

| Category | Target |
|----------|--------|
| Endpoints | 100% |
| Auth scenarios | 100% |
| Validation errors | 100% |
| Security headers | 100% |
| Edge cases | 90%+ |

## Success Metrics

- All tests pass
- No flaky tests
- < 5 min total runtime
- Works in CI/CD
- No external dependencies (all mocked)

## Verification Status

Plans verified against actual implementation on 2025-12-29:

| Plan | Status | Notes |
|------|--------|-------|
| 01 Infrastructure | ✅ Verified | Health/ready/metrics endpoints match |
| 02 Public Endpoints | ✅ Verified | `/api/v1/{network}/claim/{address}/history` path confirmed |
| 03 Admin Auth | ✅ Verified | All endpoints under `/admin` prefix |
| 04 Whitelist & Stats | ✅ Verified | Stats fields match `FaucetStats` struct |
| 05 Key Management | ✅ Fixed | Added `last_rotation` to DTO (was missing) |
| 06 Security | ✅ Verified | All 7 security headers present in router.rs |

### Actual API Endpoints (from router.rs)

**Public:**
- `GET /health`, `GET /ready`, `GET /health/detailed`
- `GET /metrics`
- `GET /api/v1/{network}/status`
- `POST /api/v1/{network}/claim`
- `GET /api/v1/{network}/claim/{address}/history`

**Admin (requires Bearer token):**
- `POST /admin/{network}/rate-limits/ip/{ip}/reset`
- `POST /admin/{network}/rate-limits/address/{address}/reset`
- `GET /admin/rate-limits/{key}`
- `POST /admin/whitelist`, `GET /admin/whitelist`, `DELETE /admin/whitelist/{key}`
- `GET /admin/stats`, `GET /admin/stats/claims`
- `POST /admin/cache/clear`

**Key Management (requires Bearer token):**
- `GET /admin/keys/status`
- `POST /admin/keys/{network}/secondary`
- `POST /admin/keys/{network}/rotate`
- `GET /admin/keys/{network}/history`

### Security Headers (from router.rs:57-86)

All 7 headers configured:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `X-XSS-Protection: 1; mode=block`
- `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `Permissions-Policy: geolocation=(), camera=(), microphone=()`

### Body Size Limit

Request body limited to 64KB (router.rs:131)
