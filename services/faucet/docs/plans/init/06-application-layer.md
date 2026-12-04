# Итерация 6: Application Layer

## Цель

Реализовать application layer:
- CQRS base traits (Command, Query, Handler)
- ClaimFundsCommand и handler
- GetFaucetStatusQuery и handler
- ClaimService
- Shaku DI Module
- Event handlers для audit

## Результат

- Полноценная бизнес-логика
- DI контейнер с автоматическим внедрением
- CQRS паттерн

---

## Шаги

### 6.1 Создать CQRS Base Traits

**Файл:** `src/shared/application/cqrs/mod.rs`

```rust
//! CQRS base traits

mod command;
mod query;

pub use command::{Command, CommandHandler};
pub use query::{Query, QueryHandler};
```

**Файл:** `src/shared/application/cqrs/command.rs`

```rust
//! Command pattern for CQRS

use async_trait::async_trait;

/// Marker trait for commands
pub trait Command: Send + Sync {
    type Output: Send;
}

/// Command handler trait
#[async_trait]
pub trait CommandHandler<C: Command>: Send + Sync {
    async fn handle(&self, command: C) -> Result<C::Output, anyhow::Error>;
}
```

**Файл:** `src/shared/application/cqrs/query.rs`

```rust
//! Query pattern for CQRS

use async_trait::async_trait;

/// Marker trait for queries
pub trait Query: Send + Sync {
    type Output: Send;
}

/// Query handler trait
#[async_trait]
pub trait QueryHandler<Q: Query>: Send + Sync {
    async fn handle(&self, query: Q) -> Result<Q::Output, anyhow::Error>;
}
```

---

### 6.2 Создать ClaimFundsCommand

**Файл:** `src/features/claim/application/commands/mod.rs`

```rust
//! Claim commands

mod claim_funds;

pub use claim_funds::{ClaimFundsCommand, ClaimFundsHandler, ClaimFundsResponse};
```

**Файл:** `src/features/claim/application/commands/claim_funds.rs`

```rust
//! Claim Funds Command

use std::net::IpAddr;
use std::sync::Arc;

use async_trait::async_trait;
use shaku::{Component, Interface};
use tracing::{info, warn};

use crate::bootstrap::config::{AppConfig, NetworkSettings};
use crate::features::captcha::application::ports::CaptchaVerifierPort;
use crate::features::claim::application::ports::KaspaNodePort;
use crate::features::claim::application::services::TransactionServicePort;
use crate::features::claim::domain::{
    Claim, ClaimCompleted, ClaimError, ClaimFailed, ClaimRejected, ClaimRepository, ClaimRequested,
};
use crate::features::rate_limit::application::services::RateLimitServicePort;
use crate::shared::application::cqrs::{Command, CommandHandler};
use crate::shared::application::ports::EventPublisher;
use crate::shared::domain::events::EventMetadata;
use crate::shared::domain::value_objects::{Amount, NetworkId, WalletAddress};

/// Claim funds command
#[derive(Debug, Clone)]
pub struct ClaimFundsCommand {
    pub address: String,
    pub network: String,
    pub captcha_token: String,
    pub ip_address: IpAddr,
}

impl Command for ClaimFundsCommand {
    type Output = ClaimFundsResponse;
}

/// Claim funds response
#[derive(Debug, Clone)]
pub struct ClaimFundsResponse {
    pub claim_id: String,
    pub transaction_id: Option<String>,
    pub amount: u64,
    pub status: String,
}

/// Claim funds handler port (for DI)
#[async_trait]
pub trait ClaimFundsHandlerPort: Interface + Send + Sync {
    async fn handle(&self, command: ClaimFundsCommand) -> Result<ClaimFundsResponse, anyhow::Error>;
}

/// Claim funds command handler
#[derive(Component)]
#[shaku(interface = ClaimFundsHandlerPort)]
pub struct ClaimFundsHandler {
    #[shaku(inject)]
    claim_repo: Arc<dyn ClaimRepository>,

    #[shaku(inject)]
    rate_limit_service: Arc<dyn RateLimitServicePort>,

    #[shaku(inject)]
    captcha_verifier: Arc<dyn CaptchaVerifierPort>,

    #[shaku(inject)]
    tx_service: Arc<dyn TransactionServicePort>,

    #[shaku(inject)]
    event_publisher: Arc<dyn EventPublisher>,

    #[shaku(inject)]
    config: Arc<AppConfig>,
}

#[async_trait]
impl ClaimFundsHandlerPort for ClaimFundsHandler {
    async fn handle(&self, cmd: ClaimFundsCommand) -> Result<ClaimFundsResponse, anyhow::Error> {
        // 1. Parse and validate address
        let address = WalletAddress::new(&cmd.address)
            .map_err(|e| anyhow::anyhow!("Invalid address: {}", e))?;

        let network = NetworkId::from_string(&cmd.network)
            .ok_or_else(|| anyhow::anyhow!("Invalid network: {}", cmd.network))?;

        // 2. Get network settings (TODO: inject config)
        let settings = self.get_network_settings(&cmd.network)?;

        // 3. Verify captcha (if enabled)
        if self.config.captcha.enabled {
            let valid = self
                .captcha_verifier
                .verify(&cmd.captcha_token, Some(cmd.ip_address))
                .await?;

            if !valid {
                warn!("Invalid captcha for IP: {}", cmd.ip_address);

                // Publish event
                let _ = self.event_publisher.publish(ClaimRejected {
                    metadata: EventMetadata::new(),
                    claim_id: "".to_string(),
                    reason: "Invalid captcha".to_string(),
                }).await;

                return Err(anyhow::anyhow!("Invalid captcha"));
            }
        }

        // 4. Check rate limits
        let rate_check = self
            .rate_limit_service
            .check_claim_limits(cmd.ip_address, &address, &cmd.network, &settings)
            .await;

        if !rate_check.allowed {
            warn!(
                "Rate limit exceeded for IP: {} or address: {}",
                cmd.ip_address, address
            );

            // Publish event
            let _ = self.event_publisher.publish(ClaimRejected {
                metadata: EventMetadata::new(),
                claim_id: "".to_string(),
                reason: "Rate limit exceeded".to_string(),
            }).await;

            return Err(anyhow::anyhow!("Rate limit exceeded"));
        }

        // 5. Create claim
        let amount = Amount::from_sompi(settings.payout_amount);
        let mut claim = Claim::new(address.clone(), amount, network.clone(), cmd.ip_address);

        // 6. Save pending claim
        self.claim_repo.save(&claim).await
            .map_err(|e| anyhow::anyhow!("Failed to save claim: {}", e))?;

        // 7. Publish ClaimRequested event
        let _ = self.event_publisher.publish(ClaimRequested {
            metadata: EventMetadata::new(),
            claim_id: claim.id().to_string(),
            wallet_address: address.to_string(),
            amount: amount.as_sompi(),
            network: cmd.network.clone(),
            ip_address: cmd.ip_address.to_string(),
        }).await;

        // 8. Start processing
        claim.start_processing()
            .map_err(|e| anyhow::anyhow!("State transition error: {}", e))?;
        self.claim_repo.save(&claim).await?;

        // 9. Submit transaction
        match self.tx_service.send_payout(&address, amount, &cmd.network).await {
            Ok(tx_id) => {
                // Mark submitted
                claim.mark_submitted(tx_id.clone())
                    .map_err(|e| anyhow::anyhow!("State transition error: {}", e))?;
                self.claim_repo.save(&claim).await?;

                // Mark completed (for simplicity, assuming TX is instant)
                claim.complete()
                    .map_err(|e| anyhow::anyhow!("State transition error: {}", e))?;
                self.claim_repo.save(&claim).await?;

                // Publish ClaimCompleted event
                let _ = self.event_publisher.publish(ClaimCompleted {
                    metadata: EventMetadata::new(),
                    claim_id: claim.id().to_string(),
                    transaction_id: tx_id.to_string(),
                    amount: amount.as_sompi(),
                    completed_at: claim.completed_at().unwrap(),
                }).await;

                info!(
                    "Claim completed: {} -> {} ({})",
                    claim.id(),
                    address,
                    tx_id
                );

                Ok(ClaimFundsResponse {
                    claim_id: claim.id().to_string(),
                    transaction_id: Some(tx_id.to_string()),
                    amount: amount.as_sompi(),
                    status: "completed".to_string(),
                })
            }
            Err(e) => {
                // Mark failed
                claim.fail(e.to_string())?;
                self.claim_repo.save(&claim).await?;

                // Publish ClaimFailed event
                let _ = self.event_publisher.publish(ClaimFailed {
                    metadata: EventMetadata::new(),
                    claim_id: claim.id().to_string(),
                    reason: e.to_string(),
                }).await;

                warn!("Claim failed: {} - {}", claim.id(), e);

                Err(anyhow::anyhow!("Transaction failed: {}", e))
            }
        }
    }
}

impl ClaimFundsHandler {
    fn get_network_settings(&self, network: &str) -> Result<&NetworkSettings, anyhow::Error> {
        self.config.networks.get(network)
            .ok_or_else(|| anyhow::anyhow!("Unknown network: {}", network))
    }
}
```

---

### 6.3 Создать TransactionService

**Файл:** `src/features/claim/application/services/mod.rs`

```rust
//! Claim services

mod transaction_service;

pub use transaction_service::{TransactionService, TransactionServicePort};
```

**Файл:** `src/features/claim/application/services/transaction_service.rs`

```rust
//! Transaction Service

use std::collections::HashMap;
use std::sync::Arc;

use async_trait::async_trait;
use shaku::{Component, Interface};
use tokio::sync::RwLock;
use tracing::info;

use crate::bootstrap::config::AppConfig;
use crate::features::claim::application::ports::{KaspaNodeError, KaspaNodePort};
use crate::features::claim::infrastructure::kaspa::{KaspaClientFactory, TransactionBuilder};
use crate::shared::domain::value_objects::{Amount, TransactionId, WalletAddress};

/// Transaction service port
#[async_trait]
pub trait TransactionServicePort: Interface + Send + Sync {
    /// Build and submit payout transaction
    async fn send_payout(
        &self,
        recipient: &WalletAddress,
        amount: Amount,
        network: &str,
    ) -> Result<TransactionId, KaspaNodeError>;

    /// Get balance of a wallet address
    async fn get_balance(
        &self,
        address: &WalletAddress,
        network: &str,
    ) -> Result<u64, KaspaNodeError>;

    /// Check if network is healthy and synced
    async fn is_network_healthy(&self, network: &str) -> Result<bool, KaspaNodeError>;
}

/// Transaction service implementation
#[derive(Component)]
#[shaku(interface = TransactionServicePort)]
pub struct TransactionService {
    #[shaku(inject)]
    config: Arc<AppConfig>,

    // Kaspa clients are managed per-network via factory
    kaspa_factory: Arc<KaspaClientFactory>,

    // TX builders per network (initialized at startup)
    tx_builders: Arc<RwLock<HashMap<String, TransactionBuilder>>>,
}

impl TransactionService {
    pub async fn send_payout_impl(
        &self,
        recipient: &WalletAddress,
        amount: Amount,
        network: &str,
        kaspa_client: &dyn KaspaNodePort,
        tx_builder: &TransactionBuilder,
        faucet_address: &WalletAddress,
    ) -> Result<TransactionId, KaspaNodeError> {
        // 1. Get faucet UTXOs
        let utxos = kaspa_client.get_utxos(faucet_address).await?;

        if utxos.is_empty() {
            return Err(KaspaNodeError::InsufficientFunds);
        }

        info!(
            "Found {} UTXOs for faucet, total: {} sompi",
            utxos.len(),
            utxos.iter().map(|u| u.amount.as_sompi()).sum::<u64>()
        );

        // 2. Parse recipient address
        let recipient_addr = recipient
            .as_str()
            .parse()
            .map_err(|e| KaspaNodeError::InvalidAddress(format!("{:?}", e)))?;

        // 3. Build and sign transaction
        let signed_tx = tx_builder.build_payout(&recipient_addr, amount, utxos)?;

        info!("Built transaction: {}", signed_tx.id);

        // 4. Submit transaction
        let tx_id = kaspa_client.submit_transaction(signed_tx).await?;

        info!("Transaction submitted: {}", tx_id);

        Ok(tx_id)
    }
}

#[async_trait]
impl TransactionServicePort for TransactionService {
    async fn send_payout(
        &self,
        recipient: &WalletAddress,
        amount: Amount,
        network: &str,
    ) -> Result<TransactionId, KaspaNodeError> {
        // 1. Get network settings
        let settings = self.config.networks.get(network)
            .ok_or_else(|| KaspaNodeError::RpcError(format!("Unknown network: {}", network)))?;

        // 2. Get Kaspa client
        let kaspa_client = self.kaspa_factory.get_client(network, settings).await?;

        // 3. Get TX builder
        let builders = self.tx_builders.read().await;
        let tx_builder = builders.get(network)
            .ok_or_else(|| KaspaNodeError::RpcError(format!("No TX builder for: {}", network)))?;

        // 4. Get faucet address
        let faucet_address = WalletAddress::new_unchecked(settings.faucet_address.clone());

        // 5. Send payout using internal impl
        self.send_payout_impl(recipient, amount, network, kaspa_client.as_ref(), tx_builder, &faucet_address).await
    }

    async fn get_balance(
        &self,
        address: &WalletAddress,
        network: &str,
    ) -> Result<u64, KaspaNodeError> {
        let settings = self.config.networks.get(network)
            .ok_or_else(|| KaspaNodeError::RpcError(format!("Unknown network: {}", network)))?;

        let kaspa_client = self.kaspa_factory.get_client(network, settings).await?;
        let balance = kaspa_client.get_balance(address).await?;

        Ok(balance.as_sompi())
    }

    async fn is_network_healthy(&self, network: &str) -> Result<bool, KaspaNodeError> {
        let settings = self.config.networks.get(network)
            .ok_or_else(|| KaspaNodeError::RpcError(format!("Unknown network: {}", network)))?;

        let kaspa_client = self.kaspa_factory.get_client(network, settings).await?;
        let info = kaspa_client.get_network_info().await?;

        Ok(info.is_synced)
    }
}
```

---

### 6.4 Создать GetFaucetStatusQuery

**Файл:** `src/features/status/application/queries/mod.rs`

```rust
//! Status queries

mod faucet_status;

pub use faucet_status::{GetFaucetStatusQuery, GetFaucetStatusHandler, FaucetStatusResponse};
```

**Файл:** `src/features/status/application/queries/faucet_status.rs`

```rust
//! Get Faucet Status Query

use std::sync::Arc;

use async_trait::async_trait;
use shaku::{Component, Interface};

use crate::bootstrap::config::AppConfig;
use crate::features::claim::application::services::TransactionServicePort;
use crate::shared::application::cqrs::{Query, QueryHandler};
use crate::shared::domain::value_objects::WalletAddress;

/// Get faucet status query
#[derive(Debug, Clone)]
pub struct GetFaucetStatusQuery {
    pub network: String,
}

impl Query for GetFaucetStatusQuery {
    type Output = FaucetStatusResponse;
}

/// Faucet status response
#[derive(Debug, Clone)]
pub struct FaucetStatusResponse {
    pub network: String,
    pub enabled: bool,
    pub balance: u64,
    pub balance_formatted: String,
    pub payout_amount: u64,
    pub payout_amount_formatted: String,
    pub daily_limit_per_ip: u32,
    pub daily_limit_per_address: u32,
    pub is_synced: bool,
}

/// Get faucet status handler port
#[async_trait]
pub trait GetFaucetStatusHandlerPort: Interface + Send + Sync {
    async fn handle(&self, query: GetFaucetStatusQuery) -> Result<FaucetStatusResponse, anyhow::Error>;
}

/// Handler implementation
#[derive(Component)]
#[shaku(interface = GetFaucetStatusHandlerPort)]
pub struct GetFaucetStatusHandler {
    #[shaku(inject)]
    config: Arc<AppConfig>,

    #[shaku(inject)]
    tx_service: Arc<dyn TransactionServicePort>,
}

#[async_trait]
impl GetFaucetStatusHandlerPort for GetFaucetStatusHandler {
    async fn handle(&self, query: GetFaucetStatusQuery) -> Result<FaucetStatusResponse, anyhow::Error> {
        // 1. Get network settings
        let settings = self.config.networks.get(&query.network)
            .ok_or_else(|| anyhow::anyhow!("Unknown network: {}", query.network))?;

        if !settings.enabled {
            return Ok(FaucetStatusResponse {
                network: query.network,
                enabled: false,
                balance: 0,
                balance_formatted: "0.00 KAS".to_string(),
                payout_amount: settings.payout_amount,
                payout_amount_formatted: format_amount(settings.payout_amount),
                daily_limit_per_ip: settings.daily_limit_per_ip,
                daily_limit_per_address: settings.daily_limit_per_address,
                is_synced: false,
            });
        }

        // 2. Get faucet balance via TransactionService
        let faucet_address = WalletAddress::new_unchecked(settings.faucet_address.clone());
        let balance = self.tx_service.get_balance(&faucet_address, &query.network).await
            .unwrap_or(0);

        // 3. Check if node is synced
        let is_synced = self.tx_service.is_network_healthy(&query.network).await
            .unwrap_or(false);

        Ok(FaucetStatusResponse {
            network: query.network,
            enabled: settings.enabled,
            balance,
            balance_formatted: format_amount(balance),
            payout_amount: settings.payout_amount,
            payout_amount_formatted: format_amount(settings.payout_amount),
            daily_limit_per_ip: settings.daily_limit_per_ip,
            daily_limit_per_address: settings.daily_limit_per_address,
            is_synced,
        })
    }
}

fn format_amount(sompi: u64) -> String {
    let kas = sompi as f64 / 100_000_000.0;
    format!("{:.2} KAS", kas)
}
```

---

### 6.5 Создать Captcha Port и Service

**Файл:** `src/features/captcha/application/ports/mod.rs`

```rust
//! Captcha ports

mod captcha_verifier;

pub use captcha_verifier::CaptchaVerifierPort;
```

**Файл:** `src/features/captcha/application/ports/captcha_verifier.rs`

```rust
//! Captcha Verifier Port

use std::net::IpAddr;

use async_trait::async_trait;
use shaku::Interface;

/// Captcha verifier port
#[async_trait]
pub trait CaptchaVerifierPort: Interface + Send + Sync {
    /// Verify captcha token
    async fn verify(&self, token: &str, ip: Option<IpAddr>) -> Result<bool, CaptchaError>;
}

#[derive(Debug, Clone, thiserror::Error)]
pub enum CaptchaError {
    #[error("Verification failed: {0}")]
    VerificationFailed(String),

    #[error("Network error: {0}")]
    NetworkError(String),

    #[error("Invalid response: {0}")]
    InvalidResponse(String),
}
```

**Файл:** `src/features/captcha/infrastructure/mod.rs`

```rust
//! Captcha infrastructure

mod turnstile;

pub use turnstile::TurnstileClient;
```

**Файл:** `src/features/captcha/infrastructure/turnstile.rs`

```rust
//! Cloudflare Turnstile client

use std::net::IpAddr;
use std::sync::Arc;

use async_trait::async_trait;
use reqwest::Client;
use secrecy::{ExposeSecret, SecretString};
use serde::{Deserialize, Serialize};
use shaku::Component;

use crate::features::captcha::application::ports::{CaptchaError, CaptchaVerifierPort};

const TURNSTILE_VERIFY_URL: &str = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/// Turnstile verification request
#[derive(Serialize)]
struct VerifyRequest {
    secret: String,
    response: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    remoteip: Option<String>,
}

/// Turnstile verification response
#[derive(Deserialize)]
struct VerifyResponse {
    success: bool,
    #[serde(rename = "error-codes")]
    error_codes: Option<Vec<String>>,
}

/// Cloudflare Turnstile client
pub struct TurnstileClient {
    http_client: Client,
    secret: SecretString,
    enabled: bool,
}

impl TurnstileClient {
    pub fn new(secret: SecretString, enabled: bool) -> Self {
        Self {
            http_client: Client::new(),
            secret,
            enabled,
        }
    }
}

#[async_trait]
impl CaptchaVerifierPort for TurnstileClient {
    async fn verify(&self, token: &str, ip: Option<IpAddr>) -> Result<bool, CaptchaError> {
        // If captcha is disabled, always return true
        if !self.enabled {
            return Ok(true);
        }

        let request = VerifyRequest {
            secret: self.secret.expose_secret().clone(),
            response: token.to_string(),
            remoteip: ip.map(|ip| ip.to_string()),
        };

        let response = self
            .http_client
            .post(TURNSTILE_VERIFY_URL)
            .form(&request)
            .send()
            .await
            .map_err(|e| CaptchaError::NetworkError(e.to_string()))?;

        let verify_response: VerifyResponse = response
            .json()
            .await
            .map_err(|e| CaptchaError::InvalidResponse(e.to_string()))?;

        if !verify_response.success {
            let errors = verify_response
                .error_codes
                .unwrap_or_default()
                .join(", ");
            return Err(CaptchaError::VerificationFailed(errors));
        }

        Ok(true)
    }
}
```

---

### 6.6 Создать DI Module (Shaku)

**Файл:** `src/bootstrap/di.rs`

```rust
//! Dependency Injection with Shaku

use std::sync::Arc;

use shaku::module;

use crate::features::audit::infrastructure::SeaOrmAuditRepository;
use crate::features::claim::application::commands::ClaimFundsHandler;
use crate::features::claim::application::services::TransactionService;
use crate::features::claim::domain::ClaimRepository;
use crate::features::claim::infrastructure::persistence::SeaOrmClaimRepository;
use crate::features::rate_limit::application::services::RateLimitService;
use crate::features::rate_limit::infrastructure::RedisRateLimiter;
use crate::features::status::application::queries::GetFaucetStatusHandler;
use crate::shared::application::ports::{CachePort, EventPublisher};
use crate::shared::infrastructure::db::DatabasePool;
use crate::shared::infrastructure::redis::{RedisCache, RedisEventPublisher, RedisPool};

// Define the application module
module! {
    pub AppModule {
        components = [
            // Infrastructure (provided externally)
            // DatabasePool - provided
            // RedisPool - provided

            // Cache
            RedisCache,
            RedisEventPublisher,

            // Rate Limiting
            RedisRateLimiter,
            RateLimitService,

            // Repositories
            SeaOrmClaimRepository,
            SeaOrmAuditRepository,

            // Services
            TransactionService,

            // Handlers
            ClaimFundsHandler,
            GetFaucetStatusHandler,
        ],
        providers = []
    }
}

/// Build the DI module with infrastructure
pub fn build_module(
    db_pool: Arc<dyn DatabasePool>,
    redis_pool: Arc<dyn RedisPool>,
) -> AppModule {
    AppModule::builder()
        .with_component_override::<dyn DatabasePool>(db_pool)
        .with_component_override::<dyn RedisPool>(redis_pool)
        .build()
}
```

---

### 6.7 Создать Audit Event Handler

**Файл:** `src/features/audit/application/event_handlers/mod.rs`

```rust
//! Audit event handlers

mod audit_handler;

pub use audit_handler::AuditEventHandler;
```

**Файл:** `src/features/audit/application/event_handlers/audit_handler.rs`

```rust
//! Audit Event Handler

use std::sync::Arc;

use shaku::Component;
use tracing::info;

use crate::features::audit::domain::{AuditAction, AuditEntry, AuditRepository};
use crate::features::claim::domain::{ClaimCompleted, ClaimFailed, ClaimRejected, ClaimRequested};

/// Audit event handler
pub struct AuditEventHandler {
    repo: Arc<dyn AuditRepository>,
}

impl AuditEventHandler {
    pub fn new(repo: Arc<dyn AuditRepository>) -> Self {
        Self { repo }
    }

    pub async fn on_claim_requested(&self, event: ClaimRequested) {
        let entry = AuditEntry::new(
            AuditAction::ClaimRequested,
            "claim",
            Some(event.claim_id.clone()),
            event.ip_address.parse().ok(),
            Some(serde_json::json!({
                "address": event.wallet_address,
                "amount": event.amount,
                "network": event.network,
            })),
        );

        if let Err(e) = self.repo.save(&entry).await {
            tracing::error!("Failed to save audit entry: {}", e);
        }

        info!("Audit: Claim requested - {}", event.claim_id);
    }

    pub async fn on_claim_completed(&self, event: ClaimCompleted) {
        let entry = AuditEntry::new(
            AuditAction::ClaimCompleted,
            "claim",
            Some(event.claim_id.clone()),
            None,
            Some(serde_json::json!({
                "transaction_id": event.transaction_id,
                "amount": event.amount,
            })),
        );

        if let Err(e) = self.repo.save(&entry).await {
            tracing::error!("Failed to save audit entry: {}", e);
        }

        info!("Audit: Claim completed - {}", event.claim_id);
    }

    pub async fn on_claim_failed(&self, event: ClaimFailed) {
        let entry = AuditEntry::new(
            AuditAction::ClaimFailed,
            "claim",
            Some(event.claim_id.clone()),
            None,
            Some(serde_json::json!({
                "reason": event.reason,
            })),
        );

        if let Err(e) = self.repo.save(&entry).await {
            tracing::error!("Failed to save audit entry: {}", e);
        }

        info!("Audit: Claim failed - {} ({})", event.claim_id, event.reason);
    }

    pub async fn on_claim_rejected(&self, event: ClaimRejected) {
        let entry = AuditEntry::new(
            AuditAction::ClaimRejected,
            "claim",
            Some(event.claim_id.clone()),
            None,
            Some(serde_json::json!({
                "reason": event.reason,
            })),
        );

        if let Err(e) = self.repo.save(&entry).await {
            tracing::error!("Failed to save audit entry: {}", e);
        }

        info!("Audit: Claim rejected - {}", event.reason);
    }
}
```

---

## Проверка

```bash
# Сборка должна проходить
cargo build

# Проверить что все модули импортируются
cargo check
```

---

## Checklist

- [ ] CQRS base traits созданы (Command, Query, Handler)
- [ ] ClaimFundsCommand и ClaimFundsHandler созданы
- [ ] TransactionService создан
- [ ] GetFaucetStatusQuery и handler созданы
- [ ] CaptchaVerifierPort и TurnstileClient созданы
- [ ] RateLimitService создан
- [ ] Shaku AppModule определён
- [ ] AuditEventHandler создан
- [ ] Все зависимости внедряются через #[shaku(inject)]
- [ ] `cargo build` проходит

---

## Следующий шаг

→ Перейти к `07-presentation-layer.md`
