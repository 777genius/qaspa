# Iteration 03: Admin Authentication & Rate Limits E2E Tests

## Goal
Test admin authentication and rate limit management endpoints.

## Prerequisites
- Iteration 01-02 completed
- Admin token configured in test environment

## Test Configuration
```rust
pub const TEST_ADMIN_TOKEN: &str = "test-admin-token-secret-123";

impl TestServer {
    pub fn admin_client(&self) -> AdminClient {
        AdminClient::new(self.client.clone(), TEST_ADMIN_TOKEN)
    }
}

pub struct AdminClient {
    client: reqwest::Client,
    token: String,
}

impl AdminClient {
    pub async fn get(&self, url: &str) -> reqwest::Response {
        self.client.get(url)
            .header("Authorization", format!("Bearer {}", self.token))
            .send().await.unwrap()
    }

    pub async fn post_json<T: Serialize>(&self, url: &str, body: &T) -> reqwest::Response {
        self.client.post(url)
            .header("Authorization", format!("Bearer {}", self.token))
            .json(body)
            .send().await.unwrap()
    }
}
```

## Files to Create

### 1. `tests/e2e/admin_auth_tests.rs`

#### Authentication Tests
| Test | Scenario | Expected |
|------|----------|----------|
| `test_admin_no_token` | No Authorization header | 401 |
| `test_admin_empty_token` | `Bearer ` (empty) | 401 |
| `test_admin_invalid_token` | Wrong token value | 401 |
| `test_admin_wrong_scheme` | `Basic xxx` instead of Bearer | 401 |
| `test_admin_malformed_header` | `Bearer` (no space) | 401 |
| `test_admin_valid_token` | Correct token | 200 |
| `test_admin_case_sensitive_bearer` | `bearer` lowercase | 401 (or 200 depending on impl) |

#### Authorization Scope
| Test | Scenario | Expected |
|------|----------|----------|
| `test_public_endpoints_no_auth` | /health, /status, /claim | No auth required |
| `test_all_admin_endpoints_require_auth` | All /admin/* endpoints | 401 without token |

### 2. `tests/e2e/admin_ratelimit_tests.rs`

#### Reset IP Rate Limit
| Test | Endpoint | Expected |
|------|----------|----------|
| `test_reset_ip_rate_limit_success` | POST /admin/{network}/rate-limits/ip/{ip}/reset | 200 |
| `test_reset_ip_actually_clears_limit` | After reset, user can claim | Claim succeeds |
| `test_reset_ip_invalid_ip` | ip = "not-an-ip" | 400 |
| `test_reset_ip_invalid_network` | network = "invalid" | 404 |

#### Reset Address Rate Limit
| Test | Endpoint | Expected |
|------|----------|----------|
| `test_reset_address_rate_limit_success` | POST /admin/{network}/rate-limits/address/{addr}/reset | 200 |
| `test_reset_address_actually_clears_limit` | After reset, address can claim | Claim succeeds |
| `test_reset_address_invalid_format` | Invalid address format | 400 |

#### Get Rate Limit Status
| Test | Endpoint | Expected |
|------|----------|----------|
| `test_get_rate_limit_status_ip` | GET /admin/rate-limits/{key} | 200 + count, limit, ttl |
| `test_get_rate_limit_status_address` | GET /admin/rate-limits/{key} | 200 |
| `test_rate_limit_status_shows_count` | After 3 claims | current_count = 3 |
| `test_rate_limit_status_whitelisted` | Whitelisted IP | is_whitelisted = true |

## Test Scenarios

### Scenario 1: Rate Limit → Admin Reset → Retry
```rust
#[tokio::test]
async fn test_admin_reset_allows_retry() {
    let server = TestServer::new().await;
    let ip = "192.168.1.100";

    // 1. Exhaust rate limit (mock X claims)
    for _ in 0..10 {
        server.claim_from_ip(ip, ...).await;
    }

    // 2. Verify rate limited
    let resp = server.claim_from_ip(ip, ...).await;
    assert_eq!(resp.status(), 429);

    // 3. Admin resets
    let admin = server.admin_client();
    let resp = admin.post(&format!(
        "{}/admin/testnet/rate-limits/ip/{}/reset",
        server.base_url(), ip
    )).await;
    assert_eq!(resp.status(), 200);

    // 4. User can claim again
    let resp = server.claim_from_ip(ip, ...).await;
    assert_eq!(resp.status(), 200);
}
```

### Scenario 2: Check Rate Limit Status After Claims
```rust
#[tokio::test]
async fn test_rate_limit_status_reflects_usage() {
    let server = TestServer::new().await;

    // Make 5 claims
    for _ in 0..5 {
        server.claim(...).await;
    }

    // Check status
    let admin = server.admin_client();
    let status = admin.get_rate_limit_status("ip:192.168.1.1").await;

    assert_eq!(status.current_count, 5);
    assert!(status.ttl_seconds > 0);
}
```

## Implementation Steps

1. **Create AdminClient helper** (1h)
   - Bearer token handling
   - JSON request/response helpers

2. **Implement auth tests** (2h)
   - All authentication scenarios
   - Constant-time comparison check (timing test)

3. **Implement rate limit reset tests** (3h)
   - IP reset flow
   - Address reset flow
   - End-to-end verification

4. **Implement status tests** (2h)
   - Status retrieval
   - Count verification

## Success Criteria
- [ ] All 20+ tests pass
- [ ] Auth tests cover all edge cases
- [ ] Rate limit reset actually works (E2E verified)
- [ ] No timing vulnerabilities in auth

## Security Considerations
- Test token should NOT be in production
- Verify timing attack resistance (all auth failures take same time)
- Admin endpoints return minimal error details
