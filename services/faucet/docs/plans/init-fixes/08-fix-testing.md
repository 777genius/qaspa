# Fix Plan: Iteration 8 - Testing

## Обзор проблем

Текущее состояние тестового покрытия:

| Layer | Покрытие | Цель | Статус |
|-------|----------|------|--------|
| Domain | ~60% | 90% | ⚠️ |
| Application | ~20% | 80% | ❌ |
| Infrastructure | ~15% | 70% | ❌ |
| Presentation | ~5% | 60% | ❌ |
| Integration | 6 тестов | 20+ | ❌ |
| **ОБЩЕЕ** | **~30%** | **70%** | ❌ |

---

## Стратегия тестирования

### Пирамида тестов

```
                    ┌─────────────┐
                    │   E2E (5%)  │  ← Минимум, дорогие
                    ├─────────────┤
                    │Integration  │  ← 15% - API, DB, Redis
                    │   (15%)     │
                    ├─────────────┤
                    │    Unit     │  ← 80% - Быстрые, изолированные
                    │   (80%)     │
                    └─────────────┘
```

### Приоритеты

1. **P0** - Критическая бизнес-логика (ClaimService, TransactionService)
2. **P1** - Domain layer (entities, value objects)
3. **P2** - Infrastructure adapters (repositories, clients)
4. **P3** - Presentation layer (handlers, validation)

---

## Unit Tests

### TEST-8.1: Domain Layer Tests

#### Amount Value Object

**Файл:** `src/shared/domain/value_objects/amount.rs`

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_from_sompi() {
        let amount = Amount::from_sompi(100_000_000);
        assert_eq!(amount.as_sompi(), 100_000_000);
        assert_eq!(amount.as_kaspa(), 1.0);
    }

    #[test]
    fn test_from_kaspa_valid() {
        let amount = Amount::from_kaspa(1.5).unwrap();
        assert_eq!(amount.as_sompi(), 150_000_000);
    }

    #[test]
    fn test_from_kaspa_overflow() {
        let result = Amount::from_kaspa(f64::MAX);
        assert!(result.is_err());
        assert!(matches!(result.unwrap_err(), AmountError::Overflow));
    }

    #[test]
    fn test_from_kaspa_negative() {
        let result = Amount::from_kaspa(-1.0);
        assert!(result.is_err());
        assert!(matches!(result.unwrap_err(), AmountError::Negative));
    }

    #[test]
    fn test_from_kaspa_nan() {
        let result = Amount::from_kaspa(f64::NAN);
        assert!(result.is_err());
    }

    #[test]
    fn test_checked_add() {
        let a = Amount::from_sompi(100);
        let b = Amount::from_sompi(200);
        assert_eq!(a.checked_add(b), Some(Amount::from_sompi(300)));
    }

    #[test]
    fn test_checked_add_overflow() {
        let a = Amount::from_sompi(u64::MAX);
        let b = Amount::from_sompi(1);
        assert_eq!(a.checked_add(b), None);
    }

    #[test]
    fn test_checked_sub() {
        let a = Amount::from_sompi(300);
        let b = Amount::from_sompi(100);
        assert_eq!(a.checked_sub(b), Some(Amount::from_sompi(200)));
    }

    #[test]
    fn test_checked_sub_underflow() {
        let a = Amount::from_sompi(100);
        let b = Amount::from_sompi(200);
        assert_eq!(a.checked_sub(b), None);
    }

    #[test]
    fn test_display() {
        let amount = Amount::from_sompi(123_456_789);
        assert_eq!(format!("{}", amount), "1.23456789 KAS");
    }

    #[test]
    fn test_comparison() {
        let a = Amount::from_sompi(100);
        let b = Amount::from_sompi(200);
        assert!(a < b);
        assert!(b > a);
        assert_eq!(a, Amount::from_sompi(100));
    }
}
```

#### WalletAddress Value Object

**Файл:** `src/shared/domain/value_objects/wallet_address.rs`

```rust
#[cfg(test)]
mod tests {
    use super::*;

    const VALID_MAINNET: &str = "kaspa:qz0s..."; // Real valid address
    const VALID_TESTNET: &str = "kaspatest:qz0s...";
    const VALID_DEVNET: &str = "kaspadev:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e";

    #[test]
    fn test_valid_mainnet_address() {
        let result = WalletAddress::new(VALID_MAINNET.to_string());
        assert!(result.is_ok());
    }

    #[test]
    fn test_valid_devnet_address() {
        let result = WalletAddress::new(VALID_DEVNET.to_string());
        assert!(result.is_ok());
    }

    #[test]
    fn test_invalid_prefix() {
        let result = WalletAddress::new("bitcoin:abc123".to_string());
        assert!(result.is_err());
    }

    #[test]
    fn test_invalid_checksum() {
        let result = WalletAddress::new("kaspa:invalidchecksum".to_string());
        assert!(result.is_err());
    }

    #[test]
    fn test_empty_address() {
        let result = WalletAddress::new("".to_string());
        assert!(result.is_err());
    }

    #[test]
    fn test_network_detection() {
        let mainnet = WalletAddress::new_unchecked("kaspa:qz...".to_string());
        assert!(mainnet.is_for_network("mainnet"));
        assert!(!mainnet.is_for_network("testnet"));

        let testnet = WalletAddress::new_unchecked("kaspatest:qz...".to_string());
        assert!(testnet.is_for_network("testnet"));
        assert!(!testnet.is_for_network("mainnet"));
    }

    #[test]
    fn test_as_str() {
        let addr = WalletAddress::new_unchecked(VALID_DEVNET.to_string());
        assert_eq!(addr.as_str(), VALID_DEVNET);
    }
}
```

#### Claim Entity

**Файл:** `src/features/claim/domain/claim.rs`

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use std::net::IpAddr;

    fn create_test_claim() -> Claim {
        Claim::new(
            WalletAddress::new_unchecked("kaspadev:test...".to_string()),
            Amount::from_sompi(1_000_000_000),
            NetworkId::new("devnet".to_string()).unwrap(),
            "127.0.0.1".parse::<IpAddr>().unwrap(),
        )
    }

    #[test]
    fn test_new_claim_is_pending() {
        let claim = create_test_claim();
        assert_eq!(claim.status(), &ClaimStatus::Pending);
        assert!(claim.transaction_id().is_none());
    }

    #[test]
    fn test_new_claim_generates_event() {
        let claim = create_test_claim();
        assert!(claim.has_events());
    }

    #[test]
    fn test_approve_from_pending() {
        let mut claim = create_test_claim();
        assert!(claim.approve().is_ok());
        assert_eq!(claim.status(), &ClaimStatus::Approved);
    }

    #[test]
    fn test_cannot_approve_completed() {
        let mut claim = create_test_claim();
        claim.complete(TransactionId::new("tx123".to_string())).unwrap();

        let result = claim.approve();
        assert!(result.is_err());
    }

    #[test]
    fn test_complete_from_pending() {
        let mut claim = create_test_claim();
        let tx_id = TransactionId::new("tx123".to_string());

        assert!(claim.complete(tx_id.clone()).is_ok());
        assert_eq!(claim.status(), &ClaimStatus::Completed);
        assert_eq!(claim.transaction_id(), Some(&tx_id));
        assert!(claim.completed_at().is_some());
    }

    #[test]
    fn test_fail_from_pending() {
        let mut claim = create_test_claim();

        assert!(claim.fail("Test failure".to_string()).is_ok());
        assert_eq!(claim.status(), &ClaimStatus::Failed);
    }

    #[test]
    fn test_cannot_fail_completed() {
        let mut claim = create_test_claim();
        claim.complete(TransactionId::new("tx123".to_string())).unwrap();

        let result = claim.fail("Should fail".to_string());
        assert!(result.is_err());
    }

    #[test]
    fn test_take_events_clears_events() {
        let mut claim = create_test_claim();
        assert!(claim.has_events());

        let events = claim.take_events();
        assert!(!events.is_empty());
        assert!(!claim.has_events());
    }

    #[test]
    fn test_version_increments() {
        let mut claim = create_test_claim();
        let initial_version = claim.version();

        claim.complete(TransactionId::new("tx123".to_string())).unwrap();

        assert_eq!(claim.version(), initial_version + 1);
    }
}
```

---

### TEST-8.2: Application Layer Tests

#### ClaimService Tests

**Файл:** `src/features/claim/application/services/claim_service_test.rs`

```rust
use mockall::predicate::*;
use super::*;

// Generate mocks
mock! {
    pub ClaimRepo {}

    #[async_trait]
    impl ClaimRepository for ClaimRepo {
        async fn save(&self, claim: &Claim) -> Result<(), RepositoryError>;
        async fn update(&self, claim: &Claim) -> Result<(), RepositoryError>;
        async fn find_by_id(&self, id: &ClaimId) -> Result<Option<Claim>, RepositoryError>;
        async fn find_pending_by_address(&self, address: &str, network: &str) -> Result<Option<Claim>, RepositoryError>;
    }
}

mock! {
    pub TxService {}

    #[async_trait]
    impl TransactionServicePort for TxService {
        async fn send_payout(&self, recipient: &WalletAddress, amount: Amount, network: &str, claim_id: &str) -> Result<TransactionId, KaspaNodeError>;
    }
}

mock! {
    pub RateLimiter {}

    #[async_trait]
    impl RateLimitServicePort for RateLimiter {
        async fn check(&self, key: &RateLimitKey) -> Result<RateLimitResult, RateLimitError>;
    }
}

mock! {
    pub CaptchaVerifier {}

    #[async_trait]
    impl CaptchaVerifierPort for CaptchaVerifier {
        async fn verify(&self, token: &str, ip: Option<IpAddr>) -> Result<CaptchaVerifyResult, CaptchaError>;
    }
}

fn create_test_request() -> ClaimRequest {
    ClaimRequest {
        address: "kaspadev:test...".to_string(),
        network: "devnet".to_string(),
        captcha_token: "valid_token".to_string(),
        ip: "127.0.0.1".parse().unwrap(),
        idempotency_key: None,
    }
}

#[tokio::test]
async fn test_process_claim_success() {
    let mut mock_repo = MockClaimRepo::new();
    let mut mock_tx = MockTxService::new();
    let mut mock_rate_limit = MockRateLimiter::new();
    let mut mock_captcha = MockCaptchaVerifier::new();

    // Setup expectations
    mock_captcha
        .expect_verify()
        .returning(|_, _| Ok(CaptchaVerifyResult::success()));

    mock_rate_limit
        .expect_check()
        .returning(|_| Ok(RateLimitResult { allowed: true, current_count: 1, retry_after: None }));

    mock_repo
        .expect_find_pending_by_address()
        .returning(|_, _| Ok(None));

    mock_repo
        .expect_save()
        .returning(|_| Ok(()));

    mock_tx
        .expect_send_payout()
        .returning(|_, _, _, _| Ok(TransactionId::new("tx123".to_string())));

    mock_repo
        .expect_update()
        .returning(|_| Ok(()));

    let service = ClaimService::new(
        Arc::new(mock_repo),
        Arc::new(mock_tx),
        Arc::new(mock_rate_limit),
        Arc::new(mock_captcha),
        // ... other dependencies
    );

    let request = create_test_request();
    let result = service.process_claim(request).await;

    assert!(result.is_ok());
    let response = result.unwrap();
    assert_eq!(response.status, ClaimStatus::Completed);
    assert!(response.transaction_id.is_some());
}

#[tokio::test]
async fn test_process_claim_rate_limited() {
    let mut mock_rate_limit = MockRateLimiter::new();
    mock_rate_limit
        .expect_check()
        .returning(|_| Ok(RateLimitResult {
            allowed: false,
            current_count: 10,
            retry_after: Some(Duration::from_secs(3600)),
        }));

    // ... setup other mocks

    let result = service.process_claim(create_test_request()).await;

    assert!(result.is_err());
    assert!(matches!(result.unwrap_err(), ClaimError::RateLimitExceeded { .. }));
}

#[tokio::test]
async fn test_process_claim_captcha_failed() {
    let mut mock_captcha = MockCaptchaVerifier::new();
    mock_captcha
        .expect_verify()
        .returning(|_, _| Ok(CaptchaVerifyResult::failure(vec!["invalid-token".to_string()])));

    // ... setup other mocks

    let result = service.process_claim(create_test_request()).await;

    assert!(result.is_err());
    assert!(matches!(result.unwrap_err(), ClaimError::CaptchaFailed(_)));
}

#[tokio::test]
async fn test_process_claim_tx_failed_marks_claim_failed() {
    let mut mock_tx = MockTxService::new();
    mock_tx
        .expect_send_payout()
        .returning(|_, _, _, _| Err(KaspaNodeError::RpcError("Node unavailable".to_string())));

    // ... setup other mocks with success

    let result = service.process_claim(create_test_request()).await;

    assert!(result.is_err());
    // Verify claim was saved as failed
}

#[tokio::test]
async fn test_idempotency_returns_existing_claim() {
    let mut mock_repo = MockClaimRepo::new();

    let existing_claim = Claim::new(/* ... */);
    mock_repo
        .expect_find_by_idempotency_key()
        .returning(move |_| Ok(Some(existing_claim.clone())));

    let request = ClaimRequest {
        idempotency_key: Some("idempotency-123".to_string()),
        ..create_test_request()
    };

    let result = service.process_claim(request).await;

    assert!(result.is_ok());
    // Verify TX service was NOT called
}
```

---

### TEST-8.3: Infrastructure Layer Tests

#### SeaOrmClaimRepository Tests

**Файл:** `src/features/claim/infrastructure/persistence/repository_test.rs`

```rust
use sea_orm::{DatabaseBackend, MockDatabase, MockExecResult};

#[tokio::test]
async fn test_save_claim() {
    let db = MockDatabase::new(DatabaseBackend::Postgres)
        .append_exec_results([MockExecResult {
            last_insert_id: 1,
            rows_affected: 1,
        }])
        .into_connection();

    let repo = SeaOrmClaimRepository::new(Arc::new(db));

    let claim = create_test_claim();
    let result = repo.save(&claim).await;

    assert!(result.is_ok());
}

#[tokio::test]
async fn test_find_by_id() {
    let claim_model = claims::Model {
        id: Uuid::new_v4(),
        wallet_address: "kaspadev:test".to_string(),
        amount: 1_000_000_000,
        network: "devnet".to_string(),
        status: "completed".to_string(),
        transaction_id: Some("tx123".to_string()),
        ip_address: "127.0.0.1".to_string(),
        created_at: Utc::now(),
        completed_at: Some(Utc::now()),
        version: 1,
    };

    let db = MockDatabase::new(DatabaseBackend::Postgres)
        .append_query_results([[claim_model]])
        .into_connection();

    let repo = SeaOrmClaimRepository::new(Arc::new(db));

    let result = repo.find_by_id(&ClaimId::from_uuid(claim_model.id)).await;

    assert!(result.is_ok());
    let claim = result.unwrap();
    assert!(claim.is_some());
}

#[tokio::test]
async fn test_concurrent_update_fails() {
    // Simulate optimistic locking failure
    let db = MockDatabase::new(DatabaseBackend::Postgres)
        .append_exec_results([MockExecResult {
            last_insert_id: 0,
            rows_affected: 0, // No rows updated = concurrent modification
        }])
        .append_query_results([[claims::Model { /* existing */ }]])
        .into_connection();

    let repo = SeaOrmClaimRepository::new(Arc::new(db));

    let mut claim = create_test_claim();
    claim.complete(TransactionId::new("tx123".to_string())).unwrap();

    let result = repo.update(&claim).await;

    assert!(result.is_err());
    assert!(matches!(result.unwrap_err(), RepositoryError::ConcurrentModification(_)));
}
```

#### TransactionBuilder Tests

**Файл:** `src/features/claim/infrastructure/kaspa/tx_builder_test.rs`

```rust
#[cfg(test)]
mod tests {
    use super::*;

    fn create_test_utxo(amount: u64, daa_score: u64) -> UtxoEntry {
        UtxoEntry {
            outpoint: Outpoint {
                transaction_id: "tx123".to_string(),
                index: 0,
            },
            utxo_entry: UtxoEntryData {
                amount,
                script_public_key: vec![],
                block_daa_score: daa_score,
                is_coinbase: false,
            },
        }
    }

    #[test]
    fn test_select_utxos_sufficient() {
        let builder = TransactionBuilder::new(/* ... */);

        let utxos = vec![
            create_test_utxo(100_000_000, 1000),
            create_test_utxo(200_000_000, 1001),
        ];

        let amount = Amount::from_sompi(150_000_000);
        let result = builder.select_utxos(&utxos, amount, 1000);

        assert!(result.is_ok());
        let selected = result.unwrap();
        assert!(!selected.is_empty());
    }

    #[test]
    fn test_select_utxos_insufficient() {
        let builder = TransactionBuilder::new(/* ... */);

        let utxos = vec![create_test_utxo(100_000_000, 1000)];

        let amount = Amount::from_sompi(200_000_000);
        let result = builder.select_utxos(&utxos, amount, 1000);

        assert!(result.is_err());
        assert!(matches!(result.unwrap_err(), TxBuilderError::InsufficientFunds { .. }));
    }

    #[test]
    fn test_dust_amount_rejected() {
        let builder = TransactionBuilder::new(/* ... */);

        let utxos = vec![create_test_utxo(100_000_000, 1000)];
        let amount = Amount::from_sompi(100); // Dust

        let result = builder.build_payout(
            &WalletAddress::new_unchecked("kaspadev:test".to_string()),
            amount,
            &utxos,
        );

        assert!(result.is_err());
        assert!(matches!(result.unwrap_err(), TxBuilderError::DustAmount { .. }));
    }

    #[test]
    fn test_fee_calculation() {
        let builder = TransactionBuilder::new(/* ... */);

        let fee = builder.calculate_fee(2, 2); // 2 inputs, 2 outputs

        assert!(fee >= 1000); // Minimum fee
    }

    #[test]
    fn test_utxo_spendability_coinbase() {
        let builder = TransactionBuilder::new(/* ... */);
        let current_daa = 1200;

        // Coinbase with enough confirmations
        let mature = UtxoEntry {
            utxo_entry: UtxoEntryData {
                block_daa_score: 1000,
                is_coinbase: true,
                ..Default::default()
            },
            ..Default::default()
        };
        assert!(builder.is_utxo_spendable(&mature, current_daa));

        // Coinbase without enough confirmations
        let immature = UtxoEntry {
            utxo_entry: UtxoEntryData {
                block_daa_score: 1150,
                is_coinbase: true,
                ..Default::default()
            },
            ..Default::default()
        };
        assert!(!builder.is_utxo_spendable(&immature, current_daa));

        // Non-coinbase always spendable
        let regular = UtxoEntry {
            utxo_entry: UtxoEntryData {
                block_daa_score: 1199,
                is_coinbase: false,
                ..Default::default()
            },
            ..Default::default()
        };
        assert!(builder.is_utxo_spendable(&regular, current_daa));
    }
}
```

---

## Integration Tests

### TEST-8.4: API Integration Tests

**Файл:** `tests/api_integration_tests.rs`

```rust
use axum_test::TestServer;
use qaspa_faucet::api::build_dev_router;

async fn create_test_server() -> TestServer {
    let app = build_dev_router();
    TestServer::new(app).unwrap()
}

#[tokio::test]
async fn test_claim_endpoint_success() {
    let server = create_test_server().await;

    let response = server
        .post("/api/v1/devnet/claim")
        .json(&json!({
            "address": "kaspadev:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
            "captcha_token": "valid_token"
        }))
        .await;

    response.assert_status_ok();

    let body: serde_json::Value = response.json();
    assert!(body["success"].as_bool().unwrap());
    assert!(body["data"]["transaction_id"].is_string());
}

#[tokio::test]
async fn test_claim_endpoint_invalid_address() {
    let server = create_test_server().await;

    let response = server
        .post("/api/v1/devnet/claim")
        .json(&json!({
            "address": "invalid_address",
            "captcha_token": "valid_token"
        }))
        .await;

    response.assert_status_bad_request();

    let body: serde_json::Value = response.json();
    assert!(!body["success"].as_bool().unwrap());
    assert!(body["error"]["code"].as_str().unwrap().contains("INVALID"));
}

#[tokio::test]
async fn test_claim_endpoint_wrong_network() {
    let server = create_test_server().await;

    // Mainnet address on devnet endpoint
    let response = server
        .post("/api/v1/devnet/claim")
        .json(&json!({
            "address": "kaspa:qz0s...", // Mainnet address
            "captcha_token": "valid_token"
        }))
        .await;

    response.assert_status_bad_request();
}

#[tokio::test]
async fn test_claim_endpoint_missing_captcha() {
    let server = create_test_server().await;

    let response = server
        .post("/api/v1/devnet/claim")
        .json(&json!({
            "address": "kaspadev:test..."
            // Missing captcha_token
        }))
        .await;

    response.assert_status_bad_request();
}

#[tokio::test]
async fn test_status_endpoint() {
    let server = create_test_server().await;

    let response = server.get("/api/v1/devnet/status").await;

    response.assert_status_ok();

    let body: serde_json::Value = response.json();
    assert!(body["balance"].is_number());
    assert!(body["enabled"].is_boolean());
}

#[tokio::test]
async fn test_rate_limiting() {
    let server = create_test_server().await;

    // Make many requests
    for _ in 0..50 {
        let _ = server.get("/api/v1/devnet/status").await;
    }

    // Should be rate limited
    let response = server.get("/api/v1/devnet/status").await;
    response.assert_status(StatusCode::TOO_MANY_REQUESTS);
}

#[tokio::test]
async fn test_cors_headers() {
    let server = create_test_server().await;

    let response = server
        .get("/api/v1/devnet/status")
        .add_header("Origin", "https://faucet.qaspa.org")
        .await;

    assert!(response.headers().contains_key("access-control-allow-origin"));
}

#[tokio::test]
async fn test_security_headers() {
    let server = create_test_server().await;

    let response = server.get("/health").await;

    assert_eq!(
        response.headers().get("x-frame-options").unwrap(),
        "DENY"
    );
    assert_eq!(
        response.headers().get("x-content-type-options").unwrap(),
        "nosniff"
    );
}
```

### TEST-8.5: Database Integration Tests

**Файл:** `tests/db_integration_tests.rs`

```rust
use sqlx::PgPool;
use testcontainers::{clients::Cli, images::postgres::Postgres};

async fn setup_test_db() -> PgPool {
    let docker = Cli::default();
    let postgres = docker.run(Postgres::default());

    let port = postgres.get_host_port_ipv4(5432);
    let url = format!("postgres://postgres:postgres@localhost:{}/postgres", port);

    let pool = PgPool::connect(&url).await.unwrap();

    // Run migrations
    sqlx::migrate!("./migration").run(&pool).await.unwrap();

    pool
}

#[tokio::test]
async fn test_claim_repository_save_and_find() {
    let pool = setup_test_db().await;
    let repo = SeaOrmClaimRepository::new(Arc::new(pool));

    let claim = Claim::new(/* ... */);
    repo.save(&claim).await.unwrap();

    let found = repo.find_by_id(claim.id()).await.unwrap();
    assert!(found.is_some());
    assert_eq!(found.unwrap().id(), claim.id());
}

#[tokio::test]
async fn test_claim_repository_optimistic_locking() {
    let pool = setup_test_db().await;
    let repo = SeaOrmClaimRepository::new(Arc::new(pool.clone()));

    let mut claim = Claim::new(/* ... */);
    repo.save(&claim).await.unwrap();

    // Simulate concurrent update
    let mut claim2 = repo.find_by_id(claim.id()).await.unwrap().unwrap();

    // First update succeeds
    claim.complete(TransactionId::new("tx1".to_string())).unwrap();
    repo.update(&claim).await.unwrap();

    // Second update should fail
    claim2.complete(TransactionId::new("tx2".to_string())).unwrap();
    let result = repo.update(&claim2).await;

    assert!(result.is_err());
}
```

---

## Test Coverage Goals

### Чек-лист по покрытию

#### Domain Layer (цель: 90%)
- [ ] Amount: все методы + edge cases
- [ ] WalletAddress: валидация, network detection
- [ ] ClaimId, TransactionId, NetworkId
- [ ] Claim entity: state machine, events
- [ ] Domain errors

#### Application Layer (цель: 80%)
- [ ] ClaimService: success path
- [ ] ClaimService: all error paths
- [ ] ClaimService: idempotency
- [ ] RateLimitService: allow/deny
- [ ] TransactionService: success/failure

#### Infrastructure Layer (цель: 70%)
- [ ] SeaOrmClaimRepository: CRUD
- [ ] SeaOrmClaimRepository: concurrent updates
- [ ] RedisCache: get/set/incr
- [ ] RedisRateLimiter: atomic operations
- [ ] TransactionBuilder: UTXO selection, fees
- [ ] KaspaNodeClient: mocked RPC

#### Presentation Layer (цель: 60%)
- [ ] ClaimRequest validation
- [ ] ClientIp extraction
- [ ] Error response format
- [ ] Security headers

#### Integration (цель: 20+ tests)
- [ ] Full claim flow
- [ ] Rate limiting
- [ ] CORS
- [ ] Security headers
- [ ] Invalid requests
- [ ] Database persistence
- [ ] Redis operations

---

## Команды для запуска тестов

```bash
# Все unit тесты
cargo test --lib

# С покрытием (требуется cargo-tarpaulin)
cargo tarpaulin --out Html --output-dir coverage

# Только domain тесты
cargo test --lib -- domain

# Только application тесты
cargo test --lib -- application

# Integration тесты (требуется Docker)
cargo test --test '*'

# С verbose output
cargo test -- --nocapture

# Конкретный тест
cargo test test_process_claim_success

# Benchmark тесты (если есть)
cargo bench
```

---

## CI Configuration

**Файл:** `.github/workflows/test.yml`

```yaml
name: Tests

on:
  push:
    branches: [master, develop]
  pull_request:
    branches: [master]

jobs:
  test:
    runs-on: ubuntu-latest

    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_PASSWORD: postgres
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

      redis:
        image: redis:7
        ports:
          - 6379:6379
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - uses: actions/checkout@v4

      - name: Install Rust
        uses: dtolnay/rust-toolchain@stable

      - name: Cache cargo
        uses: Swatinem/rust-cache@v2

      - name: Run clippy
        run: cargo clippy --all-targets -- -D warnings

      - name: Run tests
        env:
          DATABASE_URL: postgres://postgres:postgres@localhost:5432/postgres
          REDIS_URL: redis://localhost:6379
        run: cargo test --all-targets

      - name: Run coverage
        uses: taiki-e/install-action@cargo-tarpaulin
      - run: cargo tarpaulin --out Xml

      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          file: cobertura.xml
```

---

## Чек-лист выполнения

- [ ] TEST-8.1: Domain layer unit tests
- [ ] TEST-8.2: Application layer tests with mocks
- [ ] TEST-8.3: Infrastructure tests
- [ ] TEST-8.4: API integration tests
- [ ] TEST-8.5: Database integration tests
- [ ] CI/CD configuration
- [ ] Coverage report setup
- [ ] Documentation

## Цели покрытия

| Layer | Текущее | Цель | Статус |
|-------|---------|------|--------|
| Domain | ~60% | 90% | 🔄 |
| Application | ~20% | 80% | 🔄 |
| Infrastructure | ~15% | 70% | 🔄 |
| Presentation | ~5% | 60% | 🔄 |
| **ОБЩЕЕ** | **~30%** | **70%** | 🔄 |
