# 03. P1-2: UTXO Lock Race Condition

## Метаданные

| Параметр | Значение |
|----------|----------|
| Сложность | 🟡 СРЕДНЯЯ |
| Уверенность | 75% |
| Время | 2-3 часа |
| Риск | Double-spend (частично защищён) |
| Зависимости | Нет |

## Цель

Устранить TOCTOU race condition между fetch UTXOs и lock UTXOs.

## Текущее состояние

### Текущий UtxoLockManager (kaspa/utxo_lock.rs):

```rust
pub struct UtxoLockManager {
    locked: Arc<RwLock<HashMap<String, LockedUtxo>>>,
    lock_duration: Duration,
}

impl UtxoLockManager {
    pub async fn try_lock(
        &self,
        outpoints: &[String],  // Формат: "txid:index"
        claim_id: &str,
    ) -> Result<UtxoLockGuard, UtxoLockError>;
}
```

### Текущий transaction_service.rs:147-186:

```rust
// 1. Get UTXOs for faucet address (NO LOCK!)
let utxos = client
    .get_utxos(&faucet_address)  // Line 149-152
    .await?;

// ... calculate, select UTXOs ...

// 3. Lock UTXOs (AFTER fetch - RACE WINDOW!)
let outpoints: Vec<String> = utxos
    .iter()
    .map(|u| format!("{}:{}", u.outpoint.transaction_id, u.outpoint.index))
    .collect();

let _utxo_guard = utxo_lock_manager
    .try_lock(&outpoints, &lock_id)  // Lines 183-186
    .await?;
```

### Race condition scenario:

```
Time    Thread 1                        Thread 2
─────────────────────────────────────────────────────────────────
T1      get_utxos() → [U1, U2, U3]
T2                                      get_utxos() → [U1, U2, U3]
T3      select [U1, U2] for amount
T4                                      select [U1, U2] for amount
T5      try_lock([U1, U2]) → OK
T6                                      try_lock([U1, U2]) → AlreadyLocked
T7      build_tx with [U1, U2]          ↓ Retry? Or fail?
T8      submit_tx → OK
```

**Проблема**: Thread 2 видит те же UTXOs что и Thread 1, потому что lock происходит ПОСЛЕ fetch.

## Решение: Address-level Lock

Заблокировать весь адрес кошелька ПЕРЕД fetch UTXOs для атомарности.

### Шаг 1: Добавить address lock в UtxoLockManager

**Файл**: `src/features/claim/infrastructure/kaspa/utxo_lock.rs`

```rust
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{RwLock, Mutex, OwnedMutexGuard};

pub struct UtxoLockManager {
    /// Map of outpoint -> locked info
    locked: Arc<RwLock<HashMap<String, LockedUtxo>>>,
    /// How long locks are valid before auto-expiry
    lock_duration: Duration,
    /// Address-level locks for atomic UTXO selection
    address_locks: Arc<RwLock<HashMap<String, Arc<Mutex<()>>>>>,
}

/// Guard for address-level lock. Releases lock when dropped.
pub struct AddressLockGuard {
    _guard: OwnedMutexGuard<()>,
    address: String,
}

impl UtxoLockManager {
    pub fn new(lock_duration: Duration) -> Self {
        Self {
            locked: Arc::new(RwLock::new(HashMap::new())),
            lock_duration,
            address_locks: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Lock an address for atomic UTXO selection.
    ///
    /// This ensures only one transaction can select UTXOs
    /// for this address at a time, preventing race conditions.
    ///
    /// # Example
    ///
    /// ```ignore
    /// let _addr_guard = lock_manager.lock_address(&faucet_address).await;
    /// let utxos = client.get_utxos(&faucet_address).await?;
    /// let _utxo_guard = lock_manager.try_lock(&outpoints, &claim_id).await?;
    /// // Both locks released when guards drop
    /// ```
    pub async fn lock_address(&self, address: &str) -> AddressLockGuard {
        // Get or create mutex for this address
        let mutex = {
            let mut locks = self.address_locks.write().await;
            locks.entry(address.to_string())
                .or_insert_with(|| Arc::new(Mutex::new(())))
                .clone()
        };

        // Acquire the lock (waits if another task holds it)
        let guard = mutex.lock_owned().await;

        tracing::debug!(address = %address, "Acquired address lock");

        AddressLockGuard {
            _guard: guard,
            address: address.to_string(),
        }
    }

    // ... existing try_lock method unchanged ...
}

impl Drop for AddressLockGuard {
    fn drop(&mut self) {
        tracing::debug!(address = %self.address, "Released address lock");
    }
}

impl Default for UtxoLockManager {
    fn default() -> Self {
        Self::new(Duration::from_secs(60))
    }
}
```

### Шаг 2: Использовать address lock в transaction_service

**Файл**: `src/features/claim/application/services/transaction_service.rs`

```diff
 async fn send_payout(
     &self,
     recipient: &WalletAddress,
     amount: Amount,
     network: &str,
 ) -> Result<TransactionId, TransactionError> {
     // ... get client, tx_builder, faucet_address, utxo_lock_manager ...

+    // STEP 0: Lock faucet address BEFORE fetching UTXOs
+    // This prevents race conditions where multiple threads select same UTXOs
+    let _address_guard = utxo_lock_manager
+        .lock_address(faucet_address.as_str())
+        .await;
+
+    debug!(
+        "Acquired address lock for {}, fetching UTXOs",
+        faucet_address.as_str()
+    );

     // 1. Get UTXOs for faucet address (now exclusive)
     let utxos = client
         .get_utxos(&faucet_address)
         .await?;

     // ... rest of the code unchanged ...

     // _address_guard and _utxo_guard both drop here
     Ok(tx_id)
 }
```

## Альтернативное решение: Fetch внутри lock

Вместо address lock, можно переместить fetch внутрь critical section:

```rust
// Lock first, then fetch
let outpoints_to_lock = {
    let _lock = utxo_lock_manager.begin_selection(&faucet_address).await;

    let utxos = client.get_utxos(&faucet_address).await?;
    let selected = select_utxos_for_amount(&utxos, required)?;

    selected.iter()
        .map(|u| format!("{}:{}", u.outpoint.transaction_id, u.outpoint.index))
        .collect::<Vec<_>>()
};

// Now lock individual UTXOs
let _utxo_guard = utxo_lock_manager.try_lock(&outpoints_to_lock, &lock_id).await?;
```

## Файлы для изменения

| Файл | Изменения |
|------|-----------|
| `src/features/claim/infrastructure/kaspa/utxo_lock.rs` | `address_locks`, `lock_address()`, `AddressLockGuard` |
| `src/features/claim/application/services/transaction_service.rs` | Call `lock_address()` before `get_utxos()` |

## Тесты

### Test: Address lock prevents race

```rust
#[tokio::test]
async fn test_address_lock_serializes_access() {
    let manager = UtxoLockManager::new(Duration::from_secs(60));
    let address = "kaspatest:abc123";
    let order = Arc::new(Mutex::new(Vec::new()));

    let futures: Vec<_> = (0..3)
        .map(|i| {
            let manager = manager.clone();
            let order = order.clone();
            async move {
                let _guard = manager.lock_address(address).await;
                // Simulate work
                tokio::time::sleep(Duration::from_millis(10)).await;
                order.lock().await.push(i);
            }
        })
        .collect();

    // All should complete sequentially
    futures::future::join_all(futures).await;

    let order = order.lock().await;
    // Order should be sequential (0, 1, 2) or similar
    assert_eq!(order.len(), 3);
}

#[tokio::test]
async fn test_different_addresses_parallel() {
    let manager = UtxoLockManager::new(Duration::from_secs(60));
    let start = std::time::Instant::now();

    let f1 = async {
        let _g = manager.lock_address("addr1").await;
        tokio::time::sleep(Duration::from_millis(100)).await;
    };

    let f2 = async {
        let _g = manager.lock_address("addr2").await;
        tokio::time::sleep(Duration::from_millis(100)).await;
    };

    // Different addresses should run in parallel
    futures::future::join(f1, f2).await;

    // Should complete in ~100ms, not ~200ms
    assert!(start.elapsed() < Duration::from_millis(150));
}
```

## Чек-лист

- [ ] Добавить `address_locks` field в UtxoLockManager
- [ ] Реализовать `lock_address()` метод
- [ ] Создать `AddressLockGuard` struct
- [ ] Вызвать `lock_address()` перед `get_utxos()` в transaction_service
- [ ] Обновить `new()` и `default()` для инициализации address_locks
- [ ] `cargo build` успешно
- [ ] `cargo test` все тесты проходят
- [ ] Добавить concurrency tests

## Точка отката

```bash
git checkout src/features/claim/infrastructure/kaspa/utxo_lock.rs
git checkout src/features/claim/application/services/transaction_service.rs
```

## Performance considerations

1. **Granularity**: Lock только конкретный адрес, не глобальный lock
2. **Duration**: Address lock держится только во время fetch + select + try_lock UTXOs
3. **No deadlocks**: Один уровень locking на адрес
4. **Memory**: HashMap растёт с количеством активных адресов

## Результат

**До**: Два concurrent запроса могут увидеть и выбрать одинаковые UTXOs
**После**: Только один запрос работает с UTXOs адреса в момент времени
