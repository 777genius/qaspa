# Итерация 6: Key Rotation

## Цель

Реализовать безопасную ротацию криптографических ключей:
- Kaspa private keys для каждой сети
- Admin API tokens
- CAPTCHA secrets
- Database credentials

## Текущее состояние

### Что есть
- Private keys хранятся в `SecretString` (secrecy crate)
- Keys загружаются из environment variables при старте
- Zeroize при drop для чистки памяти
- Один ключ на сеть (testnet, mainnet, etc)

### Чего нет
- Механизм ротации без downtime
- Поддержка нескольких активных ключей
- Автоматическая ротация
- Audit trail ротации ключей

## Требования

### Критичность ключей

| Ключ | Критичность | Частота ротации | Downtime при ротации |
|------|-------------|-----------------|----------------------|
| Kaspa Private Key | КРИТИЧЕСКИЙ | По требованию | Недопустим |
| Admin Token | ВЫСОКАЯ | 90 дней | Минимальный |
| CAPTCHA Secret | СРЕДНЯЯ | 180 дней | Недопустим |
| DB Password | ВЫСОКАЯ | 90 дней | Минимальный |

### Требования к ротации

1. **Zero-downtime** - сервис остаётся доступным
2. **Atomic switch** - переключение атомарно
3. **Rollback** - возможность отката
4. **Audit** - логирование всех операций
5. **Alerting** - оповещение о критических событиях

## Архитектура решения

### Dual-Key Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Key Manager                          │
├─────────────────────────────────────────────────────────┤
│  ┌─────────────────┐    ┌─────────────────┐            │
│  │  Primary Key    │    │  Secondary Key  │            │
│  │  (Active)       │    │  (Standby)      │            │
│  └────────┬────────┘    └────────┬────────┘            │
│           │                      │                      │
│           ▼                      ▼                      │
│  ┌────────────────────────────────────────┐            │
│  │         Key Selection Logic            │            │
│  │  - Try primary first                   │            │
│  │  - Fallback to secondary               │            │
│  │  - Monitor key health                  │            │
│  └────────────────────────────────────────┘            │
└─────────────────────────────────────────────────────────┘
```

### Структура модуля

```
src/features/keys/
├── mod.rs
├── domain/
│   ├── mod.rs
│   ├── key_pair.rs        # Dual key pair (DualKeyPair, ManagedKey)
│   ├── key_id.rs          # Key identifier (KeyId value object)
│   ├── crypto.rs          # Crypto operations (derive_address)
│   └── rotation_event.rs  # Rotation audit event
├── application/
│   ├── mod.rs
│   ├── ports/
│   │   ├── mod.rs
│   │   └── key_manager.rs # KeyManager trait (port)
│   └── commands/
│       ├── mod.rs
│       └── rotate_key.rs  # RotateKeyCommand + handler
├── infrastructure/
│   ├── mod.rs
│   ├── key_manager_impl.rs # KeyManagerImpl (adapter)
│   ├── vault_provider.rs   # HashiCorp Vault integration
│   └── env_provider.rs     # Environment variable provider
└── presentation/
    ├── mod.rs
    ├── handlers.rs         # Admin rotation endpoints
    └── routes.rs           # Route definitions
```

> **Архитектурное соответствие:**
> - `KeyManager` trait в `application/ports/` - абстракция (port)
> - `KeyManagerImpl` в `infrastructure/` - реализация (adapter)
> - `derive_address` в `domain/crypto.rs` - криптографические операции в domain layer
> - `RotateKeyCommand` в `application/commands/` - следует CQRS pattern
> - Следует Hexagonal Architecture (Ports & Adapters)

## Детальная реализация

### Domain Layer

```rust
// src/features/keys/domain/key_pair.rs

use chrono::{DateTime, Utc};
use secrecy::{ExposeSecret, SecretString, Zeroize};
use serde::{Deserialize, Serialize};
use std::fmt;

/// Unique identifier for a key version.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct KeyId(String);

impl KeyId {
    pub fn new(network: &str, version: u32) -> Self {
        Self(format!("{}_v{}", network, version))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for KeyId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

/// A managed key with metadata.
#[derive(Clone)]
pub struct ManagedKey {
    /// Unique identifier
    pub id: KeyId,
    /// The secret key material
    key: SecretString,
    /// Public address derived from key
    pub address: String,
    /// When the key was created/imported
    pub created_at: DateTime<Utc>,
    /// When the key was last used
    pub last_used_at: Option<DateTime<Utc>>,
    /// Key status
    pub status: KeyStatus,
}

impl ManagedKey {
    pub fn new(id: KeyId, key: SecretString, address: String) -> Self {
        Self {
            id,
            key,
            address,
            created_at: Utc::now(),
            last_used_at: None,
            status: KeyStatus::Active,
        }
    }

    /// Access the secret key material.
    /// Use with extreme caution - exposes secret.
    pub fn expose_key(&self) -> &str {
        self.key.expose_secret()
    }

    /// Mark key as used.
    pub fn mark_used(&mut self) {
        self.last_used_at = Some(Utc::now());
    }

    /// Deactivate key (for rotation).
    pub fn deactivate(&mut self) {
        self.status = KeyStatus::Inactive;
    }

    /// Mark key for deletion.
    pub fn mark_for_deletion(&mut self) {
        self.status = KeyStatus::PendingDeletion;
    }
}

impl Drop for ManagedKey {
    fn drop(&mut self) {
        // SecretString handles zeroization, but let's be explicit
        // about our intent
        tracing::debug!("Dropping managed key: {}", self.id);
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum KeyStatus {
    /// Key is active and can be used for signing
    Active,
    /// Key is inactive but retained for verification
    Inactive,
    /// Key is scheduled for secure deletion
    PendingDeletion,
}

/// Dual-key pair for zero-downtime rotation.
pub struct DualKeyPair {
    /// Primary key (used for signing)
    primary: ManagedKey,
    /// Secondary key (for rotation/fallback)
    secondary: Option<ManagedKey>,
    /// Network this key pair belongs to
    network: String,
}

impl DualKeyPair {
    pub fn new(network: String, primary: ManagedKey) -> Self {
        Self {
            primary,
            secondary: None,
            network,
        }
    }

    pub fn with_secondary(mut self, secondary: ManagedKey) -> Self {
        self.secondary = Some(secondary);
        self
    }

    /// Get the active signing key.
    pub fn signing_key(&mut self) -> &mut ManagedKey {
        &mut self.primary
    }

    /// Get all keys for verification (both primary and secondary).
    pub fn verification_keys(&self) -> Vec<&ManagedKey> {
        let mut keys = vec![&self.primary];
        if let Some(ref secondary) = self.secondary {
            keys.push(secondary);
        }
        keys
    }

    /// Rotate: promote secondary to primary.
    ///
    /// Returns the old primary (now inactive) for audit.
    pub fn rotate(&mut self) -> Option<ManagedKey> {
        if let Some(mut new_primary) = self.secondary.take() {
            // Swap keys
            let mut old_primary = std::mem::replace(&mut self.primary, new_primary);
            old_primary.deactivate();

            tracing::info!(
                "Key rotation complete for {}: {} -> {}",
                self.network,
                old_primary.id,
                self.primary.id
            );

            Some(old_primary)
        } else {
            tracing::warn!("Cannot rotate: no secondary key available for {}", self.network);
            None
        }
    }

    /// Set a new secondary key (preparation for rotation).
    pub fn set_secondary(&mut self, key: ManagedKey) {
        if self.secondary.is_some() {
            tracing::warn!("Replacing existing secondary key for {}", self.network);
        }
        self.secondary = Some(key);
    }

    /// Check if rotation is ready (secondary key exists).
    pub fn is_rotation_ready(&self) -> bool {
        self.secondary.is_some()
    }

    pub fn network(&self) -> &str {
        &self.network
    }

    pub fn primary_id(&self) -> &KeyId {
        &self.primary.id
    }

    pub fn secondary_id(&self) -> Option<&KeyId> {
        self.secondary.as_ref().map(|k| &k.id)
    }
}
```

### Rotation Events

```rust
// src/features/keys/domain/rotation_event.rs

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use super::key_pair::KeyId;

/// Event emitted during key rotation.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RotationEvent {
    pub event_type: RotationEventType,
    pub network: String,
    pub old_key_id: Option<KeyId>,
    pub new_key_id: KeyId,
    pub timestamp: DateTime<Utc>,
    pub initiated_by: String,
    pub success: bool,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RotationEventType {
    /// New secondary key added
    SecondaryKeyAdded,
    /// Primary key rotated
    KeyRotated,
    /// Key marked for deletion
    KeyMarkedForDeletion,
    /// Key securely deleted
    KeyDeleted,
    /// Rotation failed
    RotationFailed,
}

impl RotationEvent {
    pub fn secondary_added(network: &str, key_id: KeyId, initiated_by: &str) -> Self {
        Self {
            event_type: RotationEventType::SecondaryKeyAdded,
            network: network.to_string(),
            old_key_id: None,
            new_key_id: key_id,
            timestamp: Utc::now(),
            initiated_by: initiated_by.to_string(),
            success: true,
            error_message: None,
        }
    }

    pub fn rotated(network: &str, old_id: KeyId, new_id: KeyId, initiated_by: &str) -> Self {
        Self {
            event_type: RotationEventType::KeyRotated,
            network: network.to_string(),
            old_key_id: Some(old_id),
            new_key_id: new_id,
            timestamp: Utc::now(),
            initiated_by: initiated_by.to_string(),
            success: true,
            error_message: None,
        }
    }

    pub fn failed(network: &str, key_id: KeyId, initiated_by: &str, error: &str) -> Self {
        Self {
            event_type: RotationEventType::RotationFailed,
            network: network.to_string(),
            old_key_id: None,
            new_key_id: key_id,
            timestamp: Utc::now(),
            initiated_by: initiated_by.to_string(),
            success: false,
            error_message: Some(error.to_string()),
        }
    }
}
```

### Domain Crypto Module

```rust
// src/features/keys/domain/crypto.rs
//
// Криптографические операции для работы с ключами.
// Находится в domain layer так как это часть бизнес-логики.

use secrecy::{ExposeSecret, SecretString};

use super::KeyError;

/// Derive Kaspa address from private key.
///
/// # Arguments
/// * `key` - Hex-encoded 32-byte private key
///
/// # Returns
/// Kaspa address string
pub fn derive_address(key: &SecretString) -> Result<String, KeyError> {
    // Decode hex private key
    let key_bytes = hex::decode(key.expose_secret())
        .map_err(|e| KeyError::InvalidKey(format!("Invalid hex: {}", e)))?;

    if key_bytes.len() != 32 {
        return Err(KeyError::InvalidKey("Key must be 32 bytes".to_string()));
    }

    // Create keypair and derive address
    let secp = secp256k1::Secp256k1::new();
    let secret_key = secp256k1::SecretKey::from_slice(&key_bytes)
        .map_err(|e| KeyError::InvalidKey(e.to_string()))?;
    let public_key = secp256k1::PublicKey::from_secret_key(&secp, &secret_key);

    // Derive Kaspa address
    let pubkey_bytes = public_key.serialize();
    let hash = blake2b_simd::blake2b(&pubkey_bytes);
    let address = format!("kaspa:{}", hex::encode(&hash.as_bytes()[..20]));

    Ok(address)
}

/// Validate that a private key is valid format.
pub fn validate_private_key(key: &SecretString) -> Result<(), KeyError> {
    let key_bytes = hex::decode(key.expose_secret())
        .map_err(|e| KeyError::InvalidKey(format!("Invalid hex: {}", e)))?;

    if key_bytes.len() != 32 {
        return Err(KeyError::InvalidKey("Key must be 32 bytes".to_string()));
    }

    // Verify it's a valid secp256k1 secret key
    secp256k1::SecretKey::from_slice(&key_bytes)
        .map_err(|e| KeyError::InvalidKey(e.to_string()))?;

    Ok(())
}
```

### Application Layer - Port

```rust
// src/features/keys/application/ports/key_manager.rs

use std::sync::Arc;
use std::collections::HashMap;

use async_trait::async_trait;
use secrecy::SecretString;

use crate::features::keys::domain::{KeyId, ManagedKey, RotationEvent};

/// Port: Key management abstraction
///
/// Follows Hexagonal Architecture - defines the contract for key management.
/// Implementations can use in-memory storage, HashiCorp Vault, AWS KMS, etc.
#[async_trait]
pub trait KeyManager: shaku::Interface + Send + Sync {
    /// Get the signing key for a network.
    ///
    /// Returns Arc to allow safe concurrent access without lifetime issues.
    async fn get_signing_key(&self, network: &str) -> Result<Arc<ManagedKey>, KeyError>;

    /// Get all keys for a network (for verification of pending transactions).
    ///
    /// Returns both primary and secondary keys.
    async fn get_verification_keys(&self, network: &str) -> Result<Vec<Arc<ManagedKey>>, KeyError>;

    /// Add a new secondary key (preparation for rotation).
    async fn add_secondary_key(
        &self,
        network: &str,
        key: SecretString,
        initiated_by: &str,
    ) -> Result<KeyId, KeyError>;

    /// Rotate the primary key (promote secondary to primary).
    async fn rotate_key(&self, network: &str, initiated_by: &str) -> Result<RotationEvent, KeyError>;

    /// Check if rotation is ready for a network (has secondary key).
    async fn is_rotation_ready(&self, network: &str) -> Result<bool, KeyError>;

    /// Get key status for all networks.
    async fn get_status(&self) -> HashMap<String, KeyStatusInfo>;

    /// Get rotation history.
    async fn get_rotation_history(&self, network: &str, limit: usize) -> Vec<RotationEvent>;
}

#[derive(Debug, Clone)]
pub struct KeyStatusInfo {
    pub primary_key_id: KeyId,
    pub primary_address: String,
    pub secondary_key_id: Option<KeyId>,
    pub secondary_address: Option<String>,
    pub rotation_ready: bool,
    pub last_rotation: Option<chrono::DateTime<chrono::Utc>>,
}

#[derive(Debug, thiserror::Error)]
pub enum KeyError {
    #[error("Network not found: {0}")]
    NetworkNotFound(String),

    #[error("Key not found: {0}")]
    KeyNotFound(String),

    #[error("Invalid key format: {0}")]
    InvalidKey(String),

    #[error("Rotation not ready: {0}")]
    RotationNotReady(String),

    #[error("Provider error: {0}")]
    Provider(String),
}
```

### Application Layer - Rotate Key Command

```rust
// src/features/keys/application/commands/rotate_key.rs

use std::sync::Arc;

use shaku::Component;

use crate::features::keys::application::ports::{KeyError, KeyManager};
use crate::features::keys::domain::RotationEvent;

/// Command: Rotate key for a network
pub struct RotateKeyCommand {
    pub network: String,
    pub initiated_by: String,
}

/// Command handler for key rotation
#[derive(Component)]
#[shaku(interface = RotateKeyCommandHandler)]
pub struct RotateKeyCommandHandlerImpl {
    #[shaku(inject)]
    key_manager: Arc<dyn KeyManager>,
}

#[async_trait::async_trait]
pub trait RotateKeyCommandHandler: shaku::Interface + Send + Sync {
    async fn handle(&self, command: RotateKeyCommand) -> Result<RotationEvent, KeyError>;
}

#[async_trait::async_trait]
impl RotateKeyCommandHandler for RotateKeyCommandHandlerImpl {
    async fn handle(&self, command: RotateKeyCommand) -> Result<RotationEvent, KeyError> {
        // Validate rotation is ready
        if !self.key_manager.is_rotation_ready(&command.network).await? {
            return Err(KeyError::RotationNotReady(command.network));
        }

        // Perform rotation
        self.key_manager.rotate_key(&command.network, &command.initiated_by).await
    }
}
```

### Infrastructure Layer - KeyManagerImpl

```rust
// src/features/keys/infrastructure/key_manager_impl.rs

use std::collections::HashMap;
use std::sync::Arc;

use async_trait::async_trait;
use parking_lot::RwLock;
use secrecy::SecretString;
use shaku::Component;
use tracing::{info, warn, error};

use crate::features::keys::application::ports::{KeyError, KeyManager, KeyStatusInfo};
use crate::features::keys::domain::{
    crypto::derive_address, // Import from domain/crypto.rs
    DualKeyPair, KeyId, ManagedKey, RotationEvent,
};

/// Adapter: In-memory key manager with rotation support
///
/// Implements KeyManager port for key storage and rotation.
#[derive(Component)]
#[shaku(interface = KeyManager)]
pub struct KeyManagerImpl {
    /// Key pairs indexed by network (stored as Arc for safe concurrent access)
    keys: Arc<RwLock<HashMap<String, Arc<DualKeyPair>>>>,
    /// Rotation history
    history: Arc<RwLock<Vec<RotationEvent>>>,
    /// Key version counter per network
    versions: Arc<RwLock<HashMap<String, u32>>>,
}

impl KeyManagerImpl {
    pub fn new() -> Self {
        Self {
            keys: Arc::new(RwLock::new(HashMap::new())),
            history: Arc::new(RwLock::new(Vec::new())),
            versions: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Initialize with keys from environment.
    pub fn init_from_env(&self, network: &str, private_key: SecretString) -> Result<(), KeyError> {
        // Use domain crypto module
        let address = derive_address(&private_key)?;
        let version = self.next_version(network);
        let key_id = KeyId::new(network, version);

        let managed_key = Arc::new(ManagedKey::new(key_id.clone(), private_key, address));
        let key_pair = Arc::new(DualKeyPair::new(network.to_string(), managed_key));

        self.keys.write().insert(network.to_string(), key_pair);
        info!("Initialized key for network {}: {}", network, key_id);

        Ok(())
    }

    fn next_version(&self, network: &str) -> u32 {
        let mut versions = self.versions.write();
        let version = versions.entry(network.to_string()).or_insert(0);
        *version += 1;
        *version
    }

    fn log_event(&self, event: RotationEvent) {
        self.history.write().push(event);
    }
}

#[async_trait]
impl KeyManager for KeyManagerImpl {
    /// Returns Arc<ManagedKey> for safe concurrent access without lifetime issues
    async fn get_signing_key(&self, network: &str) -> Result<Arc<ManagedKey>, KeyError> {
        let keys = self.keys.read();
        let key_pair = keys.get(network)
            .ok_or_else(|| KeyError::NetworkNotFound(network.to_string()))?;

        Ok(key_pair.signing_key())
    }

    async fn get_verification_keys(&self, network: &str) -> Result<Vec<Arc<ManagedKey>>, KeyError> {
        let keys = self.keys.read();
        let key_pair = keys.get(network)
            .ok_or_else(|| KeyError::NetworkNotFound(network.to_string()))?;

        Ok(key_pair.verification_keys())
    }

    async fn add_secondary_key(
        &self,
        network: &str,
        key: SecretString,
        initiated_by: &str,
    ) -> Result<KeyId, KeyError> {
        let address = derive_address(&key)?;
        let version = self.next_version(network);
        let key_id = KeyId::new(network, version);

        let managed_key = ManagedKey::new(key_id.clone(), key, address.clone());

        {
            let mut keys = self.keys.write();
            let key_pair = keys.get_mut(network)
                .ok_or_else(|| KeyError::NetworkNotFound(network.to_string()))?;

            key_pair.set_secondary(managed_key);
        }

        let event = RotationEvent::secondary_added(network, key_id.clone(), initiated_by);
        self.log_event(event);

        info!(
            "Secondary key added for {}: {} (address: {})",
            network, key_id, address
        );

        Ok(key_id)
    }

    async fn rotate_key(&self, network: &str, initiated_by: &str) -> Result<RotationEvent, KeyError> {
        let mut keys = self.keys.write();
        let key_pair = keys.get_mut(network)
            .ok_or_else(|| KeyError::NetworkNotFound(network.to_string()))?;

        if !key_pair.is_rotation_ready() {
            let event = RotationEvent::failed(
                network,
                key_pair.primary_id().clone(),
                initiated_by,
                "No secondary key available",
            );
            self.log_event(event.clone());
            return Err(KeyError::RotationNotReady(network.to_string()));
        }

        let old_id = key_pair.primary_id().clone();

        if let Some(_old_key) = key_pair.rotate() {
            let new_id = key_pair.primary_id().clone();
            let event = RotationEvent::rotated(network, old_id, new_id, initiated_by);
            self.log_event(event.clone());

            info!("Key rotated for network {}", network);
            Ok(event)
        } else {
            Err(KeyError::RotationNotReady(network.to_string()))
        }
    }

    async fn is_rotation_ready(&self, network: &str) -> Result<bool, KeyError> {
        let keys = self.keys.read();
        let key_pair = keys.get(network)
            .ok_or_else(|| KeyError::NetworkNotFound(network.to_string()))?;

        Ok(key_pair.is_rotation_ready())
    }

    async fn get_status(&self) -> HashMap<String, KeyStatusInfo> {
        let keys = self.keys.read();
        let mut status = HashMap::new();

        for (network, key_pair) in keys.iter() {
            let info = KeyStatusInfo {
                primary_key_id: key_pair.primary_id().clone(),
                primary_address: key_pair.verification_keys()[0].address.clone(),
                secondary_key_id: key_pair.secondary_id().cloned(),
                secondary_address: key_pair.verification_keys()
                    .get(1)
                    .map(|k| k.address.clone()),
                rotation_ready: key_pair.is_rotation_ready(),
                last_rotation: None, // TODO: track from history
            };
            status.insert(network.clone(), info);
        }

        status
    }

    async fn get_rotation_history(&self, network: &str, limit: usize) -> Vec<RotationEvent> {
        self.history.read()
            .iter()
            .filter(|e| e.network == network)
            .rev()
            .take(limit)
            .cloned()
            .collect()
    }
}

// NOTE: derive_address function moved to domain/crypto.rs
// Import via: use crate::features::keys::domain::crypto::derive_address;
```

### Admin Handlers

```rust
// src/features/keys/presentation/handlers.rs

use std::sync::Arc;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use secrecy::SecretString;
use serde::{Deserialize, Serialize};

use crate::api::AppState;
use crate::features::keys::application::ports::KeyManager;
use crate::shared::infrastructure::http::{ApiError, ApiResponse};

/// GET /admin/keys/status
pub async fn get_key_status(
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<KeyStatusResponse>>, (StatusCode, Json<ApiError>)> {
    let status = state.key_manager.get_status().await;

    let networks: Vec<NetworkKeyStatus> = status
        .into_iter()
        .map(|(network, info)| NetworkKeyStatus {
            network,
            primary_key_id: info.primary_key_id.to_string(),
            primary_address: info.primary_address,
            secondary_key_id: info.secondary_key_id.map(|k| k.to_string()),
            secondary_address: info.secondary_address,
            rotation_ready: info.rotation_ready,
        })
        .collect();

    Ok(ApiResponse::ok(KeyStatusResponse { networks }))
}

#[derive(Debug, Serialize)]
pub struct KeyStatusResponse {
    pub networks: Vec<NetworkKeyStatus>,
}

#[derive(Debug, Serialize)]
pub struct NetworkKeyStatus {
    pub network: String,
    pub primary_key_id: String,
    pub primary_address: String,
    pub secondary_key_id: Option<String>,
    pub secondary_address: Option<String>,
    pub rotation_ready: bool,
}

/// POST /admin/keys/{network}/secondary
pub async fn add_secondary_key(
    Path(network): Path<String>,
    State(state): State<Arc<AppState>>,
    Json(request): Json<AddSecondaryKeyRequest>,
) -> Result<Json<ApiResponse<AddKeyResponse>>, (StatusCode, Json<ApiError>)> {
    let key = SecretString::new(request.private_key);

    let key_id = state.key_manager
        .add_secondary_key(&network, key, "admin")
        .await
        .map_err(|e| ApiError::bad_request(e.to_string()))?;

    Ok(ApiResponse::ok(AddKeyResponse {
        key_id: key_id.to_string(),
        network,
        message: "Secondary key added. Ready for rotation.".to_string(),
    }))
}

#[derive(Debug, Deserialize)]
pub struct AddSecondaryKeyRequest {
    pub private_key: String,
}

#[derive(Debug, Serialize)]
pub struct AddKeyResponse {
    pub key_id: String,
    pub network: String,
    pub message: String,
}

/// POST /admin/keys/{network}/rotate
pub async fn rotate_key(
    Path(network): Path<String>,
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<RotationResponse>>, (StatusCode, Json<ApiError>)> {
    // Check if rotation is ready
    let ready = state.key_manager
        .is_rotation_ready(&network)
        .await
        .map_err(|e| ApiError::bad_request(e.to_string()))?;

    if !ready {
        return Err(ApiError::bad_request(
            "Rotation not ready. Add secondary key first.".to_string(),
        ));
    }

    // Perform rotation
    let event = state.key_manager
        .rotate_key(&network, "admin")
        .await
        .map_err(|e| ApiError::internal_error())?;

    Ok(ApiResponse::ok(RotationResponse {
        old_key_id: event.old_key_id.map(|k| k.to_string()),
        new_key_id: event.new_key_id.to_string(),
        network,
        timestamp: event.timestamp.to_rfc3339(),
    }))
}

#[derive(Debug, Serialize)]
pub struct RotationResponse {
    pub old_key_id: Option<String>,
    pub new_key_id: String,
    pub network: String,
    pub timestamp: String,
}

/// GET /admin/keys/{network}/history
pub async fn get_rotation_history(
    Path(network): Path<String>,
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<Vec<RotationHistoryItem>>>, (StatusCode, Json<ApiError>)> {
    let history = state.key_manager
        .get_rotation_history(&network, 50)
        .await;

    let items: Vec<RotationHistoryItem> = history
        .into_iter()
        .map(|e| RotationHistoryItem {
            event_type: format!("{:?}", e.event_type),
            old_key_id: e.old_key_id.map(|k| k.to_string()),
            new_key_id: e.new_key_id.to_string(),
            timestamp: e.timestamp.to_rfc3339(),
            initiated_by: e.initiated_by,
            success: e.success,
            error: e.error_message,
        })
        .collect();

    Ok(ApiResponse::ok(items))
}

#[derive(Debug, Serialize)]
pub struct RotationHistoryItem {
    pub event_type: String,
    pub old_key_id: Option<String>,
    pub new_key_id: String,
    pub timestamp: String,
    pub initiated_by: String,
    pub success: bool,
    pub error: Option<String>,
}
```

### Vault Integration (Production)

```rust
// src/features/keys/infrastructure/vault_provider.rs

use async_trait::async_trait;
use reqwest::Client;
use secrecy::{ExposeSecret, SecretString};
use serde::{Deserialize, Serialize};
use tracing::{info, error};

/// HashiCorp Vault key provider.
pub struct VaultKeyProvider {
    client: Client,
    vault_addr: String,
    vault_token: SecretString,
    mount_path: String,
}

impl VaultKeyProvider {
    pub fn new(
        vault_addr: String,
        vault_token: SecretString,
        mount_path: String,
    ) -> Self {
        Self {
            client: Client::new(),
            vault_addr,
            vault_token,
            mount_path,
        }
    }

    /// Read a secret from Vault KV v2.
    pub async fn read_secret(&self, path: &str) -> Result<VaultSecret, VaultError> {
        let url = format!(
            "{}/v1/{}/data/{}",
            self.vault_addr, self.mount_path, path
        );

        let response = self.client
            .get(&url)
            .header("X-Vault-Token", self.vault_token.expose_secret())
            .send()
            .await
            .map_err(|e| VaultError::Connection(e.to_string()))?;

        if !response.status().is_success() {
            return Err(VaultError::NotFound(path.to_string()));
        }

        let data: VaultResponse = response.json().await
            .map_err(|e| VaultError::Parse(e.to_string()))?;

        Ok(VaultSecret {
            data: data.data.data,
            version: data.data.metadata.version,
        })
    }

    /// Write a secret to Vault KV v2.
    pub async fn write_secret(
        &self,
        path: &str,
        data: serde_json::Value,
    ) -> Result<u32, VaultError> {
        let url = format!(
            "{}/v1/{}/data/{}",
            self.vault_addr, self.mount_path, path
        );

        let body = serde_json::json!({
            "data": data
        });

        let response = self.client
            .post(&url)
            .header("X-Vault-Token", self.vault_token.expose_secret())
            .json(&body)
            .send()
            .await
            .map_err(|e| VaultError::Connection(e.to_string()))?;

        if !response.status().is_success() {
            return Err(VaultError::Write(response.status().to_string()));
        }

        let result: VaultWriteResponse = response.json().await
            .map_err(|e| VaultError::Parse(e.to_string()))?;

        info!("Secret written to Vault: {} (version {})", path, result.data.version);
        Ok(result.data.version)
    }

    /// Get key for a network from Vault.
    pub async fn get_network_key(&self, network: &str) -> Result<SecretString, VaultError> {
        let secret = self.read_secret(&format!("faucet/{}/private_key", network)).await?;

        let key = secret.data.get("value")
            .and_then(|v| v.as_str())
            .ok_or_else(|| VaultError::Parse("Missing 'value' field".to_string()))?;

        Ok(SecretString::new(key.to_string()))
    }

    /// Store rotated key in Vault.
    pub async fn store_network_key(
        &self,
        network: &str,
        key: &SecretString,
    ) -> Result<u32, VaultError> {
        let data = serde_json::json!({
            "value": key.expose_secret()
        });

        self.write_secret(&format!("faucet/{}/private_key", network), data).await
    }
}

#[derive(Debug, Deserialize)]
struct VaultResponse {
    data: VaultData,
}

#[derive(Debug, Deserialize)]
struct VaultData {
    data: serde_json::Map<String, serde_json::Value>,
    metadata: VaultMetadata,
}

#[derive(Debug, Deserialize)]
struct VaultMetadata {
    version: u32,
}

#[derive(Debug, Deserialize)]
struct VaultWriteResponse {
    data: VaultWriteData,
}

#[derive(Debug, Deserialize)]
struct VaultWriteData {
    version: u32,
}

pub struct VaultSecret {
    pub data: serde_json::Map<String, serde_json::Value>,
    pub version: u32,
}

#[derive(Debug, thiserror::Error)]
pub enum VaultError {
    #[error("Connection error: {0}")]
    Connection(String),

    #[error("Secret not found: {0}")]
    NotFound(String),

    #[error("Parse error: {0}")]
    Parse(String),

    #[error("Write error: {0}")]
    Write(String),
}
```

## Rotation Procedures

### Manual Rotation (через Admin API)

```bash
# 1. Generate new private key
NEW_KEY=$(openssl rand -hex 32)

# 2. Add as secondary key
curl -X POST "https://faucet.qaspa.io/admin/keys/testnet/secondary" \
    -H "Authorization: Bearer ${ADMIN_TOKEN}" \
    -H "Content-Type: application/json" \
    -d "{\"private_key\": \"${NEW_KEY}\"}"

# Response:
# {
#   "success": true,
#   "data": {
#     "key_id": "testnet_v2",
#     "network": "testnet",
#     "message": "Secondary key added. Ready for rotation."
#   }
# }

# 3. Verify secondary key is ready
curl "https://faucet.qaspa.io/admin/keys/status" \
    -H "Authorization: Bearer ${ADMIN_TOKEN}"

# 4. Transfer funds to new address (if needed for mainnet)
# ... use kaspa-wallet or similar

# 5. Perform rotation
curl -X POST "https://faucet.qaspa.io/admin/keys/testnet/rotate" \
    -H "Authorization: Bearer ${ADMIN_TOKEN}"

# Response:
# {
#   "success": true,
#   "data": {
#     "old_key_id": "testnet_v1",
#     "new_key_id": "testnet_v2",
#     "network": "testnet",
#     "timestamp": "2024-01-15T10:30:00Z"
#   }
# }

# 6. Verify rotation
curl "https://faucet.qaspa.io/admin/keys/status" \
    -H "Authorization: Bearer ${ADMIN_TOKEN}"

# 7. Store new key in Vault (if using)
vault kv put secret/faucet/testnet/private_key value="${NEW_KEY}"
```

### Automated Rotation with Vault

```bash
#!/bin/bash
# scripts/rotate-key.sh

set -euo pipefail

NETWORK="$1"
VAULT_ADDR="${VAULT_ADDR:-https://vault.example.com}"

log() { echo "[$(date +'%Y-%m-%d %H:%M:%S')] $1"; }

# 1. Generate new key
NEW_KEY=$(openssl rand -hex 32)
log "Generated new key"

# 2. Store in Vault as pending
vault kv put "secret/faucet/${NETWORK}/pending_key" value="${NEW_KEY}"
log "Stored pending key in Vault"

# 3. Add to faucet as secondary
RESPONSE=$(curl -s -X POST "https://faucet.qaspa.io/admin/keys/${NETWORK}/secondary" \
    -H "Authorization: Bearer ${ADMIN_TOKEN}" \
    -H "Content-Type: application/json" \
    -d "{\"private_key\": \"${NEW_KEY}\"}")

KEY_ID=$(echo "${RESPONSE}" | jq -r '.data.key_id')
log "Added secondary key: ${KEY_ID}"

# 4. Wait for confirmation (human approval in production)
if [[ "${AUTO_ROTATE:-false}" != "true" ]]; then
    read -p "Confirm rotation? (yes/no): " CONFIRM
    if [[ "${CONFIRM}" != "yes" ]]; then
        log "Rotation cancelled"
        exit 0
    fi
fi

# 5. Perform rotation
curl -s -X POST "https://faucet.qaspa.io/admin/keys/${NETWORK}/rotate" \
    -H "Authorization: Bearer ${ADMIN_TOKEN}"
log "Rotation completed"

# 6. Update Vault - promote pending to active
vault kv put "secret/faucet/${NETWORK}/private_key" value="${NEW_KEY}"
vault kv delete "secret/faucet/${NETWORK}/pending_key"
log "Updated Vault secrets"

# 7. Clear local key from memory
unset NEW_KEY
log "Key rotation complete for ${NETWORK}"
```

## Файлы для создания

### Domain
| # | Файл | Описание |
|---|------|----------|
| 1 | `src/features/keys/mod.rs` | Feature exports |
| 2 | `src/features/keys/domain/mod.rs` | Domain layer exports |
| 3 | `src/features/keys/domain/key_pair.rs` | DualKeyPair, ManagedKey (entities) |
| 4 | `src/features/keys/domain/key_id.rs` | KeyId (value object) |
| 5 | `src/features/keys/domain/crypto.rs` | `derive_address`, `validate_private_key` |
| 6 | `src/features/keys/domain/rotation_event.rs` | RotationEvent (domain event) |

### Application
| # | Файл | Описание |
|---|------|----------|
| 7 | `src/features/keys/application/mod.rs` | Application layer exports |
| 8 | `src/features/keys/application/ports/mod.rs` | Ports exports |
| 9 | `src/features/keys/application/ports/key_manager.rs` | KeyManager trait (port) |
| 10 | `src/features/keys/application/commands/mod.rs` | Commands exports |
| 11 | `src/features/keys/application/commands/rotate_key.rs` | RotateKeyCommand (CQRS) |

### Infrastructure
| # | Файл | Описание |
|---|------|----------|
| 12 | `src/features/keys/infrastructure/mod.rs` | Infrastructure exports |
| 13 | `src/features/keys/infrastructure/key_manager_impl.rs` | KeyManagerImpl (adapter) |
| 14 | `src/features/keys/infrastructure/vault_provider.rs` | HashiCorp Vault integration |
| 15 | `src/features/keys/infrastructure/env_provider.rs` | Environment variable provider |

### Presentation
| # | Файл | Описание |
|---|------|----------|
| 16 | `src/features/keys/presentation/mod.rs` | Presentation layer exports |
| 17 | `src/features/keys/presentation/handlers.rs` | Admin HTTP handlers |
| 18 | `src/features/keys/presentation/routes.rs` | Route definitions |

### Scripts
| # | Файл | Описание |
|---|------|----------|
| 19 | `scripts/rotate-key.sh` | Rotation automation script |

### Modifications
| # | Файл | Изменения |
|---|------|-----------|
| 20 | `src/features/mod.rs` | Add `pub mod keys;` |
| 21 | `src/api/state.rs` | Add `key_manager: Arc<dyn KeyManager>` |
| 22 | `src/api/router.rs` | Add key management routes |
| 23 | `src/bootstrap/di/module.rs` | Register KeyManagerImpl |

## Тонкие моменты и edge cases

### 1. Atomic Key Switch

```rust
// ПРОБЛЕМА: Race condition при ротации
// Thread 1 читает старый ключ, Thread 2 ротирует, Thread 1 подписывает старым

// РЕШЕНИЕ: Версионирование + RwLock
pub struct KeyManager {
    keys: Arc<RwLock<HashMap<String, DualKeyPair>>>,
}

// При подписании - берём read lock
async fn sign(&self, network: &str, data: &[u8]) -> Result<Signature> {
    let keys = self.keys.read();
    let key_pair = keys.get(network)?;
    // Подписываем под lock
    sign_with_key(key_pair.signing_key(), data)
}

// При ротации - берём write lock
async fn rotate(&self, network: &str) -> Result<()> {
    let mut keys = self.keys.write();
    // Все подписания ждут
    keys.get_mut(network)?.rotate();
    Ok(())
}
```

### 2. Key Material в памяти

```rust
// ПРОБЛЕМА: Приватный ключ в памяти может утечь через core dump

// РЕШЕНИЕ 1: Disable core dumps
#[cfg(unix)]
fn disable_core_dump() {
    use libc::{rlimit, setrlimit, RLIMIT_CORE};
    let limit = rlimit { rlim_cur: 0, rlim_max: 0 };
    unsafe { setrlimit(RLIMIT_CORE, &limit) };
}

// РЕШЕНИЕ 2: mlock для предотвращения swap
use memsec::mlock;
let key_bytes = key.expose_secret().as_bytes();
mlock(key_bytes.as_ptr(), key_bytes.len());

// РЕШЕНИЕ 3: SecretString + Zeroize (уже используется)
```

### 3. Graceful Degradation при Vault недоступности

```rust
// Кеширование ключей локально при успешной загрузке
pub struct CachingKeyProvider {
    vault: VaultKeyProvider,
    cache: RwLock<HashMap<String, SecretString>>,
}

impl CachingKeyProvider {
    async fn get_key(&self, network: &str) -> Result<SecretString> {
        // Try Vault first
        match self.vault.get_network_key(network).await {
            Ok(key) => {
                // Update cache
                self.cache.write().insert(network.to_string(), key.clone());
                Ok(key)
            }
            Err(e) => {
                // Fallback to cache
                warn!("Vault unavailable, using cached key: {}", e);
                self.cache.read()
                    .get(network)
                    .cloned()
                    .ok_or(KeyError::NotFound(network.to_string()))
            }
        }
    }
}
```

### 4. Key Backup перед ротацией

```rust
// Обязательный backup старого ключа перед удалением
async fn rotate_with_backup(&self, network: &str) -> Result<RotationEvent> {
    let old_key = {
        let keys = self.keys.read();
        keys.get(network)?.signing_key().expose_key().to_string()
    };

    // Backup to secure storage
    self.vault.store_secret(
        &format!("faucet/{}/backup/{}", network, Utc::now().timestamp()),
        SecretString::new(old_key),
    ).await?;

    // Now safe to rotate
    self.rotate(network).await
}
```

### 5. Verification Keys

```rust
// После ротации старый ключ нужен для верификации pending транзакций
pub async fn verify_transaction(&self, network: &str, tx: &Transaction) -> Result<bool> {
    let keys = self.keys.read();
    let key_pair = keys.get(network)?;

    // Try all verification keys (primary + secondary)
    for key in key_pair.verification_keys() {
        if verify_signature(tx, key)? {
            return Ok(true);
        }
    }

    Ok(false)
}
```

### 6. Rollback при ошибке

```rust
// Если ротация прошла, но что-то сломалось - нужен rollback
pub async fn rotate_with_rollback(&self, network: &str) -> Result<RotationEvent> {
    // Save current state
    let backup = self.backup_state(network).await?;

    match self.rotate(network).await {
        Ok(event) => {
            // Verify new key works
            if let Err(e) = self.verify_signing_works(network).await {
                error!("Rotation verification failed, rolling back: {}", e);
                self.restore_state(network, backup).await?;
                return Err(KeyError::RotationFailed(e.to_string()));
            }
            Ok(event)
        }
        Err(e) => {
            self.restore_state(network, backup).await?;
            Err(e)
        }
    }
}
```

## Тестирование

### Unit Tests

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_dual_key_pair_rotation() {
        let key1 = ManagedKey::new(
            KeyId::new("testnet", 1),
            SecretString::new("key1".to_string()),
            "addr1".to_string(),
        );
        let key2 = ManagedKey::new(
            KeyId::new("testnet", 2),
            SecretString::new("key2".to_string()),
            "addr2".to_string(),
        );

        let mut pair = DualKeyPair::new("testnet".to_string(), key1)
            .with_secondary(key2);

        assert_eq!(pair.primary_id().as_str(), "testnet_v1");
        assert!(pair.is_rotation_ready());

        let old = pair.rotate().unwrap();
        assert_eq!(old.id.as_str(), "testnet_v1");
        assert_eq!(pair.primary_id().as_str(), "testnet_v2");
        assert!(!pair.is_rotation_ready());
    }

    #[tokio::test]
    async fn test_key_manager_add_secondary() {
        let manager = KeyManagerImpl::new();
        manager.init_from_env("testnet", SecretString::new("a".repeat(64))).unwrap();

        let key_id = manager
            .add_secondary_key("testnet", SecretString::new("b".repeat(64)), "test")
            .await
            .unwrap();

        assert!(manager.is_rotation_ready("testnet").await.unwrap());
    }
}
```

### Integration Tests

```rust
#[tokio::test]
async fn test_rotation_flow() {
    let app = create_test_app().await;

    // 1. Add secondary key
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/admin/keys/testnet/secondary")
                .header("Authorization", "Bearer test_token")
                .header("Content-Type", "application/json")
                .body(Body::from(r#"{"private_key":"abc..."}"#))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);

    // 2. Rotate
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/admin/keys/testnet/rotate")
                .header("Authorization", "Bearer test_token")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);

    // 3. Verify history
    let response = app
        .oneshot(
            Request::builder()
                .uri("/admin/keys/testnet/history")
                .header("Authorization", "Bearer test_token")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
}
```

## Критерии готовности

- [ ] DualKeyPair поддерживает zero-downtime rotation
- [ ] KeyManager корректно управляет lifecycle ключей
- [ ] Admin API для ротации работает
- [ ] Vault integration (опционально)
- [ ] Audit logging всех операций с ключами
- [ ] Rollback механизм при ошибке
- [ ] Key material не утекает в логи
- [ ] Zeroize при drop
- [ ] Unit tests > 90% coverage
- [ ] Integration tests для полного flow
- [ ] Документация процедур ротации
