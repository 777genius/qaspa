# Fix Plan: Iteration 2 - Domain Layer

## Обзор проблем

| Категория | CRITICAL | HIGH | MEDIUM | LOW |
|-----------|----------|------|--------|-----|
| Value Objects | 2 | 1 | 1 | 0 |
| Domain Events | 0 | 1 | 1 | 0 |
| Aggregates | 1 | 1 | 0 | 0 |
| **ИТОГО** | **3** | **3** | **2** | **0** |

---

## CRITICAL Fixes

### FIX-2.1: Amount.from_kaspa() overflow risk

**Проблема:** Умножение на SOMPI_PER_KASPA может вызвать overflow

**Файл:** `src/shared/domain/value_objects/amount.rs`

**ДО:**
```rust
pub fn from_kaspa(kaspa: f64) -> Self {
    let sompi = (kaspa * SOMPI_PER_KASPA as f64) as u64;
    Self(sompi)
}
```

**Проблемы:**
1. Overflow при большом kaspa
2. Потеря точности при конвертации f64 → u64
3. Отрицательные значения станут огромными u64

**ПОСЛЕ:**
```rust
use std::num::TryFromIntError;

/// Errors for Amount operations
#[derive(Debug, Clone, Error)]
pub enum AmountError {
    #[error("Amount overflow: value too large")]
    Overflow,

    #[error("Amount underflow: value is negative")]
    Negative,

    #[error("Invalid float value: {0}")]
    InvalidFloat(String),
}

impl Amount {
    /// Create Amount from KASPA (whole units).
    ///
    /// # Errors
    /// Returns error if value is negative, NaN, infinite, or would overflow.
    pub fn from_kaspa(kaspa: f64) -> Result<Self, AmountError> {
        // Check for special float values
        if kaspa.is_nan() {
            return Err(AmountError::InvalidFloat("NaN".to_string()));
        }
        if kaspa.is_infinite() {
            return Err(AmountError::InvalidFloat("Infinite".to_string()));
        }
        if kaspa < 0.0 {
            return Err(AmountError::Negative);
        }

        // Check for overflow before multiplication
        let max_kaspa = (u64::MAX / SOMPI_PER_KASPA) as f64;
        if kaspa > max_kaspa {
            return Err(AmountError::Overflow);
        }

        let sompi = (kaspa * SOMPI_PER_KASPA as f64).round() as u64;
        Ok(Self(sompi))
    }

    /// Create Amount from KASPA, panics on invalid input.
    /// Use only for constants and tests.
    #[cfg(test)]
    pub fn from_kaspa_unchecked(kaspa: f64) -> Self {
        Self::from_kaspa(kaspa).expect("Invalid kaspa amount")
    }

    /// Checked addition
    pub fn checked_add(self, other: Self) -> Option<Self> {
        self.0.checked_add(other.0).map(Self)
    }

    /// Checked subtraction
    pub fn checked_sub(self, other: Self) -> Option<Self> {
        self.0.checked_sub(other.0).map(Self)
    }

    /// Checked multiplication
    pub fn checked_mul(self, factor: u64) -> Option<Self> {
        self.0.checked_mul(factor).map(Self)
    }
}
```

**Обновить все места использования:**
```rust
// ДО:
let amount = Amount::from_kaspa(1.5);

// ПОСЛЕ:
let amount = Amount::from_kaspa(1.5)?;
// или для тестов:
let amount = Amount::from_kaspa(1.5).unwrap();
```

---

### FIX-2.2: WalletAddress validation too weak

**Проблема:** Нет проверки checksum, только regex

**Файл:** `src/shared/domain/value_objects/wallet_address.rs`

**ДО:**
```rust
impl WalletAddress {
    pub fn new(address: String) -> Result<Self, DomainError> {
        // Simple validation - just check prefix and length
        let valid_prefixes = ["kaspa:", "kaspatest:", "kaspadev:", "kaspasim:"];

        if !valid_prefixes.iter().any(|p| address.starts_with(p)) {
            return Err(DomainError::invalid_address(
                "Address must start with kaspa:, kaspatest:, kaspadev:, or kaspasim:",
            ));
        }

        if address.len() < 20 || address.len() > 100 {
            return Err(DomainError::invalid_address("Invalid address length"));
        }

        Ok(Self(address))
    }
}
```

**ПОСЛЕ:**
```rust
use kaspa_addresses::Address;

impl WalletAddress {
    /// Create a new validated wallet address.
    ///
    /// Validates:
    /// - Correct prefix for network
    /// - Valid bech32 encoding
    /// - Valid checksum
    /// - Correct payload length
    pub fn new(address: String) -> Result<Self, DomainError> {
        // Use kaspa-addresses for full validation
        let parsed: Address = address.parse()
            .map_err(|e| DomainError::invalid_address(format!("Invalid address: {}", e)))?;

        // Additional checks
        Self::validate_address(&parsed)?;

        Ok(Self(address))
    }

    /// Create without validation (for internal use only).
    /// WARNING: Use only when address is known to be valid.
    pub(crate) fn new_unchecked(address: String) -> Self {
        Self(address)
    }

    fn validate_address(addr: &Address) -> Result<(), DomainError> {
        // Check payload length (P2PK = 32 bytes, P2SH = 32 bytes)
        let payload_len = addr.payload.len();
        if payload_len != 32 {
            return Err(DomainError::invalid_address(
                format!("Invalid payload length: {} (expected 32)", payload_len)
            ));
        }

        Ok(())
    }

    /// Get network prefix from address
    pub fn network_prefix(&self) -> &str {
        self.0.split(':').next().unwrap_or("")
    }

    /// Check if address belongs to specified network
    pub fn is_for_network(&self, network: &str) -> bool {
        match network {
            "mainnet" => self.0.starts_with("kaspa:"),
            "testnet" | "testnet-10" | "testnet-11" => self.0.starts_with("kaspatest:"),
            "devnet" => self.0.starts_with("kaspadev:"),
            "simnet" => self.0.starts_with("kaspasim:"),
            _ => false,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_valid_mainnet_address() {
        let addr = "kaspa:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e";
        assert!(WalletAddress::new(addr.to_string()).is_ok());
    }

    #[test]
    fn test_invalid_checksum() {
        let addr = "kaspa:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqinvalid";
        assert!(WalletAddress::new(addr.to_string()).is_err());
    }

    #[test]
    fn test_invalid_prefix() {
        let addr = "bitcoin:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e";
        assert!(WalletAddress::new(addr.to_string()).is_err());
    }

    #[test]
    fn test_network_detection() {
        let mainnet = WalletAddress::new_unchecked("kaspa:qzz...".to_string());
        assert!(mainnet.is_for_network("mainnet"));
        assert!(!mainnet.is_for_network("testnet"));
    }
}
```

---

### FIX-2.3: Claim aggregate doesn't generate events

**Проблема:** Aggregate Root должен генерировать Domain Events

**Файл:** `src/features/claim/domain/claim.rs`

**ДО:**
```rust
pub struct Claim {
    id: ClaimId,
    wallet_address: WalletAddress,
    amount: Amount,
    // ...
}

impl Claim {
    pub fn new(wallet_address: WalletAddress, amount: Amount, ...) -> Self {
        Self {
            id: ClaimId::new(),
            wallet_address,
            amount,
            // ...
        }
    }
}
```

**ПОСЛЕ:**
```rust
use crate::features::claim::domain::events::{
    ClaimEvent, ClaimRequestedEvent, ClaimApprovedEvent,
    ClaimCompletedEvent, ClaimFailedEvent
};

pub struct Claim {
    id: ClaimId,
    wallet_address: WalletAddress,
    amount: Amount,
    network: NetworkId,
    status: ClaimStatus,
    transaction_id: Option<TransactionId>,
    ip_address: IpAddr,
    created_at: DateTime<Utc>,
    completed_at: Option<DateTime<Utc>>,

    // Domain events accumulated during operations
    #[serde(skip)]
    events: Vec<ClaimEvent>,
}

impl Claim {
    /// Create a new pending claim.
    /// Generates ClaimRequested event.
    pub fn new(
        wallet_address: WalletAddress,
        amount: Amount,
        network: NetworkId,
        ip_address: IpAddr,
    ) -> Self {
        let id = ClaimId::new();
        let now = Utc::now();

        let mut claim = Self {
            id: id.clone(),
            wallet_address: wallet_address.clone(),
            amount,
            network: network.clone(),
            status: ClaimStatus::Pending,
            transaction_id: None,
            ip_address,
            created_at: now,
            completed_at: None,
            events: Vec::new(),
        };

        // Generate domain event
        claim.add_event(ClaimEvent::Requested(ClaimRequestedEvent {
            claim_id: id,
            address: wallet_address,
            amount,
            network,
            ip_address,
            timestamp: now,
        }));

        claim
    }

    /// Mark claim as approved (validation passed).
    pub fn approve(&mut self) -> Result<(), DomainError> {
        if self.status != ClaimStatus::Pending {
            return Err(DomainError::invalid_state(
                format!("Cannot approve claim in state: {:?}", self.status)
            ));
        }

        self.status = ClaimStatus::Approved;
        self.add_event(ClaimEvent::Approved(ClaimApprovedEvent {
            claim_id: self.id.clone(),
            timestamp: Utc::now(),
        }));

        Ok(())
    }

    /// Mark claim as completed with transaction ID.
    pub fn complete(&mut self, transaction_id: TransactionId) -> Result<(), DomainError> {
        if self.status != ClaimStatus::Approved && self.status != ClaimStatus::Pending {
            return Err(DomainError::invalid_state(
                format!("Cannot complete claim in state: {:?}", self.status)
            ));
        }

        let now = Utc::now();
        self.status = ClaimStatus::Completed;
        self.transaction_id = Some(transaction_id.clone());
        self.completed_at = Some(now);

        self.add_event(ClaimEvent::Completed(ClaimCompletedEvent {
            claim_id: self.id.clone(),
            transaction_id,
            timestamp: now,
        }));

        Ok(())
    }

    /// Mark claim as failed.
    pub fn fail(&mut self, reason: String) -> Result<(), DomainError> {
        if self.status == ClaimStatus::Completed {
            return Err(DomainError::invalid_state(
                "Cannot fail already completed claim"
            ));
        }

        self.status = ClaimStatus::Failed;
        self.add_event(ClaimEvent::Failed(ClaimFailedEvent {
            claim_id: self.id.clone(),
            reason,
            timestamp: Utc::now(),
        }));

        Ok(())
    }

    /// Get and clear accumulated events.
    pub fn take_events(&mut self) -> Vec<ClaimEvent> {
        std::mem::take(&mut self.events)
    }

    /// Check if there are pending events.
    pub fn has_events(&self) -> bool {
        !self.events.is_empty()
    }

    fn add_event(&mut self, event: ClaimEvent) {
        self.events.push(event);
    }
}
```

---

## HIGH Priority Fixes

### FIX-2.4: Events use primitives instead of Value Objects

**Проблема:** Domain Events используют String/u64 вместо Value Objects

**Файл:** `src/features/claim/domain/events.rs`

**ДО:**
```rust
pub struct ClaimRequestedEvent {
    pub claim_id: String,     // String вместо ClaimId
    pub address: String,      // String вместо WalletAddress
    pub amount: u64,          // u64 вместо Amount
    pub network: String,      // String вместо NetworkId
    pub ip_address: String,   // String вместо IpAddr
    pub timestamp: i64,       // i64 вместо DateTime
}
```

**ПОСЛЕ:**
```rust
use std::net::IpAddr;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::shared::domain::value_objects::{Amount, NetworkId, TransactionId, WalletAddress};
use super::ClaimId;

/// All possible claim domain events
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ClaimEvent {
    Requested(ClaimRequestedEvent),
    Approved(ClaimApprovedEvent),
    Completed(ClaimCompletedEvent),
    Failed(ClaimFailedEvent),
}

impl ClaimEvent {
    /// Get the claim ID associated with this event
    pub fn claim_id(&self) -> &ClaimId {
        match self {
            ClaimEvent::Requested(e) => &e.claim_id,
            ClaimEvent::Approved(e) => &e.claim_id,
            ClaimEvent::Completed(e) => &e.claim_id,
            ClaimEvent::Failed(e) => &e.claim_id,
        }
    }

    /// Get the event timestamp
    pub fn timestamp(&self) -> DateTime<Utc> {
        match self {
            ClaimEvent::Requested(e) => e.timestamp,
            ClaimEvent::Approved(e) => e.timestamp,
            ClaimEvent::Completed(e) => e.timestamp,
            ClaimEvent::Failed(e) => e.timestamp,
        }
    }

    /// Get Redis channel name for this event
    pub fn channel_name(&self) -> &'static str {
        match self {
            ClaimEvent::Requested(_) => "faucet:events:claim.requested",
            ClaimEvent::Approved(_) => "faucet:events:claim.approved",
            ClaimEvent::Completed(_) => "faucet:events:claim.completed",
            ClaimEvent::Failed(_) => "faucet:events:claim.failed",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimRequestedEvent {
    pub claim_id: ClaimId,
    pub address: WalletAddress,
    pub amount: Amount,
    pub network: NetworkId,
    pub ip_address: IpAddr,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimApprovedEvent {
    pub claim_id: ClaimId,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimCompletedEvent {
    pub claim_id: ClaimId,
    pub transaction_id: TransactionId,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimFailedEvent {
    pub claim_id: ClaimId,
    pub reason: String,
    pub timestamp: DateTime<Utc>,
}
```

---

### FIX-2.5: RateLimitKey knows about Redis

**Проблема:** Нарушение Clean Architecture - domain знает об infrastructure

**Файл:** `src/features/rate_limit/domain/rate_limit_key.rs`

**ДО:**
```rust
impl RateLimitKey {
    pub fn to_redis_key(&self) -> String {
        match self {
            Self::IpAddress { ip, network } =>
                format!("faucet:ratelimit:ip:{}:{}", network, ip),
            Self::WalletAddress { address, network } =>
                format!("faucet:ratelimit:addr:{}:{}", network, address),
        }
    }
}
```

**ПОСЛЕ:**
```rust
// Domain layer - только бизнес-логика
impl RateLimitKey {
    /// Get unique identifier for this rate limit key
    pub fn key_id(&self) -> String {
        match self {
            Self::IpAddress { ip, network } =>
                format!("ip:{}:{}", network, ip),
            Self::WalletAddress { address, network } =>
                format!("addr:{}:{}", network, address.as_str()),
        }
    }

    /// Get key type for metrics/logging
    pub fn key_type(&self) -> &'static str {
        match self {
            Self::IpAddress { .. } => "ip",
            Self::WalletAddress { .. } => "address",
        }
    }
}

// Infrastructure layer - Redis специфика
// Файл: src/features/rate_limit/infrastructure/redis_limiter.rs
impl RedisRateLimiter {
    fn make_redis_key(&self, key: &RateLimitKey) -> String {
        format!("{}:ratelimit:{}", self.key_prefix, key.key_id())
    }
}
```

---

### FIX-2.6: Add missing Domain Service for fee calculation

**Проблема:** Отсутствует Domain Service для вычисления комиссий

**Файл:** Создать `src/features/claim/domain/services/fee_calculator.rs`

```rust
//! Domain service for transaction fee calculation
//!
//! This is a pure domain service with no infrastructure dependencies.

use crate::shared::domain::value_objects::Amount;

/// Transaction fee calculation parameters
#[derive(Debug, Clone)]
pub struct FeeParams {
    /// Number of transaction inputs
    pub input_count: usize,
    /// Number of transaction outputs
    pub output_count: usize,
    /// Network fee rate (sompi per byte)
    pub fee_rate: u64,
}

impl Default for FeeParams {
    fn default() -> Self {
        Self {
            input_count: 1,
            output_count: 2, // recipient + change
            fee_rate: 1,
        }
    }
}

/// Domain service for fee calculation
pub struct FeeCalculator;

impl FeeCalculator {
    /// Estimate transaction size in bytes
    ///
    /// Based on Kaspa transaction structure:
    /// - Header: ~10 bytes
    /// - Each input: ~148 bytes (outpoint + signature)
    /// - Each output: ~34 bytes (value + script)
    pub fn estimate_tx_size(params: &FeeParams) -> usize {
        const HEADER_SIZE: usize = 10;
        const INPUT_SIZE: usize = 148;
        const OUTPUT_SIZE: usize = 34;

        HEADER_SIZE
            + (params.input_count * INPUT_SIZE)
            + (params.output_count * OUTPUT_SIZE)
    }

    /// Calculate minimum fee for transaction
    pub fn calculate_fee(params: &FeeParams) -> Amount {
        let size = Self::estimate_tx_size(params);
        let fee = (size as u64) * params.fee_rate;

        // Minimum fee of 1000 sompi
        Amount::from_sompi(fee.max(1000))
    }

    /// Calculate fee with safety margin (20%)
    pub fn calculate_fee_with_margin(params: &FeeParams) -> Amount {
        let base_fee = Self::calculate_fee(params);
        let margin = base_fee.as_sompi() / 5; // 20%
        Amount::from_sompi(base_fee.as_sompi() + margin)
    }

    /// Check if amount is sufficient to cover fee
    pub fn can_cover_fee(amount: Amount, params: &FeeParams) -> bool {
        amount.as_sompi() > Self::calculate_fee(params).as_sompi()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_fee_calculation() {
        let params = FeeParams::default();
        let fee = FeeCalculator::calculate_fee(&params);

        // Should be at least minimum fee
        assert!(fee.as_sompi() >= 1000);
    }

    #[test]
    fn test_fee_scales_with_inputs() {
        let params_1 = FeeParams { input_count: 1, ..Default::default() };
        let params_5 = FeeParams { input_count: 5, ..Default::default() };

        let fee_1 = FeeCalculator::calculate_fee(&params_1);
        let fee_5 = FeeCalculator::calculate_fee(&params_5);

        assert!(fee_5.as_sompi() > fee_1.as_sompi());
    }
}
```

---

## MEDIUM Priority Fixes

### FIX-2.7: Add versioning to Claim aggregate

**Проблема:** Нет версионирования для оптимистичной блокировки

**Файл:** `src/features/claim/domain/claim.rs`

**Добавить поле version:**
```rust
pub struct Claim {
    // ... existing fields ...

    /// Version for optimistic locking
    version: u32,
}

impl Claim {
    pub fn new(...) -> Self {
        Self {
            // ... existing fields ...
            version: 1,
        }
    }

    /// Get current version
    pub fn version(&self) -> u32 {
        self.version
    }

    /// Increment version (called after successful state change)
    fn increment_version(&mut self) {
        self.version += 1;
    }

    pub fn complete(&mut self, transaction_id: TransactionId) -> Result<(), DomainError> {
        // ... existing logic ...

        self.increment_version();
        Ok(())
    }
}
```

---

### FIX-2.8: Add Interface trait to repository traits

**Проблема:** Repository traits не наследуют shaku::Interface

**Файл:** `src/features/claim/domain/repository.rs`

**ДО:**
```rust
#[async_trait]
pub trait ClaimRepository: Send + Sync {
    // ...
}
```

**ПОСЛЕ:**
```rust
use shaku::Interface;

#[async_trait]
pub trait ClaimRepository: Interface + Send + Sync {
    // ...
}
```

**Также обновить:**
- `src/features/audit/domain/repository.rs`
- `src/features/rate_limit/application/ports/rate_limiter.rs`

---

## Чек-лист выполнения

- [ ] FIX-2.1: Amount.from_kaspa() с проверкой overflow
- [ ] FIX-2.2: WalletAddress с kaspa-addresses валидацией
- [ ] FIX-2.3: Claim aggregate генерирует события
- [ ] FIX-2.4: Events используют Value Objects
- [ ] FIX-2.5: RateLimitKey без Redis знаний
- [ ] FIX-2.6: FeeCalculator domain service
- [ ] FIX-2.7: Версионирование в Claim
- [ ] FIX-2.8: Interface trait в репозиториях

## Верификация

```bash
# Компиляция
cargo build

# Тесты domain layer
cargo test --lib -- domain

# Проверка что domain не зависит от infrastructure
# В domain не должно быть imports из infrastructure
grep -r "use.*infrastructure" src/*/domain/
# Должно быть пусто!
```
