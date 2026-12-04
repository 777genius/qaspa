# Итерация 8: Testing

## Цель

Добавить тесты:
- Unit tests для domain layer
- Unit tests для application layer (с моками)
- Integration tests для API
- Test utilities и fixtures

## Результат

- Хорошее покрытие тестами
- Моки для внешних зависимостей
- CI-ready тесты

---

## Шаги

### 8.1 Создать Test Utilities

**Файл:** `src/lib.rs` (добавить test module)

```rust
#[cfg(test)]
pub mod tests {
    pub mod fixtures;
    pub mod mocks;
}
```

**Файл:** `src/tests/fixtures.rs`

```rust
//! Test fixtures and helpers

use std::net::IpAddr;

use crate::shared::domain::value_objects::{Amount, NetworkId, WalletAddress};

/// Create test wallet address
pub fn test_address(network: &str) -> WalletAddress {
    let prefix = match network {
        "mainnet" => "kaspa",
        "testnet" | "testnet-10" => "kaspatest",
        "devnet" => "kaspadev",
        _ => "kaspadev",
    };

    // Valid Kaspa address format (simplified for tests)
    let address = format!(
        "{}:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
        prefix
    );

    WalletAddress::new_unchecked(address)
}

/// Create test amount
pub fn test_amount(sompi: u64) -> Amount {
    Amount::from_sompi(sompi)
}

/// Create test IP
pub fn test_ip() -> IpAddr {
    "192.168.1.100".parse().unwrap()
}

/// Create test network ID
pub fn test_network_id() -> NetworkId {
    NetworkId::Devnet
}
```

**Файл:** `src/tests/mocks.rs`

```rust
//! Mock implementations for testing

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::Mutex;

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use shaku::Interface;

use crate::features::captcha::application::ports::{CaptchaError, CaptchaVerifierPort};
use crate::features::claim::application::ports::{
    KaspaNodeError, KaspaNodePort, NetworkInfo, Outpoint, SignedTransaction, UtxoEntry,
};
use crate::features::claim::domain::{Claim, ClaimError, ClaimId, ClaimRepository};
use crate::shared::application::ports::{CacheError, CachePort, EventError, EventPublisher};
use crate::shared::domain::events::DomainEvent;
use crate::shared::domain::value_objects::{Amount, NetworkId, TransactionId, WalletAddress};

// === Mock Claim Repository ===

pub struct MockClaimRepository {
    claims: Mutex<HashMap<String, Claim>>,
}

impl MockClaimRepository {
    pub fn new() -> Self {
        Self {
            claims: Mutex::new(HashMap::new()),
        }
    }
}

impl Interface for MockClaimRepository {}

#[async_trait]
impl ClaimRepository for MockClaimRepository {
    async fn save(&self, claim: &Claim) -> Result<(), ClaimError> {
        let mut claims = self.claims.lock().unwrap();
        claims.insert(claim.id().to_string(), claim.clone());
        Ok(())
    }

    async fn find_by_id(&self, id: &ClaimId) -> Result<Option<Claim>, ClaimError> {
        let claims = self.claims.lock().unwrap();
        Ok(claims.get(&id.to_string()).cloned())
    }

    async fn find_by_address(
        &self,
        address: &WalletAddress,
        _network: &NetworkId,
        limit: u32,
    ) -> Result<Vec<Claim>, ClaimError> {
        let claims = self.claims.lock().unwrap();
        let result: Vec<Claim> = claims
            .values()
            .filter(|c| c.wallet_address().as_str() == address.as_str())
            .take(limit as usize)
            .cloned()
            .collect();
        Ok(result)
    }

    async fn count_by_address_since(
        &self,
        address: &WalletAddress,
        _network: &NetworkId,
        since: DateTime<Utc>,
    ) -> Result<u64, ClaimError> {
        let claims = self.claims.lock().unwrap();
        let count = claims
            .values()
            .filter(|c| {
                c.wallet_address().as_str() == address.as_str() && c.created_at() >= since
            })
            .count();
        Ok(count as u64)
    }

    async fn count_by_ip_since(
        &self,
        ip: IpAddr,
        _network: &NetworkId,
        since: DateTime<Utc>,
    ) -> Result<u64, ClaimError> {
        let claims = self.claims.lock().unwrap();
        let count = claims
            .values()
            .filter(|c| c.ip_address() == ip && c.created_at() >= since)
            .count();
        Ok(count as u64)
    }
}

// === Mock Kaspa Node ===

pub struct MockKaspaNode {
    pub balance: u64,
    pub should_fail: bool,
}

impl MockKaspaNode {
    pub fn new(balance: u64) -> Self {
        Self {
            balance,
            should_fail: false,
        }
    }

    pub fn failing() -> Self {
        Self {
            balance: 0,
            should_fail: true,
        }
    }
}

impl Interface for MockKaspaNode {}

#[async_trait]
impl KaspaNodePort for MockKaspaNode {
    async fn get_utxos(&self, _address: &WalletAddress) -> Result<Vec<UtxoEntry>, KaspaNodeError> {
        if self.should_fail {
            return Err(KaspaNodeError::RpcError("Mock failure".to_string()));
        }

        Ok(vec![UtxoEntry {
            outpoint: Outpoint {
                transaction_id: "abc123".to_string(),
                index: 0,
            },
            amount: Amount::from_sompi(self.balance),
            script_public_key: vec![],
            block_daa_score: 1000,
            is_coinbase: false,
        }])
    }

    async fn get_balance(&self, _address: &WalletAddress) -> Result<Amount, KaspaNodeError> {
        if self.should_fail {
            return Err(KaspaNodeError::RpcError("Mock failure".to_string()));
        }
        Ok(Amount::from_sompi(self.balance))
    }

    async fn submit_transaction(
        &self,
        _tx: SignedTransaction,
    ) -> Result<TransactionId, KaspaNodeError> {
        if self.should_fail {
            return Err(KaspaNodeError::TransactionRejected("Mock failure".to_string()));
        }
        Ok(TransactionId::new("mock_tx_123456"))
    }

    async fn get_network_info(&self) -> Result<NetworkInfo, KaspaNodeError> {
        Ok(NetworkInfo {
            network_id: "devnet".to_string(),
            is_synced: true,
            block_count: 1000,
            header_count: 1000,
        })
    }

    async fn is_healthy(&self) -> bool {
        !self.should_fail
    }
}

// === Mock Cache ===

pub struct MockCache {
    data: Mutex<HashMap<String, String>>,
}

impl MockCache {
    pub fn new() -> Self {
        Self {
            data: Mutex::new(HashMap::new()),
        }
    }
}

impl Interface for MockCache {}

#[async_trait]
impl CachePort for MockCache {
    async fn get(&self, key: &str) -> Result<Option<String>, CacheError> {
        let data = self.data.lock().unwrap();
        Ok(data.get(key).cloned())
    }

    async fn set(
        &self,
        key: &str,
        value: &str,
        _ttl: std::time::Duration,
    ) -> Result<(), CacheError> {
        let mut data = self.data.lock().unwrap();
        data.insert(key.to_string(), value.to_string());
        Ok(())
    }

    async fn delete(&self, key: &str) -> Result<(), CacheError> {
        let mut data = self.data.lock().unwrap();
        data.remove(key);
        Ok(())
    }

    async fn incr(&self, key: &str) -> Result<i64, CacheError> {
        let mut data = self.data.lock().unwrap();
        let value = data
            .get(key)
            .and_then(|v| v.parse::<i64>().ok())
            .unwrap_or(0)
            + 1;
        data.insert(key.to_string(), value.to_string());
        Ok(value)
    }

    async fn incr_with_expiry(
        &self,
        key: &str,
        _ttl: std::time::Duration,
    ) -> Result<i64, CacheError> {
        self.incr(key).await
    }

    async fn exists(&self, key: &str) -> Result<bool, CacheError> {
        let data = self.data.lock().unwrap();
        Ok(data.contains_key(key))
    }

    async fn ttl(&self, _key: &str) -> Result<Option<std::time::Duration>, CacheError> {
        Ok(Some(std::time::Duration::from_secs(3600)))
    }
}

// === Mock Captcha Verifier ===

pub struct MockCaptchaVerifier {
    pub should_pass: bool,
}

impl MockCaptchaVerifier {
    pub fn passing() -> Self {
        Self { should_pass: true }
    }

    pub fn failing() -> Self {
        Self { should_pass: false }
    }
}

impl Interface for MockCaptchaVerifier {}

#[async_trait]
impl CaptchaVerifierPort for MockCaptchaVerifier {
    async fn verify(&self, _token: &str, _ip: Option<IpAddr>) -> Result<bool, CaptchaError> {
        Ok(self.should_pass)
    }
}

// === Mock Event Publisher ===

pub struct MockEventPublisher {
    events: Mutex<Vec<String>>,
}

impl MockEventPublisher {
    pub fn new() -> Self {
        Self {
            events: Mutex::new(Vec::new()),
        }
    }

    pub fn get_events(&self) -> Vec<String> {
        self.events.lock().unwrap().clone()
    }
}

impl Interface for MockEventPublisher {}

#[async_trait]
impl EventPublisher for MockEventPublisher {
    async fn publish<E: DomainEvent + Send + 'static>(&self, event: E) -> Result<(), EventError> {
        let mut events = self.events.lock().unwrap();
        events.push(event.event_type().to_string());
        Ok(())
    }

    async fn publish_all<E: DomainEvent + Send + 'static>(
        &self,
        events: Vec<E>,
    ) -> Result<(), EventError> {
        for event in events {
            self.publish(event).await?;
        }
        Ok(())
    }
}
```

---

### 8.2 Domain Layer Tests

**Файл:** `src/shared/domain/value_objects/wallet_address.rs` (добавить тесты)

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_valid_mainnet_address() {
        let result = WalletAddress::new(
            "kaspa:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e"
        );
        assert!(result.is_ok());
        assert_eq!(result.unwrap().network_prefix(), "kaspa");
    }

    #[test]
    fn test_valid_testnet_address() {
        let result = WalletAddress::new(
            "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e"
        );
        assert!(result.is_ok());
        assert_eq!(result.unwrap().network_prefix(), "kaspatest");
    }

    #[test]
    fn test_valid_devnet_address() {
        let result = WalletAddress::new(
            "kaspadev:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e"
        );
        assert!(result.is_ok());
        assert_eq!(result.unwrap().network_prefix(), "kaspadev");
    }

    #[test]
    fn test_invalid_prefix() {
        let result = WalletAddress::new("bitcoin:someaddress");
        assert!(matches!(result, Err(WalletAddressError::InvalidPrefix)));
    }

    #[test]
    fn test_too_short() {
        let result = WalletAddress::new("kaspa:short");
        assert!(matches!(result, Err(WalletAddressError::InvalidLength)));
    }
}
```

**Файл:** `src/shared/domain/value_objects/amount.rs` (добавить тесты)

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
    fn test_from_kaspa() {
        let amount = Amount::from_kaspa(10);
        assert_eq!(amount.as_sompi(), 1_000_000_000);
        assert_eq!(amount.as_kaspa(), 10.0);
    }

    #[test]
    fn test_checked_add() {
        let a = Amount::from_sompi(100);
        let b = Amount::from_sompi(200);
        let result = a.checked_add(b);
        assert_eq!(result.unwrap().as_sompi(), 300);
    }

    #[test]
    fn test_checked_sub() {
        let a = Amount::from_sompi(300);
        let b = Amount::from_sompi(100);
        let result = a.checked_sub(b);
        assert_eq!(result.unwrap().as_sompi(), 200);
    }

    #[test]
    fn test_checked_sub_overflow() {
        let a = Amount::from_sompi(100);
        let b = Amount::from_sompi(200);
        let result = a.checked_sub(b);
        assert!(result.is_none());
    }
}
```

---

### 8.3 Claim Domain Tests

**Файл:** `src/features/claim/domain/claim.rs` (добавить тесты)

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use crate::tests::fixtures::{test_address, test_amount, test_ip, test_network_id};

    #[test]
    fn test_create_new_claim() {
        let claim = Claim::new(
            test_address("devnet"),
            test_amount(1000000000),
            test_network_id(),
            test_ip(),
        );

        assert!(matches!(claim.status(), ClaimStatus::Pending));
        assert!(claim.transaction_id().is_none());
        assert!(claim.completed_at().is_none());
    }

    #[test]
    fn test_claim_state_transitions() {
        let mut claim = Claim::new(
            test_address("devnet"),
            test_amount(1000000000),
            test_network_id(),
            test_ip(),
        );

        // Pending -> Processing
        assert!(claim.start_processing().is_ok());
        assert!(matches!(claim.status(), ClaimStatus::Processing));

        // Processing -> Submitted
        let tx_id = TransactionId::new("tx_123");
        assert!(claim.mark_submitted(tx_id).is_ok());
        assert!(matches!(claim.status(), ClaimStatus::Submitted));

        // Submitted -> Completed
        assert!(claim.complete().is_ok());
        assert!(matches!(claim.status(), ClaimStatus::Completed));
        assert!(claim.completed_at().is_some());
    }

    #[test]
    fn test_invalid_state_transition() {
        let mut claim = Claim::new(
            test_address("devnet"),
            test_amount(1000000000),
            test_network_id(),
            test_ip(),
        );

        // Cannot complete from pending
        let result = claim.complete();
        assert!(result.is_err());
    }

    #[test]
    fn test_claim_failure() {
        let mut claim = Claim::new(
            test_address("devnet"),
            test_amount(1000000000),
            test_network_id(),
            test_ip(),
        );

        claim.start_processing().unwrap();
        assert!(claim.fail("Network error".to_string()).is_ok());
        assert!(matches!(claim.status(), ClaimStatus::Failed(_)));
    }

    #[test]
    fn test_claim_rejection() {
        let mut claim = Claim::new(
            test_address("devnet"),
            test_amount(1000000000),
            test_network_id(),
            test_ip(),
        );

        assert!(claim.reject("Rate limit".to_string()).is_ok());
        assert!(matches!(claim.status(), ClaimStatus::Rejected(_)));
    }
}
```

---

### 8.4 Integration Tests

**Файл:** `tests/api_tests.rs`

```rust
//! API Integration Tests

use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use tower::ServiceExt;

use qaspa_faucet::api::build_dev_router;

#[tokio::test]
async fn test_health_endpoint() {
    let app = build_dev_router();

    let response = app
        .oneshot(Request::builder().uri("/health").body(Body::empty()).unwrap())
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
}

#[tokio::test]
async fn test_ready_endpoint() {
    let app = build_dev_router();

    let response = app
        .oneshot(Request::builder().uri("/ready").body(Body::empty()).unwrap())
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
}

#[tokio::test]
async fn test_not_found() {
    let app = build_dev_router();

    let response = app
        .oneshot(
            Request::builder()
                .uri("/nonexistent")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}
```

**Файл:** `tests/claim_tests.rs`

```rust
//! Claim Feature Integration Tests

use std::sync::Arc;

use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use tower::ServiceExt;

use qaspa_faucet::features::claim::application::commands::{
    ClaimFundsCommand, ClaimFundsHandler, ClaimFundsHandlerPort,
};
use qaspa_faucet::tests::fixtures::{test_address, test_ip};
use qaspa_faucet::tests::mocks::{
    MockCache, MockCaptchaVerifier, MockClaimRepository, MockEventPublisher, MockKaspaNode,
};

// TODO: Add more integration tests with full DI setup
```

---

### 8.5 Добавить dev-dependencies

**Файл:** `Cargo.toml` (обновить dev-dependencies)

```toml
[dev-dependencies]
axum-test = "16"
mockall = "0.13"
tokio-test = "0.4"
test-case = "3.3"
pretty_assertions = "1.4"
```

---

## Запуск тестов

```bash
# Запустить все тесты
cargo test

# Запустить с выводом
cargo test -- --nocapture

# Запустить конкретный тест
cargo test test_valid_mainnet_address

# Запустить тесты для модуля
cargo test claim::domain

# Запустить integration тесты
cargo test --test api_tests
```

---

## Checklist

- [ ] Test utilities созданы (fixtures, mocks)
- [ ] MockClaimRepository создан
- [ ] MockKaspaNode создан
- [ ] MockCache создан
- [ ] MockCaptchaVerifier создан
- [ ] MockEventPublisher создан
- [ ] WalletAddress tests написаны
- [ ] Amount tests написаны
- [ ] Claim entity tests написаны
- [ ] API integration tests написаны
- [ ] `cargo test` проходит

---

## Следующий шаг

→ Перейти к `09-deployment.md`
