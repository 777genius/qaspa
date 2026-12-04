# Итерация 4: Kaspa Infrastructure

## Цель

Интегрировать Kaspa node через wRPC:
- KaspaNodePort (port/interface)
- KaspaNodeClient (adapter)
- TransactionBuilder для создания и подписи TX

## Результат

- Рабочее подключение к Kaspa node
- Получение UTXO и баланса
- Создание и отправка транзакций

---

## Референсы

Код для TX building взят из:
- `rothschild/src/main.rs` — основной паттерн построения транзакций
- `wallet/core/src/tx/generator/` — Generator API

---

## Шаги

### 4.1 Создать KaspaNodePort (Port/Interface)

**Файл:** `src/features/claim/application/ports/mod.rs`

```rust
//! Claim application ports

mod kaspa_node;

pub use kaspa_node::KaspaNodePort;
```

**Файл:** `src/features/claim/application/ports/kaspa_node.rs`

```rust
//! Kaspa Node Port (Interface)

use async_trait::async_trait;
use shaku::Interface;

use crate::shared::domain::value_objects::{Amount, TransactionId, WalletAddress};

/// UTXO entry from Kaspa node
#[derive(Debug, Clone)]
pub struct UtxoEntry {
    pub outpoint: Outpoint,
    pub amount: Amount,
    pub script_public_key: Vec<u8>,
    pub block_daa_score: u64,
    pub is_coinbase: bool,
}

#[derive(Debug, Clone)]
pub struct Outpoint {
    pub transaction_id: String,
    pub index: u32,
}

/// Kaspa Node Port - interface for Kaspa node operations
#[async_trait]
pub trait KaspaNodePort: Interface + Send + Sync {
    /// Get UTXOs for address
    async fn get_utxos(&self, address: &WalletAddress) -> Result<Vec<UtxoEntry>, KaspaNodeError>;

    /// Get balance for address
    async fn get_balance(&self, address: &WalletAddress) -> Result<Amount, KaspaNodeError>;

    /// Submit signed transaction
    async fn submit_transaction(&self, tx: SignedTransaction) -> Result<TransactionId, KaspaNodeError>;

    /// Get current network info
    async fn get_network_info(&self) -> Result<NetworkInfo, KaspaNodeError>;

    /// Check if node is connected and synced
    async fn is_healthy(&self) -> bool;
}

/// Signed transaction ready for submission
#[derive(Debug, Clone)]
pub struct SignedTransaction {
    pub id: String,
    pub raw: Vec<u8>,
}

/// Network information
#[derive(Debug, Clone)]
pub struct NetworkInfo {
    pub network_id: String,
    pub is_synced: bool,
    pub block_count: u64,
    pub header_count: u64,
}

/// Kaspa node errors
#[derive(Debug, Clone, thiserror::Error)]
pub enum KaspaNodeError {
    #[error("Connection failed: {0}")]
    ConnectionFailed(String),

    #[error("RPC error: {0}")]
    RpcError(String),

    #[error("Transaction rejected: {0}")]
    TransactionRejected(String),

    #[error("Insufficient funds")]
    InsufficientFunds,

    #[error("Invalid address: {0}")]
    InvalidAddress(String),

    #[error("Node not synced")]
    NotSynced,
}
```

---

### 4.2 Создать TransactionBuilder

**Файл:** `src/features/claim/infrastructure/kaspa/mod.rs`

```rust
//! Kaspa infrastructure

mod client;
mod tx_builder;

pub use client::KaspaNodeClient;
pub use tx_builder::TransactionBuilder;
```

**Файл:** `src/features/claim/infrastructure/kaspa/tx_builder.rs`

```rust
//! Transaction Builder for Kaspa
//!
//! Based on rothschild/src/main.rs pattern

use kaspa_addresses::Address;
use kaspa_consensus_core::{
    hashing::sighash::{SigHashReusedValues, calc_schnorr_signature_hash},
    hashing::sighash_type::SIG_HASH_ALL,
    sign::sign_with_multiple_v2,
    subnets::SUBNETWORK_ID_NATIVE,
    tx::{
        MutableTransaction, ScriptPublicKey, Transaction, TransactionId,
        TransactionInput, TransactionOutpoint, TransactionOutput, UtxoEntry,
    },
};
use kaspa_txscript::pay_to_address_script;

use crate::features::claim::application::ports::{
    KaspaNodeError, Outpoint, SignedTransaction, UtxoEntry as PortUtxoEntry,
};
use crate::shared::domain::value_objects::{Amount, WalletAddress};

/// Minimum fee per mass
const MINIMUM_FEE_PER_MASS: u64 = 1;

/// Transaction builder for faucet payouts
pub struct TransactionBuilder {
    private_key: [u8; 32],
    faucet_address: Address,
}

impl TransactionBuilder {
    pub fn new(private_key: [u8; 32], faucet_address: Address) -> Self {
        Self {
            private_key,
            faucet_address,
        }
    }

    /// Build and sign a payout transaction
    pub fn build_payout(
        &self,
        recipient: &Address,
        amount: Amount,
        utxos: Vec<PortUtxoEntry>,
    ) -> Result<SignedTransaction, KaspaNodeError> {
        // 1. Calculate required amount with fee estimate
        let payout_amount = amount.as_sompi();
        let estimated_fee = self.estimate_fee(1, 2); // 1 input estimate, 2 outputs

        // 2. Select UTXOs
        let (selected_utxos, total_input) = self.select_utxos(utxos, payout_amount + estimated_fee)?;

        // 3. Calculate actual fee based on selected inputs
        let actual_fee = self.estimate_fee(selected_utxos.len(), 2);

        // 4. Calculate change
        let change = total_input
            .checked_sub(payout_amount + actual_fee)
            .ok_or(KaspaNodeError::InsufficientFunds)?;

        // 5. Build inputs
        let inputs: Vec<TransactionInput> = selected_utxos
            .iter()
            .map(|utxo| {
                TransactionInput::new(
                    TransactionOutpoint::new(
                        utxo.outpoint.transaction_id.parse().unwrap(),
                        utxo.outpoint.index,
                    ),
                    vec![],
                    0,
                    1, // sig_op_count
                )
            })
            .collect();

        // 6. Build outputs
        let mut outputs = vec![
            // Payout to recipient
            TransactionOutput::new(payout_amount, pay_to_address_script(recipient)),
        ];

        // Add change output if non-dust
        if change > 1000 {
            // Dust threshold
            outputs.push(TransactionOutput::new(
                change,
                pay_to_address_script(&self.faucet_address),
            ));
        }

        // 7. Create transaction
        let tx = Transaction::new(
            0,     // version
            inputs,
            outputs,
            0,     // lock_time
            SUBNETWORK_ID_NATIVE,
            0,     // gas
            vec![], // payload
        );

        // 8. Convert UTXOs for signing
        let utxo_entries: Vec<UtxoEntry> = selected_utxos
            .iter()
            .map(|u| UtxoEntry {
                amount: u.amount.as_sompi(),
                script_public_key: ScriptPublicKey::from_vec(0, u.script_public_key.clone()),
                block_daa_score: u.block_daa_score,
                is_coinbase: u.is_coinbase,
            })
            .collect();

        // 9. Sign transaction
        let mut mutable_tx = MutableTransaction::with_entries(tx, utxo_entries);
        let signed_tx = self.sign_transaction(&mut mutable_tx)?;

        // 10. Serialize for submission
        let tx_id = signed_tx.id().to_string();

        Ok(SignedTransaction {
            id: tx_id,
            raw: signed_tx.to_bytes(),
        })
    }

    fn select_utxos(
        &self,
        utxos: Vec<PortUtxoEntry>,
        required: u64,
    ) -> Result<(Vec<PortUtxoEntry>, u64), KaspaNodeError> {
        // Sort by amount descending for greedy selection
        let mut sorted_utxos = utxos;
        sorted_utxos.sort_by(|a, b| b.amount.as_sompi().cmp(&a.amount.as_sompi()));

        let mut selected = Vec::new();
        let mut total = 0u64;

        for utxo in sorted_utxos {
            if total >= required {
                break;
            }
            total += utxo.amount.as_sompi();
            selected.push(utxo);
        }

        if total < required {
            return Err(KaspaNodeError::InsufficientFunds);
        }

        Ok((selected, total))
    }

    fn estimate_fee(&self, input_count: usize, output_count: usize) -> u64 {
        // Rough estimation: ~150 bytes per input, ~35 bytes per output
        let mass = (input_count * 150 + output_count * 35) as u64;
        mass * MINIMUM_FEE_PER_MASS
    }

    fn sign_transaction(&self, tx: &mut MutableTransaction) -> Result<Transaction, KaspaNodeError> {
        let mut reused_values = SigHashReusedValues::new();

        for i in 0..tx.tx.inputs.len() {
            let sig_hash = calc_schnorr_signature_hash(
                &tx.as_verifiable(),
                i,
                SIG_HASH_ALL,
                &mut reused_values,
            );

            let sig = sign_with_multiple_v2(&self.private_key, sig_hash)
                .map_err(|e| KaspaNodeError::RpcError(format!("Signing failed: {:?}", e)))?;

            // Create signature script
            tx.tx.inputs[i].signature_script = sig;
        }

        Ok(tx.tx.clone())
    }
}
```

---

### 4.3 Создать KaspaNodeClient (Adapter)

**Файл:** `src/features/claim/infrastructure/kaspa/client.rs`

```rust
//! Kaspa Node Client - wRPC implementation

use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use kaspa_addresses::Address;
use kaspa_rpc_core::{api::rpc::RpcApi, RpcUtxoEntry};
use kaspa_wrpc_client::{KaspaRpcClient, WrpcEncoding};
use shaku::Component;
use tokio::sync::RwLock;
use tracing::{info, warn};

use crate::bootstrap::config::NetworkSettings;
use crate::features::claim::application::ports::{
    KaspaNodeError, KaspaNodePort, NetworkInfo, Outpoint, SignedTransaction, UtxoEntry,
};
use crate::shared::domain::value_objects::{Amount, TransactionId, WalletAddress};

/// Kaspa Node Client implementation using wRPC
pub struct KaspaNodeClient {
    client: Arc<RwLock<Option<KaspaRpcClient>>>,
    rpc_url: String,
    network_id: String,
}

impl KaspaNodeClient {
    pub async fn new(settings: &NetworkSettings) -> Result<Self, KaspaNodeError> {
        let client = Self {
            client: Arc::new(RwLock::new(None)),
            rpc_url: settings.rpc_url.clone(),
            network_id: settings.network_id.clone(),
        };

        client.connect().await?;

        Ok(client)
    }

    async fn connect(&self) -> Result<(), KaspaNodeError> {
        let client = KaspaRpcClient::new(
            WrpcEncoding::Borsh,
            Some(&self.rpc_url),
            None,
            None,
            None,
        )
        .map_err(|e| KaspaNodeError::ConnectionFailed(e.to_string()))?;

        client
            .connect(Some(Duration::from_secs(10)))
            .await
            .map_err(|e| KaspaNodeError::ConnectionFailed(e.to_string()))?;

        info!("Connected to Kaspa node: {}", self.rpc_url);

        *self.client.write().await = Some(client);

        Ok(())
    }

    async fn get_client(&self) -> Result<KaspaRpcClient, KaspaNodeError> {
        let guard = self.client.read().await;
        guard
            .clone()
            .ok_or_else(|| KaspaNodeError::ConnectionFailed("Not connected".to_string()))
    }

    async fn ensure_connected(&self) -> Result<(), KaspaNodeError> {
        let guard = self.client.read().await;
        if guard.is_none() {
            drop(guard);
            self.connect().await?;
        }
        Ok(())
    }
}

#[async_trait]
impl KaspaNodePort for KaspaNodeClient {
    async fn get_utxos(&self, address: &WalletAddress) -> Result<Vec<UtxoEntry>, KaspaNodeError> {
        self.ensure_connected().await?;
        let client = self.get_client().await?;

        let kaspa_address: Address = address
            .as_str()
            .parse()
            .map_err(|e| KaspaNodeError::InvalidAddress(format!("{:?}", e)))?;

        let response = client
            .get_utxos_by_addresses(vec![kaspa_address])
            .await
            .map_err(|e| KaspaNodeError::RpcError(e.to_string()))?;

        let utxos = response
            .into_iter()
            .map(|entry| UtxoEntry {
                outpoint: Outpoint {
                    transaction_id: entry.outpoint.transaction_id.to_string(),
                    index: entry.outpoint.index,
                },
                amount: Amount::from_sompi(entry.utxo_entry.amount),
                script_public_key: entry.utxo_entry.script_public_key.script().to_vec(),
                block_daa_score: entry.utxo_entry.block_daa_score,
                is_coinbase: entry.utxo_entry.is_coinbase,
            })
            .collect();

        Ok(utxos)
    }

    async fn get_balance(&self, address: &WalletAddress) -> Result<Amount, KaspaNodeError> {
        self.ensure_connected().await?;
        let client = self.get_client().await?;

        let kaspa_address: Address = address
            .as_str()
            .parse()
            .map_err(|e| KaspaNodeError::InvalidAddress(format!("{:?}", e)))?;

        let response = client
            .get_balance_by_address(kaspa_address)
            .await
            .map_err(|e| KaspaNodeError::RpcError(e.to_string()))?;

        Ok(Amount::from_sompi(response.balance))
    }

    async fn submit_transaction(
        &self,
        tx: SignedTransaction,
    ) -> Result<TransactionId, KaspaNodeError> {
        self.ensure_connected().await?;
        let client = self.get_client().await?;

        // Deserialize transaction
        let transaction = kaspa_consensus_core::tx::Transaction::from_bytes(&tx.raw)
            .map_err(|e| KaspaNodeError::RpcError(format!("Invalid transaction: {:?}", e)))?;

        // Submit
        let response = client
            .submit_transaction(transaction.into(), false)
            .await
            .map_err(|e| KaspaNodeError::TransactionRejected(e.to_string()))?;

        info!("Transaction submitted: {}", response.transaction_id);

        Ok(TransactionId::new(response.transaction_id.to_string()))
    }

    async fn get_network_info(&self) -> Result<NetworkInfo, KaspaNodeError> {
        self.ensure_connected().await?;
        let client = self.get_client().await?;

        let info = client
            .get_info()
            .await
            .map_err(|e| KaspaNodeError::RpcError(e.to_string()))?;

        let sync = client
            .get_sync_status()
            .await
            .map_err(|e| KaspaNodeError::RpcError(e.to_string()))?;

        Ok(NetworkInfo {
            network_id: info.network_id.to_string(),
            is_synced: sync,
            block_count: info.block_count,
            header_count: info.header_count,
        })
    }

    async fn is_healthy(&self) -> bool {
        match self.get_network_info().await {
            Ok(info) => info.is_synced,
            Err(e) => {
                warn!("Kaspa node health check failed: {}", e);
                false
            }
        }
    }
}
```

---

### 4.4 Создать фабрику для multi-network

**Файл:** `src/features/claim/infrastructure/kaspa/factory.rs`

```rust
//! Factory for creating Kaspa clients per network

use std::collections::HashMap;
use std::sync::Arc;

use tokio::sync::RwLock;

use crate::bootstrap::config::NetworkSettings;
use crate::features::claim::application::ports::{KaspaNodeError, KaspaNodePort};

use super::client::KaspaNodeClient;

/// Factory for managing Kaspa clients per network
pub struct KaspaClientFactory {
    clients: RwLock<HashMap<String, Arc<dyn KaspaNodePort>>>,
}

impl KaspaClientFactory {
    pub fn new() -> Self {
        Self {
            clients: RwLock::new(HashMap::new()),
        }
    }

    /// Get or create client for network
    pub async fn get_client(
        &self,
        network: &str,
        settings: &NetworkSettings,
    ) -> Result<Arc<dyn KaspaNodePort>, KaspaNodeError> {
        // Check if already exists
        {
            let clients = self.clients.read().await;
            if let Some(client) = clients.get(network) {
                return Ok(client.clone());
            }
        }

        // Create new client
        let client = KaspaNodeClient::new(settings).await?;
        let client: Arc<dyn KaspaNodePort> = Arc::new(client);

        // Store
        {
            let mut clients = self.clients.write().await;
            clients.insert(network.to_string(), client.clone());
        }

        Ok(client)
    }

    /// Check health of all clients
    pub async fn health_check_all(&self) -> HashMap<String, bool> {
        let clients = self.clients.read().await;
        let mut results = HashMap::new();

        for (network, client) in clients.iter() {
            results.insert(network.clone(), client.is_healthy().await);
        }

        results
    }
}

impl Default for KaspaClientFactory {
    fn default() -> Self {
        Self::new()
    }
}
```

Обновить mod.rs:

**Файл:** `src/features/claim/infrastructure/kaspa/mod.rs` (обновление)

```rust
//! Kaspa infrastructure

mod client;
mod tx_builder;
mod factory;

pub use client::KaspaNodeClient;
pub use tx_builder::TransactionBuilder;
pub use factory::KaspaClientFactory;
```

---

### 4.5 Интеграция с bootstrap

**Файл:** `src/bootstrap/kaspa.rs`

```rust
//! Kaspa clients initialization

use std::collections::HashMap;
use std::sync::Arc;

use anyhow::Result;
use secrecy::ExposeSecret;
use tracing::info;

use crate::bootstrap::config::{AppConfig, NetworkSettings};
use crate::features::claim::infrastructure::kaspa::{KaspaClientFactory, TransactionBuilder};

/// Initialize Kaspa infrastructure for all enabled networks
pub async fn init_kaspa(
    config: &AppConfig,
) -> Result<(KaspaClientFactory, HashMap<String, TransactionBuilder>)> {
    let factory = KaspaClientFactory::new();
    let mut builders = HashMap::new();

    for (network_name, settings) in &config.networks {
        if !settings.enabled {
            continue;
        }

        info!("Initializing Kaspa client for network: {}", network_name);

        // Create client
        let _client = factory.get_client(network_name, settings).await?;

        // Create TX builder
        let private_key = parse_private_key(settings)?;
        let faucet_address = settings
            .faucet_address
            .parse()
            .map_err(|e| anyhow::anyhow!("Invalid faucet address: {:?}", e))?;

        let builder = TransactionBuilder::new(private_key, faucet_address);
        builders.insert(network_name.clone(), builder);

        info!("Kaspa client ready for: {}", network_name);
    }

    Ok((factory, builders))
}

fn parse_private_key(settings: &NetworkSettings) -> Result<[u8; 32]> {
    let key_str = settings.private_key.expose_secret();

    // Handle hex format
    let key_bytes = if key_str.starts_with("0x") {
        hex::decode(&key_str[2..])?
    } else {
        hex::decode(key_str)?
    };

    if key_bytes.len() != 32 {
        return Err(anyhow::anyhow!(
            "Invalid private key length: expected 32 bytes, got {}",
            key_bytes.len()
        ));
    }

    let mut key = [0u8; 32];
    key.copy_from_slice(&key_bytes);
    Ok(key)
}
```

Обновить bootstrap/mod.rs:

**Файл:** `src/bootstrap/mod.rs` (обновление)

```rust
//! Application bootstrap - initialization and configuration

pub mod config;
pub mod di;
pub mod server;
pub mod kaspa;
mod tracing;

pub use self::tracing::init_tracing;
```

---

## Проверка

```bash
# 1. Запустить локальный devnet (или использовать testnet)
# Для devnet нужен запущенный kaspad

# 2. Проверить конфигурацию
cat config/default.toml | grep -A5 "\[networks.devnet\]"

# 3. Сборка
cargo build

# 4. Запуск с логами
RUST_LOG=debug cargo run

# 5. Проверить health (должен показать статус подключения)
curl http://localhost:8080/ready
```

---

## Checklist

- [ ] KaspaNodePort trait создан
- [ ] UtxoEntry, SignedTransaction и NetworkInfo созданы
- [ ] TransactionBuilder создан (на основе rothschild)
- [ ] KaspaNodeClient реализует KaspaNodePort
- [ ] KaspaClientFactory для multi-network
- [ ] Bootstrap инициализирует Kaspa clients
- [ ] Обработка ошибок (connection, RPC, TX rejected)
- [ ] `cargo build` проходит

---

## Следующий шаг

→ Перейти к `05-infrastructure-cache.md`
