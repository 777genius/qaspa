# Итерация 2: Shared Domain + Feature Domains

## Цель

Создать чистый domain layer без внешних зависимостей:
- Shared Value Objects (переиспользуемые)
- Feature-specific entities и events
- Repository traits (ports)

## Результат

- Компилируемый domain код
- Все типы без зависимостей от инфраструктуры
- Domain Events для event-driven архитектуры

---

## Шаги

### 2.1 Shared Domain - Value Objects

**Файл:** `src/shared/domain/mod.rs`

```rust
pub mod value_objects;
pub mod events;
pub mod errors;
```

**Файл:** `src/shared/domain/value_objects/mod.rs`

```rust
mod wallet_address;
mod amount;
mod network_id;
mod transaction_id;

pub use wallet_address::WalletAddress;
pub use amount::Amount;
pub use network_id::NetworkId;
pub use transaction_id::TransactionId;
```

**Файл:** `src/shared/domain/value_objects/wallet_address.rs`

```rust
use std::fmt;
use serde::{Deserialize, Serialize};

/// Kaspa wallet address value object
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct WalletAddress(String);

impl WalletAddress {
    /// Create new wallet address with validation
    pub fn new(address: impl Into<String>) -> Result<Self, WalletAddressError> {
        let address = address.into();
        Self::validate(&address)?;
        Ok(Self(address))
    }

    /// Create without validation (for internal use)
    pub(crate) fn new_unchecked(address: String) -> Self {
        Self(address)
    }

    fn validate(address: &str) -> Result<(), WalletAddressError> {
        // Check prefix
        if !address.starts_with("kaspa:")
            && !address.starts_with("kaspatest:")
            && !address.starts_with("kaspadev:")
            && !address.starts_with("kaspasim:")
        {
            return Err(WalletAddressError::InvalidPrefix);
        }

        // Check length (Kaspa addresses are typically 61-63 chars)
        if address.len() < 60 || address.len() > 70 {
            return Err(WalletAddressError::InvalidLength);
        }

        Ok(())
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }

    pub fn network_prefix(&self) -> &str {
        self.0.split(':').next().unwrap_or("")
    }
}

impl fmt::Display for WalletAddress {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl AsRef<str> for WalletAddress {
    fn as_ref(&self) -> &str {
        &self.0
    }
}

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum WalletAddressError {
    #[error("Invalid address prefix, expected kaspa:/kaspatest:/kaspadev:")]
    InvalidPrefix,
    #[error("Invalid address length")]
    InvalidLength,
    #[error("Invalid address format")]
    InvalidFormat,
}
```

**Файл:** `src/shared/domain/value_objects/amount.rs`

```rust
use std::fmt;
use serde::{Deserialize, Serialize};

/// Amount in SOMPI (1 KASPA = 100_000_000 SOMPI)
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct Amount(u64);

impl Amount {
    pub const SOMPI_PER_KASPA: u64 = 100_000_000;

    /// Create from sompi
    pub fn from_sompi(sompi: u64) -> Self {
        Self(sompi)
    }

    /// Create from kaspa (whole units)
    pub fn from_kaspa(kaspa: u64) -> Self {
        Self(kaspa * Self::SOMPI_PER_KASPA)
    }

    /// Get value in sompi
    pub fn as_sompi(&self) -> u64 {
        self.0
    }

    /// Get value in kaspa (may lose precision)
    pub fn as_kaspa(&self) -> f64 {
        self.0 as f64 / Self::SOMPI_PER_KASPA as f64
    }

    /// Check if zero
    pub fn is_zero(&self) -> bool {
        self.0 == 0
    }

    /// Checked addition
    pub fn checked_add(self, other: Amount) -> Option<Amount> {
        self.0.checked_add(other.0).map(Amount)
    }

    /// Checked subtraction
    pub fn checked_sub(self, other: Amount) -> Option<Amount> {
        self.0.checked_sub(other.0).map(Amount)
    }
}

impl fmt::Display for Amount {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} SOMPI ({:.8} KAS)", self.0, self.as_kaspa())
    }
}

impl From<u64> for Amount {
    fn from(sompi: u64) -> Self {
        Self::from_sompi(sompi)
    }
}

impl From<Amount> for u64 {
    fn from(amount: Amount) -> Self {
        amount.0
    }
}
```

**Файл:** `src/shared/domain/value_objects/network_id.rs`

```rust
use std::fmt;
use serde::{Deserialize, Serialize};

/// Network identifier
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum NetworkId {
    Mainnet,
    Testnet(u8),  // testnet-10, testnet-11
    Devnet,
    Simnet,
}

impl NetworkId {
    pub fn from_string(s: &str) -> Option<Self> {
        match s.to_lowercase().as_str() {
            "mainnet" => Some(Self::Mainnet),
            "devnet" => Some(Self::Devnet),
            "simnet" => Some(Self::Simnet),
            s if s.starts_with("testnet-") => {
                s.strip_prefix("testnet-")
                    .and_then(|n| n.parse().ok())
                    .map(Self::Testnet)
            }
            _ => None,
        }
    }

    pub fn address_prefix(&self) -> &'static str {
        match self {
            Self::Mainnet => "kaspa",
            Self::Testnet(_) => "kaspatest",
            Self::Devnet => "kaspadev",
            Self::Simnet => "kaspasim",
        }
    }
}

impl fmt::Display for NetworkId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Mainnet => write!(f, "mainnet"),
            Self::Testnet(n) => write!(f, "testnet-{}", n),
            Self::Devnet => write!(f, "devnet"),
            Self::Simnet => write!(f, "simnet"),
        }
    }
}
```

**Файл:** `src/shared/domain/value_objects/transaction_id.rs`

```rust
use std::fmt;
use serde::{Deserialize, Serialize};

/// Transaction ID (hash)
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct TransactionId(String);

impl TransactionId {
    pub fn new(id: impl Into<String>) -> Self {
        Self(id.into())
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for TransactionId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl AsRef<str> for TransactionId {
    fn as_ref(&self) -> &str {
        &self.0
    }
}
```

---

### 2.2 Shared Domain - Events Base

**Файл:** `src/shared/domain/events/mod.rs`

```rust
mod event;

pub use event::{DomainEvent, EventMetadata};
```

**Файл:** `src/shared/domain/events/event.rs`

```rust
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Base trait for all domain events
pub trait DomainEvent: Send + Sync + Clone + Serialize {
    /// Event type name for routing
    fn event_type(&self) -> &'static str;

    /// Redis channel name
    fn channel(&self) -> String {
        format!("faucet:events:{}", self.event_type())
    }
}

/// Metadata attached to every event
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EventMetadata {
    pub event_id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub correlation_id: Option<String>,
}

impl EventMetadata {
    pub fn new() -> Self {
        Self {
            event_id: Uuid::new_v4(),
            timestamp: Utc::now(),
            correlation_id: None,
        }
    }

    pub fn with_correlation(correlation_id: String) -> Self {
        Self {
            event_id: Uuid::new_v4(),
            timestamp: Utc::now(),
            correlation_id: Some(correlation_id),
        }
    }
}

impl Default for EventMetadata {
    fn default() -> Self {
        Self::new()
    }
}
```

---

### 2.3 Shared Domain - Errors

**Файл:** `src/shared/domain/errors.rs`

```rust
use thiserror::Error;

/// Base domain errors
#[derive(Debug, Clone, Error)]
pub enum DomainError {
    #[error("Validation error: {0}")]
    Validation(String),

    #[error("Not found: {0}")]
    NotFound(String),

    #[error("Conflict: {0}")]
    Conflict(String),

    #[error("Business rule violation: {0}")]
    BusinessRule(String),
}
```

---

### 2.4 Feature: Claim - Domain

**Файл:** `src/features/claim/domain/mod.rs`

```rust
mod claim;
mod claim_id;
mod claim_status;
mod repository;
mod events;
mod errors;

pub use claim::Claim;
pub use claim_id::ClaimId;
pub use claim_status::ClaimStatus;
pub use repository::ClaimRepository;
pub use events::*;
pub use errors::ClaimError;
```

**Файл:** `src/features/claim/domain/claim_id.rs`

```rust
use std::fmt;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Claim aggregate root identifier
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct ClaimId(Uuid);

impl ClaimId {
    pub fn new() -> Self {
        Self(Uuid::new_v4())
    }

    pub fn from_uuid(uuid: Uuid) -> Self {
        Self(uuid)
    }

    pub fn as_uuid(&self) -> &Uuid {
        &self.0
    }
}

impl Default for ClaimId {
    fn default() -> Self {
        Self::new()
    }
}

impl fmt::Display for ClaimId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl From<Uuid> for ClaimId {
    fn from(uuid: Uuid) -> Self {
        Self(uuid)
    }
}
```

**Файл:** `src/features/claim/domain/claim_status.rs`

```rust
use serde::{Deserialize, Serialize};

/// Claim lifecycle status
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum ClaimStatus {
    /// Just created, not yet processed
    Pending,

    /// Being processed (TX building/signing)
    Processing,

    /// Transaction submitted to network
    Submitted,

    /// Successfully completed
    Completed,

    /// Failed with reason
    Failed(String),

    /// Rejected (rate limit, invalid captcha, etc.)
    Rejected(String),
}

impl ClaimStatus {
    pub fn is_terminal(&self) -> bool {
        matches!(self, Self::Completed | Self::Failed(_) | Self::Rejected(_))
    }

    pub fn is_success(&self) -> bool {
        matches!(self, Self::Completed)
    }

    pub fn as_str(&self) -> &str {
        match self {
            Self::Pending => "pending",
            Self::Processing => "processing",
            Self::Submitted => "submitted",
            Self::Completed => "completed",
            Self::Failed(_) => "failed",
            Self::Rejected(_) => "rejected",
        }
    }
}
```

**Файл:** `src/features/claim/domain/claim.rs`

```rust
use chrono::{DateTime, Utc};
use std::net::IpAddr;

use crate::shared::domain::value_objects::{Amount, NetworkId, TransactionId, WalletAddress};

use super::{ClaimId, ClaimStatus, ClaimError};

/// Claim Aggregate Root
#[derive(Debug, Clone)]
pub struct Claim {
    id: ClaimId,
    wallet_address: WalletAddress,
    amount: Amount,
    network: NetworkId,
    status: ClaimStatus,
    transaction_id: Option<TransactionId>,
    ip_address: IpAddr,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
    completed_at: Option<DateTime<Utc>>,
}

impl Claim {
    /// Create new pending claim
    pub fn new(
        wallet_address: WalletAddress,
        amount: Amount,
        network: NetworkId,
        ip_address: IpAddr,
    ) -> Self {
        let now = Utc::now();
        Self {
            id: ClaimId::new(),
            wallet_address,
            amount,
            network,
            status: ClaimStatus::Pending,
            transaction_id: None,
            ip_address,
            created_at: now,
            updated_at: now,
            completed_at: None,
        }
    }

    /// Reconstruct from persistence
    pub fn from_persistence(
        id: ClaimId,
        wallet_address: WalletAddress,
        amount: Amount,
        network: NetworkId,
        status: ClaimStatus,
        transaction_id: Option<TransactionId>,
        ip_address: IpAddr,
        created_at: DateTime<Utc>,
        updated_at: DateTime<Utc>,
        completed_at: Option<DateTime<Utc>>,
    ) -> Self {
        Self {
            id,
            wallet_address,
            amount,
            network,
            status,
            transaction_id,
            ip_address,
            created_at,
            updated_at,
            completed_at,
        }
    }

    // === State transitions ===

    pub fn start_processing(&mut self) -> Result<(), ClaimError> {
        if self.status != ClaimStatus::Pending {
            return Err(ClaimError::InvalidStateTransition {
                from: self.status.as_str().to_string(),
                to: "processing".to_string(),
            });
        }
        self.status = ClaimStatus::Processing;
        self.updated_at = Utc::now();
        Ok(())
    }

    pub fn mark_submitted(&mut self, tx_id: TransactionId) -> Result<(), ClaimError> {
        if self.status != ClaimStatus::Processing {
            return Err(ClaimError::InvalidStateTransition {
                from: self.status.as_str().to_string(),
                to: "submitted".to_string(),
            });
        }
        self.status = ClaimStatus::Submitted;
        self.transaction_id = Some(tx_id);
        self.updated_at = Utc::now();
        Ok(())
    }

    pub fn complete(&mut self) -> Result<(), ClaimError> {
        if self.status != ClaimStatus::Submitted {
            return Err(ClaimError::InvalidStateTransition {
                from: self.status.as_str().to_string(),
                to: "completed".to_string(),
            });
        }
        let now = Utc::now();
        self.status = ClaimStatus::Completed;
        self.updated_at = now;
        self.completed_at = Some(now);
        Ok(())
    }

    pub fn fail(&mut self, reason: String) -> Result<(), ClaimError> {
        if self.status.is_terminal() {
            return Err(ClaimError::InvalidStateTransition {
                from: self.status.as_str().to_string(),
                to: "failed".to_string(),
            });
        }
        self.status = ClaimStatus::Failed(reason);
        self.updated_at = Utc::now();
        Ok(())
    }

    pub fn reject(&mut self, reason: String) -> Result<(), ClaimError> {
        if self.status != ClaimStatus::Pending {
            return Err(ClaimError::InvalidStateTransition {
                from: self.status.as_str().to_string(),
                to: "rejected".to_string(),
            });
        }
        self.status = ClaimStatus::Rejected(reason);
        self.updated_at = Utc::now();
        Ok(())
    }

    // === Getters ===

    pub fn id(&self) -> &ClaimId {
        &self.id
    }

    pub fn wallet_address(&self) -> &WalletAddress {
        &self.wallet_address
    }

    pub fn amount(&self) -> Amount {
        self.amount
    }

    pub fn network(&self) -> &NetworkId {
        &self.network
    }

    pub fn status(&self) -> &ClaimStatus {
        &self.status
    }

    pub fn transaction_id(&self) -> Option<&TransactionId> {
        self.transaction_id.as_ref()
    }

    pub fn ip_address(&self) -> IpAddr {
        self.ip_address
    }

    pub fn created_at(&self) -> DateTime<Utc> {
        self.created_at
    }

    pub fn updated_at(&self) -> DateTime<Utc> {
        self.updated_at
    }

    pub fn completed_at(&self) -> Option<DateTime<Utc>> {
        self.completed_at
    }
}
```

**Файл:** `src/features/claim/domain/events.rs`

```rust
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::shared::domain::events::{DomainEvent, EventMetadata};

use super::ClaimId;

/// Claim was requested
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimRequested {
    pub metadata: EventMetadata,
    pub claim_id: String,
    pub wallet_address: String,
    pub amount: u64,
    pub network: String,
    pub ip_address: String,
}

impl DomainEvent for ClaimRequested {
    fn event_type(&self) -> &'static str {
        "claim.requested"
    }
}

/// Transaction was submitted
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransactionSubmitted {
    pub metadata: EventMetadata,
    pub claim_id: String,
    pub transaction_id: String,
}

impl DomainEvent for TransactionSubmitted {
    fn event_type(&self) -> &'static str {
        "transaction.submitted"
    }
}

/// Claim was completed
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimCompleted {
    pub metadata: EventMetadata,
    pub claim_id: String,
    pub transaction_id: String,
    pub amount: u64,
    pub completed_at: DateTime<Utc>,
}

impl DomainEvent for ClaimCompleted {
    fn event_type(&self) -> &'static str {
        "claim.completed"
    }
}

/// Claim failed
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimFailed {
    pub metadata: EventMetadata,
    pub claim_id: String,
    pub reason: String,
}

impl DomainEvent for ClaimFailed {
    fn event_type(&self) -> &'static str {
        "claim.failed"
    }
}

/// Claim was rejected
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimRejected {
    pub metadata: EventMetadata,
    pub claim_id: String,
    pub reason: String,
}

impl DomainEvent for ClaimRejected {
    fn event_type(&self) -> &'static str {
        "claim.rejected"
    }
}
```

**Файл:** `src/features/claim/domain/repository.rs`

```rust
use async_trait::async_trait;
use chrono::{DateTime, Utc};
use shaku::Interface;

use crate::shared::domain::value_objects::{NetworkId, WalletAddress};

use super::{Claim, ClaimError, ClaimId};

/// Claim Repository Port (interface)
#[async_trait]
pub trait ClaimRepository: Interface + Send + Sync {
    /// Save claim (insert or update)
    async fn save(&self, claim: &Claim) -> Result<(), ClaimError>;

    /// Find by ID
    async fn find_by_id(&self, id: &ClaimId) -> Result<Option<Claim>, ClaimError>;

    /// Find by wallet address
    async fn find_by_address(
        &self,
        address: &WalletAddress,
        network: &NetworkId,
        limit: u32,
    ) -> Result<Vec<Claim>, ClaimError>;

    /// Count claims by address since timestamp
    async fn count_by_address_since(
        &self,
        address: &WalletAddress,
        network: &NetworkId,
        since: DateTime<Utc>,
    ) -> Result<u64, ClaimError>;

    /// Count claims by IP since timestamp
    async fn count_by_ip_since(
        &self,
        ip: std::net::IpAddr,
        network: &NetworkId,
        since: DateTime<Utc>,
    ) -> Result<u64, ClaimError>;
}
```

**Файл:** `src/features/claim/domain/errors.rs`

```rust
use thiserror::Error;

#[derive(Debug, Clone, Error)]
pub enum ClaimError {
    #[error("Invalid state transition from {from} to {to}")]
    InvalidStateTransition { from: String, to: String },

    #[error("Claim not found: {0}")]
    NotFound(String),

    #[error("Persistence error: {0}")]
    Persistence(String),

    #[error("Rate limit exceeded")]
    RateLimitExceeded,

    #[error("Insufficient faucet balance")]
    InsufficientFunds,
}
```

---

### 2.5 Feature: Audit - Domain

**Файл:** `src/features/audit/domain/mod.rs`

```rust
mod audit_entry;
mod repository;

pub use audit_entry::{AuditEntry, AuditAction};
pub use repository::AuditRepository;
```

**Файл:** `src/features/audit/domain/audit_entry.rs`

```rust
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use std::net::IpAddr;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum AuditAction {
    ClaimRequested,
    ClaimCompleted,
    ClaimFailed,
    ClaimRejected,
    RateLimitHit,
    CaptchaFailed,
}

impl AuditAction {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::ClaimRequested => "claim.requested",
            Self::ClaimCompleted => "claim.completed",
            Self::ClaimFailed => "claim.failed",
            Self::ClaimRejected => "claim.rejected",
            Self::RateLimitHit => "rate_limit.hit",
            Self::CaptchaFailed => "captcha.failed",
        }
    }
}

#[derive(Debug, Clone)]
pub struct AuditEntry {
    id: Uuid,
    action: AuditAction,
    entity_type: String,
    entity_id: Option<String>,
    ip_address: Option<IpAddr>,
    metadata: Option<JsonValue>,
    created_at: DateTime<Utc>,
}

impl AuditEntry {
    pub fn new(
        action: AuditAction,
        entity_type: impl Into<String>,
        entity_id: Option<String>,
        ip_address: Option<IpAddr>,
        metadata: Option<JsonValue>,
    ) -> Self {
        Self {
            id: Uuid::new_v4(),
            action,
            entity_type: entity_type.into(),
            entity_id,
            ip_address,
            metadata,
            created_at: Utc::now(),
        }
    }

    // Getters
    pub fn id(&self) -> Uuid {
        self.id
    }

    pub fn action(&self) -> &AuditAction {
        &self.action
    }

    pub fn entity_type(&self) -> &str {
        &self.entity_type
    }

    pub fn entity_id(&self) -> Option<&str> {
        self.entity_id.as_deref()
    }

    pub fn ip_address(&self) -> Option<IpAddr> {
        self.ip_address
    }

    pub fn metadata(&self) -> Option<&JsonValue> {
        self.metadata.as_ref()
    }

    pub fn created_at(&self) -> DateTime<Utc> {
        self.created_at
    }
}
```

**Файл:** `src/features/audit/domain/repository.rs`

```rust
use async_trait::async_trait;
use shaku::Interface;

use super::AuditEntry;

#[async_trait]
pub trait AuditRepository: Interface + Send + Sync {
    async fn save(&self, entry: &AuditEntry) -> Result<(), anyhow::Error>;
}
```

---

### 2.6 Feature: Rate Limit - Domain

**Файл:** `src/features/rate_limit/domain/mod.rs`

```rust
mod rate_limit_key;

pub use rate_limit_key::{RateLimitKey, RateLimitKeyType};
```

**Файл:** `src/features/rate_limit/domain/rate_limit_key.rs`

```rust
use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub enum RateLimitKeyType {
    IpAddress,
    WalletAddress,
}

#[derive(Debug, Clone)]
pub struct RateLimitKey {
    pub key_type: RateLimitKeyType,
    pub value: String,
    pub network: String,
}

impl RateLimitKey {
    pub fn for_ip(ip: impl ToString, network: impl ToString) -> Self {
        Self {
            key_type: RateLimitKeyType::IpAddress,
            value: ip.to_string(),
            network: network.to_string(),
        }
    }

    pub fn for_address(address: impl ToString, network: impl ToString) -> Self {
        Self {
            key_type: RateLimitKeyType::WalletAddress,
            value: address.to_string(),
            network: network.to_string(),
        }
    }

    pub fn redis_key(&self) -> String {
        let prefix = match self.key_type {
            RateLimitKeyType::IpAddress => "ip",
            RateLimitKeyType::WalletAddress => "addr",
        };
        format!("faucet:rate_limit:{}:{}:{}", self.network, prefix, self.value)
    }
}

impl fmt::Display for RateLimitKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.redis_key())
    }
}
```

---

## Проверка

```bash
cd services/faucet
cargo build

# Должны компилироваться все domain модули
# Никаких зависимостей от axum, sea-orm, redis
```

---

## Checklist

- [ ] shared/domain/value_objects созданы
- [ ] shared/domain/events base trait создан
- [ ] features/claim/domain полностью реализован
- [ ] features/audit/domain реализован
- [ ] features/rate_limit/domain реализован
- [ ] Нет зависимостей от инфраструктуры
- [ ] `cargo build` проходит

---

## Следующий шаг

→ Перейти к `03-infrastructure-db.md`
