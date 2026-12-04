# Fix Plan: Iteration 4 - Kaspa Infrastructure

## Обзор проблем

| Категория | CRITICAL | HIGH | MEDIUM | LOW |
|-----------|----------|------|--------|-----|
| Security | 2 | 2 | 1 | 0 |
| Concurrency | 2 | 2 | 1 | 0 |
| TX Building | 1 | 3 | 2 | 1 |
| Connection | 0 | 1 | 1 | 1 |
| **ИТОГО** | **5** | **8** | **5** | **2** |

---

## CRITICAL Fixes

### FIX-4.1: Double-spend vulnerability - No UTXO locking

**Проблема:** При параллельных запросах одни и те же UTXO могут быть использованы дважды

**Файл:** `src/features/claim/infrastructure/kaspa/client.rs`

**Решение:** Добавить UTXO locking механизм

```rust
use std::collections::HashSet;
use std::sync::Arc;
use tokio::sync::RwLock;
use chrono::{DateTime, Utc, Duration};

/// Locked UTXO entry with expiration
#[derive(Debug, Clone)]
struct LockedUtxo {
    outpoint: String, // txid:index
    locked_at: DateTime<Utc>,
    locked_by: String, // claim_id
}

/// UTXO lock manager to prevent double-spend
pub struct UtxoLockManager {
    locked: Arc<RwLock<HashMap<String, LockedUtxo>>>,
    lock_duration: Duration,
}

impl UtxoLockManager {
    pub fn new(lock_duration_secs: i64) -> Self {
        Self {
            locked: Arc::new(RwLock::new(HashMap::new())),
            lock_duration: Duration::seconds(lock_duration_secs),
        }
    }

    /// Try to lock UTXOs for a claim
    /// Returns Ok if all UTXOs locked, Err if any already locked
    pub async fn try_lock(
        &self,
        utxos: &[UtxoEntry],
        claim_id: &str,
    ) -> Result<UtxoLockGuard, UtxoLockError> {
        let now = Utc::now();
        let mut locked = self.locked.write().await;

        // First, clean up expired locks
        locked.retain(|_, v| now - v.locked_at < self.lock_duration);

        // Check if any UTXO is already locked
        let outpoints: Vec<String> = utxos
            .iter()
            .map(|u| format!("{}:{}", u.outpoint.transaction_id, u.outpoint.index))
            .collect();

        for outpoint in &outpoints {
            if let Some(existing) = locked.get(outpoint) {
                return Err(UtxoLockError::AlreadyLocked {
                    outpoint: outpoint.clone(),
                    locked_by: existing.locked_by.clone(),
                });
            }
        }

        // Lock all UTXOs
        for outpoint in &outpoints {
            locked.insert(
                outpoint.clone(),
                LockedUtxo {
                    outpoint: outpoint.clone(),
                    locked_at: now,
                    locked_by: claim_id.to_string(),
                },
            );
        }

        Ok(UtxoLockGuard {
            manager: self.locked.clone(),
            outpoints,
        })
    }

    /// Release locks manually (normally done by guard drop)
    pub async fn release(&self, outpoints: &[String]) {
        let mut locked = self.locked.write().await;
        for outpoint in outpoints {
            locked.remove(outpoint);
        }
    }
}

/// RAII guard that releases locks on drop
pub struct UtxoLockGuard {
    manager: Arc<RwLock<HashMap<String, LockedUtxo>>>,
    outpoints: Vec<String>,
}

impl Drop for UtxoLockGuard {
    fn drop(&mut self) {
        // Spawn task to release locks (can't await in drop)
        let manager = self.manager.clone();
        let outpoints = std::mem::take(&mut self.outpoints);

        tokio::spawn(async move {
            let mut locked = manager.write().await;
            for outpoint in outpoints {
                locked.remove(&outpoint);
            }
        });
    }
}

#[derive(Debug, Error)]
pub enum UtxoLockError {
    #[error("UTXO {outpoint} already locked by {locked_by}")]
    AlreadyLocked {
        outpoint: String,
        locked_by: String,
    },
}
```

**Использование в TransactionService:**
```rust
impl TransactionService {
    pub async fn send_payout(
        &self,
        recipient: &WalletAddress,
        amount: Amount,
        network: &str,
        claim_id: &str,
    ) -> Result<TransactionId, KaspaNodeError> {
        // 1. Get UTXOs
        let utxos = self.kaspa_client.get_utxos(&self.faucet_address).await?;

        // 2. Select UTXOs for amount
        let selected = self.select_utxos(&utxos, amount)?;

        // 3. Try to lock selected UTXOs
        let _lock_guard = self.utxo_lock_manager
            .try_lock(&selected, claim_id)
            .await
            .map_err(|e| KaspaNodeError::UtxoLocked(e.to_string()))?;

        // 4. Build and submit transaction
        // Lock is automatically released when _lock_guard is dropped
        let tx = self.tx_builder.build_payout(recipient, amount, &selected)?;
        let tx_id = self.kaspa_client.submit_transaction(tx).await?;

        Ok(tx_id)
    }
}
```

---

### FIX-4.2: Race condition in get_client()

**Проблема:** Несколько потоков могут одновременно создать клиента

**Файл:** `src/features/claim/infrastructure/kaspa/client.rs`

**ДО:**
```rust
pub async fn get_client(&self, network: &str) -> Result<Arc<KaspaRpcClient>, ...> {
    // Check cache
    if let Some(client) = self.clients.read().await.get(network) {
        return Ok(client.clone());
    }

    // Create new client (RACE CONDITION!)
    let client = self.create_client(network).await?;

    // Insert into cache
    self.clients.write().await.insert(network.to_string(), client.clone());

    Ok(client)
}
```

**ПОСЛЕ:**
```rust
use tokio::sync::Mutex;

pub struct KaspaClientFactory {
    clients: RwLock<HashMap<String, Arc<KaspaRpcClient>>>,
    creation_locks: Mutex<HashMap<String, Arc<Mutex<()>>>>,
    // ...
}

impl KaspaClientFactory {
    pub async fn get_client(&self, network: &str) -> Result<Arc<KaspaRpcClient>, ...> {
        // Fast path: check cache with read lock
        if let Some(client) = self.clients.read().await.get(network) {
            if client.is_connected() {
                return Ok(client.clone());
            }
        }

        // Get per-network creation lock
        let creation_lock = {
            let mut locks = self.creation_locks.lock().await;
            locks
                .entry(network.to_string())
                .or_insert_with(|| Arc::new(Mutex::new(())))
                .clone()
        };

        // Acquire creation lock for this network
        let _guard = creation_lock.lock().await;

        // Double-check after acquiring lock
        if let Some(client) = self.clients.read().await.get(network) {
            if client.is_connected() {
                return Ok(client.clone());
            }
        }

        // Create new client (single writer)
        let client = self.create_client(network).await?;

        // Insert into cache
        self.clients.write().await.insert(network.to_string(), client.clone());

        Ok(client)
    }
}
```

---

### FIX-4.3: Off-by-one error in is_utxo_spendable()

**Проблема:** `<` вместо `<=` для проверки DAA score

**Файл:** `src/features/claim/infrastructure/kaspa/tx_builder.rs`

**ДО:**
```rust
fn is_utxo_spendable(&self, utxo: &UtxoEntry, current_daa: u64) -> bool {
    // Maturity check
    let age = current_daa - utxo.block_daa_score;
    age < COINBASE_MATURITY  // ОШИБКА: < вместо >=
}
```

**ПОСЛЕ:**
```rust
/// Check if UTXO has reached required maturity
fn is_utxo_spendable(&self, utxo: &UtxoEntry, current_daa: u64) -> bool {
    // Non-coinbase UTXOs are always spendable
    if !utxo.is_coinbase {
        return true;
    }

    // Coinbase requires maturity
    let age = current_daa.saturating_sub(utxo.block_daa_score);
    age >= COINBASE_MATURITY  // Исправлено: >= вместо <
}

const COINBASE_MATURITY: u64 = 100; // Kaspa requires 100 confirmations for coinbase
```

---

### FIX-4.4: Incorrect fee calculation

**Проблема:** Циклическая зависимость между fee и change

**Файл:** `src/features/claim/infrastructure/kaspa/tx_builder.rs`

**ДО:**
```rust
fn calculate_fee(&self, inputs: usize, outputs: usize) -> u64 {
    let size = inputs * 148 + outputs * 34 + 10;
    size as u64 * self.fee_rate
}

// Проблема: outputs зависит от наличия change, change зависит от fee
```

**ПОСЛЕ:**
```rust
/// Calculate fee with iterative approach to handle change output
fn calculate_fee_and_change(
    &self,
    inputs: &[UtxoEntry],
    amount: Amount,
) -> Result<(u64, Option<u64>), TxBuilderError> {
    let total_input: u64 = inputs.iter().map(|u| u.utxo_entry.amount).sum();

    // Start with 2 outputs assumption (recipient + change)
    let mut output_count = 2;
    let mut iterations = 0;
    const MAX_ITERATIONS: u32 = 10;

    loop {
        iterations += 1;
        if iterations > MAX_ITERATIONS {
            return Err(TxBuilderError::FeeCalculationFailed);
        }

        let fee = self.estimate_fee(inputs.len(), output_count);
        let total_needed = amount.as_sompi() + fee;

        if total_input < total_needed {
            return Err(TxBuilderError::InsufficientFunds {
                available: total_input,
                needed: total_needed,
            });
        }

        let change = total_input - total_needed;

        // If change is dust, absorb into fee
        if change < DUST_THRESHOLD {
            // No change output
            if output_count == 1 {
                // Already calculated with 1 output
                return Ok((fee + change, None));
            }
            output_count = 1;
            continue;
        }

        // Change output exists
        if output_count == 2 {
            return Ok((fee, Some(change)));
        }
        output_count = 2;
    }
}

const DUST_THRESHOLD: u64 = 546; // Minimum output value
```

---

### FIX-4.5: Dust output not checked

**Проблема:** Малые выплаты могут создать dust outputs

**Файл:** `src/features/claim/infrastructure/kaspa/tx_builder.rs`

**Добавить проверку:**
```rust
impl TransactionBuilder {
    pub fn build_payout(
        &self,
        recipient: &WalletAddress,
        amount: Amount,
        utxos: &[UtxoEntry],
    ) -> Result<Transaction, TxBuilderError> {
        // Validate amount is not dust
        if amount.as_sompi() < DUST_THRESHOLD {
            return Err(TxBuilderError::DustAmount {
                amount: amount.as_sompi(),
                threshold: DUST_THRESHOLD,
            });
        }

        // ... rest of build logic
    }
}

#[derive(Debug, Error)]
pub enum TxBuilderError {
    #[error("Amount {amount} is below dust threshold {threshold}")]
    DustAmount { amount: u64, threshold: u64 },

    #[error("Insufficient funds: available {available}, needed {needed}")]
    InsufficientFunds { available: u64, needed: u64 },

    // ...
}
```

---

## HIGH Priority Fixes

### FIX-4.6: Memory leak - clients never cleaned

**Проблема:** Клиенты никогда не удаляются из кеша

**Файл:** `src/features/claim/infrastructure/kaspa/client.rs`

**Добавить cleanup механизм:**
```rust
impl KaspaClientFactory {
    /// Start background cleanup task
    pub fn start_cleanup_task(self: &Arc<Self>) {
        let factory = Arc::clone(self);

        tokio::spawn(async move {
            let mut interval = tokio::time::interval(Duration::from_secs(60));

            loop {
                interval.tick().await;
                factory.cleanup_disconnected().await;
            }
        });
    }

    /// Remove disconnected clients from cache
    async fn cleanup_disconnected(&self) {
        let mut clients = self.clients.write().await;
        let mut to_remove = Vec::new();

        for (network, client) in clients.iter() {
            if !client.is_connected() {
                tracing::warn!("Removing disconnected client for network: {}", network);
                to_remove.push(network.clone());
            }
        }

        for network in to_remove {
            clients.remove(&network);
        }
    }

    /// Gracefully shutdown all clients
    pub async fn shutdown(&self) {
        let clients = self.clients.write().await;
        for (network, client) in clients.iter() {
            if let Err(e) = client.disconnect().await {
                tracing::error!("Error disconnecting client for {}: {}", network, e);
            }
        }
    }
}
```

---

### FIX-4.7: Hex decode can panic

**Проблема:** hex::decode без обработки ошибок

**Файл:** `src/features/claim/infrastructure/kaspa/tx_builder.rs`

**ДО:**
```rust
let private_key_bytes = hex::decode(&private_key_hex).unwrap(); // PANIC!
```

**ПОСЛЕ:**
```rust
let private_key_bytes = hex::decode(&private_key_hex)
    .map_err(|e| TxBuilderError::InvalidPrivateKey(
        format!("Invalid hex: {}", e)
    ))?;

if private_key_bytes.len() != 32 {
    return Err(TxBuilderError::InvalidPrivateKey(
        format!("Invalid length: {} (expected 32)", private_key_bytes.len())
    ));
}

let mut key_array = [0u8; 32];
key_array.copy_from_slice(&private_key_bytes);
```

---

### FIX-4.8: Missing RPC timeouts

**Проблема:** RPC вызовы без таймаутов могут зависнуть

**Файл:** `src/features/claim/infrastructure/kaspa/client.rs`

**Добавить таймауты:**
```rust
use tokio::time::{timeout, Duration};

impl KaspaNodeClient {
    const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);

    pub async fn get_utxos(&self, address: &Address) -> Result<Vec<UtxoEntry>, KaspaNodeError> {
        timeout(Self::DEFAULT_TIMEOUT, self.inner_get_utxos(address))
            .await
            .map_err(|_| KaspaNodeError::Timeout("get_utxos".to_string()))?
    }

    pub async fn submit_transaction(&self, tx: Transaction) -> Result<TransactionId, KaspaNodeError> {
        timeout(Self::DEFAULT_TIMEOUT, self.inner_submit_transaction(tx))
            .await
            .map_err(|_| KaspaNodeError::Timeout("submit_transaction".to_string()))?
    }

    pub async fn get_balance(&self, address: &Address) -> Result<u64, KaspaNodeError> {
        timeout(Self::DEFAULT_TIMEOUT, self.inner_get_balance(address))
            .await
            .map_err(|_| KaspaNodeError::Timeout("get_balance".to_string()))?
    }
}

#[derive(Debug, Error)]
pub enum KaspaNodeError {
    #[error("RPC timeout: {0}")]
    Timeout(String),

    // ... other errors
}
```

---

### FIX-4.9: Add UTXO selection strategy

**Проблема:** Нет стратегии выбора UTXO (берутся первые попавшиеся)

**Файл:** `src/features/claim/infrastructure/kaspa/tx_builder.rs`

**Добавить стратегию:**
```rust
/// UTXO selection strategies
pub enum UtxoSelectionStrategy {
    /// Select smallest UTXOs first (minimizes fragmentation)
    SmallestFirst,
    /// Select largest UTXOs first (minimizes inputs)
    LargestFirst,
    /// Select oldest UTXOs first (FIFO)
    OldestFirst,
}

impl TransactionBuilder {
    pub fn select_utxos(
        &self,
        utxos: &[UtxoEntry],
        amount: Amount,
        fee_estimate: u64,
        strategy: UtxoSelectionStrategy,
    ) -> Result<Vec<UtxoEntry>, TxBuilderError> {
        let target = amount.as_sompi() + fee_estimate;

        // Sort by strategy
        let mut sorted: Vec<_> = utxos.iter().collect();
        match strategy {
            UtxoSelectionStrategy::SmallestFirst => {
                sorted.sort_by_key(|u| u.utxo_entry.amount);
            }
            UtxoSelectionStrategy::LargestFirst => {
                sorted.sort_by_key(|u| std::cmp::Reverse(u.utxo_entry.amount));
            }
            UtxoSelectionStrategy::OldestFirst => {
                sorted.sort_by_key(|u| u.block_daa_score);
            }
        }

        // Select UTXOs until we have enough
        let mut selected = Vec::new();
        let mut total = 0u64;

        for utxo in sorted {
            if total >= target {
                break;
            }
            selected.push(utxo.clone());
            total += utxo.utxo_entry.amount;
        }

        if total < target {
            return Err(TxBuilderError::InsufficientFunds {
                available: total,
                needed: target,
            });
        }

        Ok(selected)
    }
}
```

---

### FIX-4.10: Add transaction retry logic

**Проблема:** Нет retry при временных ошибках

**Файл:** `src/features/claim/infrastructure/kaspa/client.rs`

```rust
impl KaspaNodeClient {
    const MAX_RETRIES: u32 = 3;
    const RETRY_DELAY: Duration = Duration::from_millis(500);

    pub async fn submit_transaction_with_retry(
        &self,
        tx: Transaction,
    ) -> Result<TransactionId, KaspaNodeError> {
        let mut last_error = None;

        for attempt in 1..=Self::MAX_RETRIES {
            match self.submit_transaction(tx.clone()).await {
                Ok(tx_id) => return Ok(tx_id),
                Err(e) => {
                    // Only retry on transient errors
                    if !e.is_retryable() {
                        return Err(e);
                    }

                    tracing::warn!(
                        "Transaction submit attempt {} failed: {}",
                        attempt, e
                    );
                    last_error = Some(e);

                    if attempt < Self::MAX_RETRIES {
                        tokio::time::sleep(Self::RETRY_DELAY * attempt).await;
                    }
                }
            }
        }

        Err(last_error.unwrap())
    }
}

impl KaspaNodeError {
    pub fn is_retryable(&self) -> bool {
        matches!(
            self,
            KaspaNodeError::Timeout(_)
                | KaspaNodeError::ConnectionError(_)
                | KaspaNodeError::RpcError(msg) if msg.contains("temporarily")
        )
    }
}
```

---

### FIX-4.11: Add connection health check

**Файл:** `src/features/claim/infrastructure/kaspa/client.rs`

```rust
impl KaspaNodeClient {
    /// Check if connection is healthy
    pub async fn is_healthy(&self) -> bool {
        match timeout(Duration::from_secs(5), self.get_server_info()).await {
            Ok(Ok(_)) => true,
            _ => false,
        }
    }

    /// Get server info (lightweight health check)
    async fn get_server_info(&self) -> Result<ServerInfo, KaspaNodeError> {
        self.client
            .get_server_info()
            .await
            .map_err(|e| KaspaNodeError::RpcError(e.to_string()))
    }
}
```

---

## MEDIUM Priority Fixes

### FIX-4.12: Add metrics for Kaspa operations

**Файл:** `src/features/claim/infrastructure/kaspa/client.rs`

```rust
use metrics::{counter, histogram};

impl KaspaNodeClient {
    pub async fn submit_transaction(&self, tx: Transaction) -> Result<TransactionId, KaspaNodeError> {
        let start = std::time::Instant::now();

        let result = self.inner_submit_transaction(tx).await;

        let duration = start.elapsed();
        histogram!("kaspa_rpc_duration_seconds", "method" => "submit_transaction")
            .record(duration.as_secs_f64());

        match &result {
            Ok(_) => counter!("kaspa_tx_submitted_total", "status" => "success").increment(1),
            Err(_) => counter!("kaspa_tx_submitted_total", "status" => "error").increment(1),
        }

        result
    }
}
```

---

### FIX-4.13: Validate transaction before submit

**Файл:** `src/features/claim/infrastructure/kaspa/tx_builder.rs`

```rust
impl TransactionBuilder {
    /// Validate transaction before submission
    fn validate_transaction(&self, tx: &Transaction) -> Result<(), TxBuilderError> {
        // Check inputs
        if tx.inputs.is_empty() {
            return Err(TxBuilderError::ValidationFailed("No inputs".to_string()));
        }

        // Check outputs
        if tx.outputs.is_empty() {
            return Err(TxBuilderError::ValidationFailed("No outputs".to_string()));
        }

        // Check total output doesn't exceed input
        let total_input: u64 = tx.inputs.iter()
            .filter_map(|i| i.utxo.as_ref())
            .map(|u| u.amount)
            .sum();

        let total_output: u64 = tx.outputs.iter().map(|o| o.value).sum();

        if total_output > total_input {
            return Err(TxBuilderError::ValidationFailed(
                format!("Output {} exceeds input {}", total_output, total_input)
            ));
        }

        // Check signature present
        for (i, input) in tx.inputs.iter().enumerate() {
            if input.signature_script.is_empty() {
                return Err(TxBuilderError::ValidationFailed(
                    format!("Input {} missing signature", i)
                ));
            }
        }

        Ok(())
    }
}
```

---

## LOW Priority Fixes

### FIX-4.14: Add KaspaNodePort trait for testing

**Файл:** Уже есть, но добавить mock

```rust
#[cfg(test)]
pub mod mocks {
    use super::*;
    use mockall::mock;

    mock! {
        pub KaspaNode {}

        #[async_trait]
        impl KaspaNodePort for KaspaNode {
            async fn get_utxos(&self, address: &Address) -> Result<Vec<UtxoEntry>, KaspaNodeError>;
            async fn submit_transaction(&self, tx: Transaction) -> Result<TransactionId, KaspaNodeError>;
            async fn get_balance(&self, address: &Address) -> Result<u64, KaspaNodeError>;
            async fn get_current_daa_score(&self) -> Result<u64, KaspaNodeError>;
        }
    }
}
```

---

### FIX-4.15: Log transaction details

```rust
impl KaspaNodeClient {
    pub async fn submit_transaction(&self, tx: Transaction) -> Result<TransactionId, KaspaNodeError> {
        tracing::info!(
            inputs = tx.inputs.len(),
            outputs = tx.outputs.len(),
            "Submitting transaction"
        );

        let result = self.inner_submit_transaction(tx).await;

        match &result {
            Ok(tx_id) => {
                tracing::info!(tx_id = %tx_id, "Transaction submitted successfully");
            }
            Err(e) => {
                tracing::error!(error = %e, "Transaction submission failed");
            }
        }

        result
    }
}
```

---

## Чек-лист выполнения

- [ ] FIX-4.1: UTXO locking mechanism
- [ ] FIX-4.2: Race condition в get_client()
- [ ] FIX-4.3: Off-by-one в is_utxo_spendable()
- [ ] FIX-4.4: Fee calculation fix
- [ ] FIX-4.5: Dust output validation
- [ ] FIX-4.6: Client cleanup mechanism
- [ ] FIX-4.7: Safe hex decode
- [ ] FIX-4.8: RPC timeouts
- [ ] FIX-4.9: UTXO selection strategy
- [ ] FIX-4.10: Transaction retry
- [ ] FIX-4.11: Connection health check
- [ ] FIX-4.12: Metrics
- [ ] FIX-4.13: TX validation
- [ ] FIX-4.14: Mock for testing
- [ ] FIX-4.15: Logging

## Верификация

```bash
# Тесты инфраструктуры Kaspa
cargo test --lib -- infrastructure::kaspa

# Интеграционный тест с devnet
RUST_LOG=debug cargo test -- kaspa_integration --ignored

# Проверка double-spend protection
cargo test -- utxo_lock
```
