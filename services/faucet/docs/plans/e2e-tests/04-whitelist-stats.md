# Iteration 04: Whitelist & Statistics E2E Tests

## Goal
Test whitelist management and statistics endpoints.

## Prerequisites
- Iteration 01-03 completed
- Admin authentication working

## Files to Create

### 1. `tests/e2e/admin_whitelist_tests.rs`

#### Add to Whitelist
| Test | Scenario | Expected |
|------|----------|----------|
| `test_add_ip_to_whitelist` | Valid IP entry | 200 |
| `test_add_address_to_whitelist` | Valid Kaspa address | 200 |
| `test_add_with_expiration` | expires_in_hours = 24 | 200 + auto-expires |
| `test_add_with_reason` | Include reason field | 200 |
| `test_add_invalid_type` | type = "invalid" | 400 |
| `test_add_invalid_ip` | value = "not-ip" for type=ip | 400 |
| `test_add_invalid_address` | value = "bad-addr" for type=address | 400 |
| `test_add_expiration_too_long` | expires_in_hours = 9000 | 400 (max 8760) |
| `test_add_duplicate_entry` | Same entry twice | 200 (upsert) |

#### List Whitelist
| Test | Scenario | Expected |
|------|----------|----------|
| `test_list_whitelist_empty` | No entries | 200 + [] |
| `test_list_whitelist_with_entries` | After adding | 200 + entries |
| `test_list_excludes_expired` | After TTL passes | Entry not in list |
| `test_list_shows_all_fields` | Entry with all fields | All fields present |

#### Remove from Whitelist
| Test | Scenario | Expected |
|------|----------|----------|
| `test_remove_whitelist_entry` | Existing entry | 200 |
| `test_remove_nonexistent` | Unknown key | 404 |
| `test_remove_actually_deletes` | After remove, not in list | Not found |

#### Whitelist Bypass Verification
| Test | Scenario | Expected |
|------|----------|----------|
| `test_whitelisted_ip_bypasses_rate_limit` | Add IP, exhaust limit, still works | Claims succeed |
| `test_whitelisted_address_bypasses_limit` | Add address, exhaust limit | Claims succeed |
| `test_expired_whitelist_no_bypass` | After expiration | Rate limit applies |

### 2. `tests/e2e/admin_stats_tests.rs`

#### Overall Statistics
| Test | Endpoint | Expected |
|------|----------|----------|
| `test_stats_returns_totals` | GET /admin/stats | 200 + totals |
| `test_stats_after_claims` | After 5 claims | total_claims >= 5 |
| `test_stats_amount_accumulates` | After claims | total_amount increases |
| `test_stats_unique_addresses` | Multiple addresses | unique_addresses correct |
| `test_stats_pending_count` | With pending claims | pending_claims > 0 |
| `test_stats_failed_count` | After failed claim | failed_claims > 0 |

#### Period Statistics
| Test | Query | Expected |
|------|-------|----------|
| `test_claim_stats_hour` | period=hour | Last hour stats |
| `test_claim_stats_day` | period=day | Last 24h stats |
| `test_claim_stats_week` | period=week | Last 7 days |
| `test_claim_stats_month` | period=month | Last 30 days |
| `test_claim_stats_default` | No period param | Defaults to day |
| `test_claim_stats_invalid_period` | period=invalid | 400 |
| `test_claim_stats_success_rate` | After mixed claims | success_rate calculated |

### 3. `tests/e2e/admin_cache_tests.rs`

#### Cache Clearing
| Test | Scenario | Expected |
|------|----------|----------|
| `test_clear_rate_limits_cache` | cache_type=rate_limits | 200 + limits cleared |
| `test_clear_all_cache` | cache_type=all | 200 + all cleared |
| `test_clear_invalid_type` | cache_type=invalid | 400 |
| `test_clear_rate_limits_allows_new_claims` | After clear | Rate limits reset |

## Test Scenarios

### Scenario 1: Whitelist Bypass E2E
```rust
#[tokio::test]
async fn test_whitelist_bypasses_rate_limit() {
    let server = TestServer::new().await;
    let ip = "10.0.0.50";

    // 1. Add IP to whitelist
    let admin = server.admin_client();
    admin.add_whitelist(WhitelistEntry {
        entry_type: "ip",
        value: ip,
        reason: Some("Test VPN"),
        expires_in_hours: None,
    }).await;

    // 2. Make many claims (more than limit)
    for i in 0..50 {
        let resp = server.claim_from_ip(ip, ...).await;
        assert_eq!(resp.status(), 200, "Claim {} failed", i);
    }

    // 3. All should succeed (no rate limit)
}
```

### Scenario 2: Statistics Accuracy
```rust
#[tokio::test]
async fn test_stats_accuracy() {
    let server = TestServer::new().await;
    let admin = server.admin_client();

    // Get baseline
    let before = admin.get_stats().await;

    // Make 3 claims with different addresses
    for i in 0..3 {
        server.claim_with_address(&random_testnet_address()).await;
    }

    // Verify stats updated
    let after = admin.get_stats().await;

    assert_eq!(after.total_claims, before.total_claims + 3);
    assert!(after.unique_addresses >= before.unique_addresses + 3);
}
```

### Scenario 3: Whitelist Expiration
```rust
#[tokio::test]
async fn test_whitelist_expiration() {
    let server = TestServer::new().await;
    let admin = server.admin_client();

    // Add with 1 second expiration (test config)
    admin.add_whitelist(WhitelistEntry {
        entry_type: "ip",
        value: "10.0.0.99",
        expires_in_hours: Some(1), // Will be seconds in test mode
    }).await;

    // Verify in list
    let list = admin.list_whitelist().await;
    assert!(list.iter().any(|e| e.value == "10.0.0.99"));

    // Wait for expiration
    tokio::time::sleep(Duration::from_secs(2)).await;

    // Verify removed from list
    let list = admin.list_whitelist().await;
    assert!(!list.iter().any(|e| e.value == "10.0.0.99"));
}
```

## Implementation Steps

1. **Implement whitelist tests** (3h)
   - Add/list/remove operations
   - Validation errors
   - Expiration handling

2. **Implement bypass tests** (2h)
   - IP whitelist bypass
   - Address whitelist bypass
   - Expiration revokes bypass

3. **Implement stats tests** (2h)
   - Overall stats
   - Period stats
   - Accuracy verification

4. **Implement cache tests** (1h)
   - Cache clearing
   - Side effect verification

## Success Criteria
- [ ] All 30+ tests pass
- [ ] Whitelist bypass verified E2E
- [ ] Stats accuracy within margin
- [ ] Expiration works correctly

## Data Structures
```rust
#[derive(Serialize)]
pub struct WhitelistEntry {
    #[serde(rename = "type")]
    pub entry_type: String,
    pub value: String,
    pub reason: Option<String>,
    pub expires_in_hours: Option<u32>,
}

#[derive(Deserialize)]
pub struct FaucetStats {
    pub total_claims: u64,
    pub total_amount_kas: String,
    pub unique_addresses: u64,
    pub claims_last_24h: u64,
    pub pending_claims: u64,
    pub failed_claims: u64,
}

#[derive(Serialize)]
pub struct ClearCacheRequest {
    pub cache_type: String, // "rate_limits" | "utxo_locks" | "all"
}
```

## Full Admin E2E Flow Scenario
```rust
#[tokio::test]
async fn test_full_admin_workflow() {
    let server = TestServer::new().await;
    let admin = server.admin_client();
    let ip = "192.168.100.50";
    let address = fixtures::random_testnet_address();

    // 1. Get baseline stats
    let stats_before = admin.get("/admin/stats").await;
    assert_eq!(stats_before.status(), 200);
    let stats: FaucetStats = stats_before.json().await.unwrap();
    let initial_claims = stats.total_claims;

    // 2. Make a claim (to have something to manage)
    server.claim_from_ip(ip, &address).await;

    // 3. Verify stats increased
    let stats_after = admin.get("/admin/stats").await;
    let stats: FaucetStats = stats_after.json().await.unwrap();
    assert_eq!(stats.total_claims, initial_claims + 1);

    // 4. Check rate limit status
    let key = format!("testnet:ip:{}", ip);
    let status = admin.get(&format!("/admin/rate-limits/{}", key)).await;
    assert_eq!(status.status(), 200);
    let rl_status: RateLimitStatus = status.json().await.unwrap();
    assert!(rl_status.current_count > 0);

    // 5. Add IP to whitelist
    let whitelist = admin.post_json("/admin/whitelist", &WhitelistEntry {
        entry_type: "ip".to_string(),
        value: ip.to_string(),
        reason: Some("E2E test".to_string()),
        expires_in_hours: Some(1),
    }).await;
    assert_eq!(whitelist.status(), 200);

    // 6. Verify whitelist contains entry
    let list = admin.get("/admin/whitelist").await;
    let entries: Vec<WhitelistEntryResponse> = list.json().await.unwrap();
    assert!(entries.iter().any(|e| e.value == ip));

    // 7. Verify whitelisted IP can bypass rate limit
    let claim2 = server.claim_from_ip(ip, &fixtures::random_testnet_address()).await;
    assert_eq!(claim2.status(), 200); // Not 429!

    // 8. Remove from whitelist
    let key = format!("whitelist:ip:{}", ip);
    let remove = admin.delete(&format!("/admin/whitelist/{}", key)).await;
    assert_eq!(remove.status(), 200);

    // 9. Clear rate limits cache
    let clear = admin.post_json("/admin/cache/clear", &ClearCacheRequest {
        cache_type: "rate_limits".to_string(),
    }).await;
    assert_eq!(clear.status(), 200);

    // 10. Check claim stats by period
    let period_stats = admin.get("/admin/stats/claims?period=hour").await;
    assert_eq!(period_stats.status(), 200);
}
```
