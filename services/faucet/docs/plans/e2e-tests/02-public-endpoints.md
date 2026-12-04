# Iteration 02: Public Endpoints E2E Tests

## Goal
Test all public API endpoints: status and claim functionality.

## Prerequisites
- Iteration 01 completed (test infrastructure)
- Mock CAPTCHA verification
- Mock Kaspa node responses

## Files to Create

### 1. `tests/e2e/common/mocks.rs`
```rust
pub struct MockKaspaNode {
    // wiremock server for Kaspa gRPC simulation
}

impl MockKaspaNode {
    pub async fn new() -> Self { ... }

    pub async fn mock_get_balance(&self, balance: u64) { ... }
    pub async fn mock_submit_transaction(&self, tx_id: &str) { ... }
    pub async fn mock_get_utxos(&self, utxos: Vec<Utxo>) { ... }
}

pub struct MockCaptcha {
    // Always verify or fail based on token
}
```

### 2. `tests/e2e/status_tests.rs`

| Test | Endpoint | Expected |
|------|----------|----------|
| `test_status_mainnet` | GET /api/v1/mainnet/status | 200 + enabled, balance, payout |
| `test_status_testnet` | GET /api/v1/testnet-10/status | 200 + testnet config |
| `test_status_unknown_network` | GET /api/v1/unknown/status | 404 |
| `test_status_invalid_network_prefix` | GET /api/v1/invalid123/status | 404 |
| `test_status_shows_balance` | GET /api/v1/testnet/status | balance > 0 |
| `test_status_shows_sync_state` | GET /api/v1/testnet/status | is_synced: true |

### 3. `tests/e2e/claim_tests.rs`

#### Success Cases
| Test | Description |
|------|-------------|
| `test_claim_success_testnet` | Valid claim returns pending/success |
| `test_claim_returns_transaction_id` | Response includes tx_id |
| `test_claim_amount_matches_config` | Amount equals network payout |
| `test_claim_idempotency_same_key` | Same key returns same response |

#### Validation Errors (400)
| Test | Description |
|------|-------------|
| `test_claim_invalid_address_format` | Address too short/long |
| `test_claim_invalid_address_prefix` | mainnet addr on testnet |
| `test_claim_missing_captcha` | No captcha_token field |
| `test_claim_empty_captcha` | Empty captcha_token |
| `test_claim_captcha_too_long` | > 4096 chars |
| `test_claim_invalid_idempotency_key` | Special chars in key |
| `test_claim_idempotency_key_too_long` | > 128 chars |

#### Rate Limiting (429)
| Test | Description |
|------|-------------|
| `test_claim_rate_limit_by_ip` | Exceed IP limit → 429 |
| `test_claim_rate_limit_by_address` | Exceed address limit → 429 |
| `test_claim_rate_limit_resets` | After TTL, can claim again |

#### Server Errors
| Test | Description |
|------|-------------|
| `test_claim_insufficient_funds` | Low balance → 503 |
| `test_claim_kaspa_node_down` | Node error → 500 |

### 4. `tests/e2e/history_tests.rs`

**Note:** History endpoint is nested under claim routes: `/api/v1/{network}/claim/{address}/history`

| Test | Endpoint | Expected |
|------|----------|----------|
| `test_history_returns_claims` | GET /api/v1/{network}/claim/{address}/history | 200 + array |
| `test_history_empty_for_new_address` | GET /api/v1/testnet/claim/{new_addr}/history | 200 + [] |
| `test_history_after_claim` | After POST /claim → GET history | 1 entry |
| `test_history_invalid_address` | Invalid addr format | 400 |
| `test_history_wrong_network_prefix` | mainnet addr on testnet endpoint | 400 |
| `test_history_rate_limit` | 31 requests in 1 min | 429 on 31st |
| `test_history_ordered_by_date` | Multiple claims | Newest first |

## Test Data Fixtures

```rust
// tests/e2e/common/fixtures.rs

pub const VALID_TESTNET_ADDRESS: &str =
    "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e";

pub const VALID_MAINNET_ADDRESS: &str =
    "kaspa:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e";

pub const VALID_CAPTCHA_TOKEN: &str = "test-captcha-token-valid";
pub const INVALID_CAPTCHA_TOKEN: &str = "invalid-token";

pub fn random_testnet_address() -> String {
    // Generate valid random testnet address
}
```

## Implementation Steps

1. **Create mock infrastructure** (3h)
   - MockKaspaNode with configurable responses
   - MockCaptcha (always pass/fail based on token)

2. **Implement status tests** (2h)
   - Network routing
   - Response structure validation

3. **Implement claim tests** (4h)
   - Success flow
   - All validation errors
   - Rate limiting simulation

4. **Implement history tests** (2h)
   - Empty/filled history
   - Rate limiting

## Success Criteria
- [ ] All 25+ tests pass
- [ ] Mock isolation (no real Kaspa calls)
- [ ] Rate limit tests are deterministic
- [ ] < 60s total runtime

## Edge Cases to Cover
- Unicode in address (should reject)
- Very long request body (> 64KB should fail)
- Concurrent claims with same idempotency key
- Network prefix case sensitivity (kaspa: vs KASPA:)
- Address with trailing/leading whitespace
- Empty network path parameter
- SQL injection in address field
- Request without Content-Type header

## Full Claim Flow E2E Scenario
```rust
#[tokio::test]
async fn test_full_claim_flow() {
    let server = TestServer::new().await;
    let address = fixtures::random_testnet_address();

    // 1. Check status - faucet should be enabled
    let status = server.get("/api/v1/testnet/status").await;
    assert_eq!(status.status(), 200);
    let status_body: StatusResponse = status.json().await.unwrap();
    assert!(status_body.data.enabled);
    assert!(status_body.data.balance > 0);

    // 2. Check history - should be empty
    let history = server.get(&format!(
        "/api/v1/testnet/claim/{}/history", address
    )).await;
    assert_eq!(history.status(), 200);
    let history_body: HistoryResponse = history.json().await.unwrap();
    assert!(history_body.data.is_empty());

    // 3. Make claim
    let claim = server.post_json("/api/v1/testnet/claim", &ClaimRequest {
        address: address.clone(),
        captcha_token: VALID_CAPTCHA_TOKEN.to_string(),
        idempotency_key: None,
    }).await;
    assert_eq!(claim.status(), 200);
    let claim_body: ClaimResponse = claim.json().await.unwrap();
    assert!(claim_body.success);
    assert!(!claim_body.data.claim_id.is_empty());

    // 4. Check history - should have 1 entry
    let history = server.get(&format!(
        "/api/v1/testnet/claim/{}/history", address
    )).await;
    let history_body: HistoryResponse = history.json().await.unwrap();
    assert_eq!(history_body.data.len(), 1);
    assert_eq!(history_body.data[0].claim_id, claim_body.data.claim_id);

    // 5. Try claim again - should be rate limited
    let claim2 = server.post_json("/api/v1/testnet/claim", &ClaimRequest {
        address: address.clone(),
        captcha_token: VALID_CAPTCHA_TOKEN.to_string(),
        idempotency_key: None,
    }).await;
    assert_eq!(claim2.status(), 429);
}
```
