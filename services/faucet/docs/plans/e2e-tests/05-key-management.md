# Iteration 05: Key Management E2E Tests

## Goal
Test key rotation and management endpoints.

## Prerequisites
- Iteration 01-04 completed
- Understanding of dual-key rotation model

## Key Rotation Model
```
DualKeyPair:
├── primary (active signing key)
└── secondary (staged for rotation)

Rotation Flow:
1. Add secondary key → rotation_ready = true
2. Rotate → secondary becomes primary, old primary dropped
3. New signing uses new primary
```

## Files to Create

### 1. `tests/e2e/admin_keys_tests.rs`

#### Get Key Status
| Test | Endpoint | Expected |
|------|----------|----------|
| `test_key_status_returns_networks` | GET /admin/keys/status | 200 + networks array |
| `test_key_status_shows_primary` | After init | primary_key_id present |
| `test_key_status_no_secondary_initially` | Fresh start | secondary_key_id = null |
| `test_key_status_rotation_not_ready` | No secondary | rotation_ready = false |
| `test_key_status_rotation_ready` | With secondary | rotation_ready = true |
| `test_key_status_last_rotation_null_initially` | Before any rotation | last_rotation = null |
| `test_key_status_last_rotation_after_rotate` | After rotation | last_rotation = ISO timestamp |

#### Add Secondary Key
| Test | Endpoint | Expected |
|------|----------|----------|
| `test_add_secondary_key` | POST /admin/keys/{network}/secondary | 200 + key_id |
| `test_add_secondary_invalid_network` | network = "!!invalid" | 400 |
| `test_add_secondary_network_too_long` | 51+ char network name | 400 |
| `test_add_secondary_unknown_network` | network = "unknown" | 400 (network not found) |
| `test_add_secondary_makes_rotation_ready` | After add | rotation_ready = true |
| `test_add_secondary_replaces_existing` | Add twice | Second replaces first |

#### Rotate Key
| Test | Endpoint | Expected |
|------|----------|----------|
| `test_rotate_key_success` | POST /admin/keys/{network}/rotate | 200 + old/new ids |
| `test_rotate_without_secondary` | No secondary added | 400 (not ready) |
| `test_rotate_changes_primary` | After rotate | primary_key_id changed |
| `test_rotate_clears_secondary` | After rotate | secondary_key_id = null |
| `test_rotate_invalid_network` | Invalid chars | 400 |

#### Rotation History
| Test | Endpoint | Expected |
|------|----------|----------|
| `test_rotation_history_empty` | GET /admin/keys/{network}/history | 200 + [] |
| `test_rotation_history_after_add` | After add secondary | 1 entry (Added) |
| `test_rotation_history_after_rotate` | After rotation | 2 entries |
| `test_rotation_history_shows_details` | Check entry | old_key_id, new_key_id, timestamp |
| `test_rotation_history_invalid_network` | Invalid network | 400 |

## Test Scenarios

### Scenario 1: Full Rotation Cycle
```rust
#[tokio::test]
async fn test_full_key_rotation_cycle() {
    let server = TestServer::new().await;
    let admin = server.admin_client();
    let network = "testnet";

    // 1. Check initial state
    let status = admin.get_key_status().await;
    let net_status = status.networks.iter()
        .find(|n| n.network == network).unwrap();
    let initial_primary = net_status.primary_key_id.clone();
    assert!(net_status.secondary_key_id.is_none());
    assert!(!net_status.rotation_ready);

    // 2. Add secondary key
    let resp = admin.add_secondary_key(network, "new-private-key-hex").await;
    assert_eq!(resp.status(), 200);

    // 3. Verify rotation ready
    let status = admin.get_key_status().await;
    let net_status = status.networks.iter()
        .find(|n| n.network == network).unwrap();
    assert!(net_status.secondary_key_id.is_some());
    assert!(net_status.rotation_ready);

    // 4. Rotate
    let resp = admin.rotate_key(network).await;
    assert_eq!(resp.status(), 200);
    let rotation = resp.json::<RotationResponse>().await;
    assert_eq!(rotation.old_key_id, initial_primary);

    // 5. Verify new state
    let status = admin.get_key_status().await;
    let net_status = status.networks.iter()
        .find(|n| n.network == network).unwrap();
    assert_ne!(net_status.primary_key_id, initial_primary);
    assert!(net_status.secondary_key_id.is_none());
    assert!(!net_status.rotation_ready);

    // 6. Check history
    let history = admin.get_rotation_history(network).await;
    assert_eq!(history.len(), 2); // Add + Rotate
}
```

### Scenario 2: Claims Continue After Rotation
```rust
#[tokio::test]
async fn test_claims_work_after_rotation() {
    let server = TestServer::new().await;
    let admin = server.admin_client();
    let network = "testnet";

    // 1. Make claim before rotation
    let resp1 = server.claim(network, &random_address()).await;
    assert_eq!(resp1.status(), 200);

    // 2. Add secondary and rotate
    admin.add_secondary_key(network, "new-key").await;
    admin.rotate_key(network).await;

    // 3. Make claim after rotation
    let resp2 = server.claim(network, &random_address()).await;
    assert_eq!(resp2.status(), 200);

    // Both claims should succeed
}
```

### Scenario 3: Rotation History Tracking
```rust
#[tokio::test]
async fn test_rotation_history_accuracy() {
    let server = TestServer::new().await;
    let admin = server.admin_client();
    let network = "testnet";

    // Perform multiple rotations
    for i in 0..3 {
        admin.add_secondary_key(network, &format!("key-{}", i)).await;
        admin.rotate_key(network).await;
    }

    // Check history
    let history = admin.get_rotation_history(network).await;

    // Should have 6 entries: 3 adds + 3 rotates
    assert_eq!(history.len(), 6);

    // All rotations should be successful
    for entry in history.iter().filter(|e| e.event_type == "Promoted") {
        assert!(entry.success);
        assert!(entry.old_key_id.is_some());
    }
}
```

## Implementation Steps

1. **Implement status tests** (2h)
   - Initial state verification
   - Field presence checks

2. **Implement add secondary tests** (2h)
   - Success cases
   - Validation errors
   - State changes

3. **Implement rotate tests** (2h)
   - Success flow
   - Failure without secondary
   - State verification

4. **Implement history tests** (2h)
   - History retrieval
   - Entry accuracy
   - Chronological order

5. **Integration scenarios** (2h)
   - Full rotation cycle
   - Claims after rotation
   - Multiple rotations

## Success Criteria
- [ ] All 20+ tests pass
- [ ] Rotation doesn't break claims
- [ ] History is accurate
- [ ] Network validation works

## Data Structures
```rust
#[derive(Deserialize)]
pub struct KeyStatusResponse {
    pub networks: Vec<NetworkKeyStatus>,
}

#[derive(Deserialize)]
pub struct NetworkKeyStatus {
    pub network: String,
    pub primary_key_id: String,
    pub primary_address: String,
    pub secondary_key_id: Option<String>,
    pub secondary_address: Option<String>,
    pub rotation_ready: bool,
    pub last_rotation: Option<String>,  // ISO 8601 timestamp
}

#[derive(Deserialize)]
pub struct RotationHistoryEntry {
    pub event_type: String,  // "Added", "Promoted", "Failed"
    pub old_key_id: Option<String>,
    pub new_key_id: String,
    pub timestamp: String,
    pub initiated_by: String,
    pub success: bool,
    pub error: Option<String>,
}
```

## Security Notes
- Private keys should be test-only values
- Never log actual key material
- Verify old keys are properly cleared from memory (zeroize)
