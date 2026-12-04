# Fix Plan: Iteration 6 - Application Layer

## Обзор проблем

| Категория | CRITICAL | HIGH | MEDIUM | LOW |
|-----------|----------|------|--------|-----|
| Transactions | 2 | 2 | 1 | 0 |
| Error Handling | 1 | 2 | 2 | 1 |
| DI/Shaku | 1 | 1 | 1 | 0 |
| CQRS | 0 | 1 | 2 | 1 |
| **ИТОГО** | **4** | **6** | **6** | **2** |

---

## CRITICAL Fixes

### FIX-6.1: No transactionality in ClaimService

**Проблема:** Операции в ClaimService не обёрнуты в транзакцию

**Файл:** `src/features/claim/application/services/claim_service.rs`

**ДО:**
```rust
impl ClaimService {
    pub async fn process_claim(&self, request: ClaimRequest) -> Result<ClaimResponse, ClaimError> {
        // 1. Validate captcha
        self.captcha_verifier.verify(&request.captcha_token, request.ip).await?;

        // 2. Check rate limit
        self.rate_limiter.check(&request.address, &request.network).await?;

        // 3. Create claim
        let claim = Claim::new(...);
        self.claim_repo.save(&claim).await?; // ← Сохранено

        // 4. Send payout
        let tx_id = self.tx_service.send_payout(...).await?; // ← Если упадёт, claim останется pending!

        // 5. Update claim
        claim.complete(tx_id);
        self.claim_repo.update(&claim).await?;

        Ok(ClaimResponse { ... })
    }
}
```

**ПОСЛЕ:**
```rust
use sea_orm::TransactionTrait;

impl ClaimService {
    pub async fn process_claim(&self, request: ClaimRequest) -> Result<ClaimResponse, ClaimError> {
        // 1. Pre-transaction validations (external services)
        self.captcha_verifier.verify(&request.captcha_token, request.ip).await?;
        self.rate_limiter.check(&request.address, &request.network).await?;

        // 2. Create claim entity (not yet persisted)
        let mut claim = Claim::new(
            WalletAddress::new(request.address.clone())?,
            self.get_payout_amount(&request.network)?,
            NetworkId::new(request.network.clone())?,
            request.ip,
        );

        // 3. Transaction block
        let result = self.db.transaction::<_, ClaimResponse, ClaimError>(|txn| {
            Box::pin(async move {
                // Save pending claim
                self.claim_repo.save_in_txn(&claim, txn).await?;

                // Try to send payout
                match self.tx_service.send_payout(
                    claim.wallet_address(),
                    claim.amount(),
                    &request.network,
                    claim.id().as_str(),
                ).await {
                    Ok(tx_id) => {
                        // Success - mark completed
                        claim.complete(tx_id.clone())?;
                        self.claim_repo.update_in_txn(&claim, txn).await?;

                        Ok(ClaimResponse {
                            claim_id: claim.id().to_string(),
                            transaction_id: Some(tx_id.to_string()),
                            amount: claim.amount().as_sompi(),
                            status: ClaimStatus::Completed,
                        })
                    }
                    Err(e) => {
                        // Failure - mark failed and rollback is automatic
                        claim.fail(e.to_string())?;
                        self.claim_repo.update_in_txn(&claim, txn).await?;

                        Err(ClaimError::TransactionFailed(e.to_string()))
                    }
                }
            })
        }).await?;

        // 4. Publish events (outside transaction)
        self.publish_claim_events(&claim).await;

        Ok(result)
    }

    async fn publish_claim_events(&self, claim: &Claim) {
        for event in claim.events() {
            if let Err(e) = self.event_publisher.publish(event.clone()).await {
                tracing::error!("Failed to publish event: {}", e);
                // Don't fail the claim for event publishing errors
            }
        }
    }
}
```

---

### FIX-6.2: Event publishing errors ignored

**Проблема:** Ошибки публикации событий молча игнорируются

**Файл:** `src/features/claim/application/services/claim_service.rs`

**ДО:**
```rust
let _ = self.event_publisher.publish(event).await; // Ошибка игнорируется!
```

**ПОСЛЕ:**
```rust
/// Event publishing with retry and fallback
async fn publish_event_with_retry(&self, event: DomainEvent) {
    const MAX_RETRIES: u32 = 3;
    let mut last_error = None;

    for attempt in 1..=MAX_RETRIES {
        match self.event_publisher.publish(event.clone()).await {
            Ok(_) => return,
            Err(e) => {
                tracing::warn!(
                    attempt = attempt,
                    error = %e,
                    event_type = ?event.event_type(),
                    "Failed to publish event"
                );
                last_error = Some(e);

                if attempt < MAX_RETRIES {
                    tokio::time::sleep(Duration::from_millis(100 * attempt as u64)).await;
                }
            }
        }
    }

    // Log to dead letter queue / fallback storage
    if let Some(e) = last_error {
        tracing::error!(
            error = %e,
            event = ?event,
            "Event publishing failed after all retries"
        );

        // Store in fallback for later processing
        self.store_failed_event(event).await;
    }
}

async fn store_failed_event(&self, event: DomainEvent) {
    // Store in DB or file for later retry
    let json = serde_json::to_string(&event).unwrap_or_default();
    tracing::error!(event_json = %json, "Storing failed event for later processing");

    // Optionally save to DB
    // self.failed_events_repo.save(&event).await;
}
```

---

### FIX-6.3: Race condition in rate limiting

**Проблема:** Check и increment не атомарны

**Файл:** `src/features/rate_limit/application/services/rate_limit_service.rs`

**ДО:**
```rust
pub async fn check_and_increment(&self, key: &RateLimitKey) -> Result<bool, RateLimitError> {
    let count = self.limiter.get_count(key).await?; // ← Read

    if count >= self.limit {
        return Ok(false);
    }

    self.limiter.increment(key).await?; // ← Increment (RACE!)
    Ok(true)
}
```

**ПОСЛЕ:**
```rust
pub async fn check_and_increment(&self, key: &RateLimitKey) -> Result<RateLimitResult, RateLimitError> {
    // Use atomic operation from Redis
    let result = self.limiter.check_and_increment_atomic(
        key,
        self.get_limit(key),
        self.get_window(key),
    ).await?;

    if !result.allowed {
        tracing::info!(
            key = ?key,
            current = result.current_count,
            limit = self.get_limit(key),
            "Rate limit exceeded"
        );
    }

    Ok(result)
}
```

Это зависит от FIX-5.1 (atomic INCR + EXPIRE) и FIX-5.8 (sliding window).

---

### FIX-6.4: TransactionService is not a Shaku Component

**Проблема:** TransactionService не может быть инжектирован через DI

**Файл:** `src/features/claim/application/services/transaction_service.rs`

**ДО:**
```rust
pub struct TransactionService {
    kaspa_client: Arc<KaspaNodeClient>,
    tx_builder: TransactionBuilder,
    // ...
}

impl TransactionService {
    pub fn new(kaspa_client: Arc<KaspaNodeClient>, ...) -> Self {
        // Manual construction
    }
}
```

**ПОСЛЕ:**
```rust
use shaku::{Component, Interface};

/// Port for transaction service
#[async_trait]
pub trait TransactionServicePort: Interface + Send + Sync {
    async fn send_payout(
        &self,
        recipient: &WalletAddress,
        amount: Amount,
        network: &str,
        claim_id: &str,
    ) -> Result<TransactionId, KaspaNodeError>;

    async fn estimate_fee(
        &self,
        amount: Amount,
        network: &str,
    ) -> Result<Amount, KaspaNodeError>;
}

/// Shaku Component implementation
#[derive(Component)]
#[shaku(interface = TransactionServicePort)]
pub struct TransactionService {
    #[shaku(inject)]
    kaspa_factory: Arc<dyn KaspaClientFactoryPort>,

    #[shaku(inject)]
    utxo_lock_manager: Arc<dyn UtxoLockManagerPort>,

    #[shaku(inject)]
    config: Arc<AppConfig>,
}

#[async_trait]
impl TransactionServicePort for TransactionService {
    async fn send_payout(
        &self,
        recipient: &WalletAddress,
        amount: Amount,
        network: &str,
        claim_id: &str,
    ) -> Result<TransactionId, KaspaNodeError> {
        let network_config = self.config.networks.get(network)
            .ok_or_else(|| KaspaNodeError::UnknownNetwork(network.to_string()))?;

        let kaspa_client = self.kaspa_factory.get_client(network).await?;
        let tx_builder = self.create_tx_builder(network_config)?;

        // ... rest of implementation
    }
}
```

---

## HIGH Priority Fixes

### FIX-6.5: Domain invariants ignored (status transitions)

**Проблема:** Код напрямую меняет статусы без проверки инвариантов

**Файл:** `src/features/claim/application/services/claim_service.rs`

**ДО:**
```rust
claim.status = ClaimStatus::Completed; // Direct assignment!
```

**ПОСЛЕ:**
```rust
// Use domain methods that enforce invariants
claim.complete(tx_id)?; // Returns Result, validates state machine
```

Это зависит от FIX-2.3 (Claim aggregate generates events).

---

### FIX-6.6: No idempotency for claims

**Проблема:** Повторный запрос может создать дублирующий claim

**Файл:** `src/features/claim/application/services/claim_service.rs`

**Добавить idempotency key:**
```rust
impl ClaimService {
    pub async fn process_claim(&self, request: ClaimRequest) -> Result<ClaimResponse, ClaimError> {
        // Check for existing claim with same idempotency key
        if let Some(key) = &request.idempotency_key {
            if let Some(existing) = self.find_by_idempotency_key(key).await? {
                tracing::info!(
                    idempotency_key = %key,
                    claim_id = %existing.id(),
                    "Returning existing claim for idempotency key"
                );
                return Ok(self.to_response(&existing));
            }
        }

        // Generate idempotency key if not provided
        let idempotency_key = request.idempotency_key
            .unwrap_or_else(|| self.generate_idempotency_key(&request));

        // Check if this address already has a pending claim
        if let Some(pending) = self.claim_repo.find_pending_by_address(
            &request.address,
            &request.network,
        ).await? {
            return Err(ClaimError::ClaimAlreadyPending(pending.id().to_string()));
        }

        // ... rest of process_claim
    }

    fn generate_idempotency_key(&self, request: &ClaimRequest) -> String {
        use sha2::{Sha256, Digest};
        let mut hasher = Sha256::new();
        hasher.update(&request.address);
        hasher.update(&request.network);
        hasher.update(&request.ip.to_string());
        // Include timestamp rounded to minute for time-based idempotency
        let timestamp = chrono::Utc::now().timestamp() / 60;
        hasher.update(timestamp.to_le_bytes());
        hex::encode(hasher.finalize())
    }
}
```

---

### FIX-6.7: UTXO race condition in send_payout

**Проблема:** UTXOs могут измениться между get и submit

**Решение:** Уже покрыто в FIX-4.1 (UTXO locking)

---

### FIX-6.8: Static fee estimation

**Проблема:** Fee hardcoded, не учитывает network conditions

**Файл:** `src/features/claim/application/services/transaction_service.rs`

**ПОСЛЕ:**
```rust
impl TransactionService {
    async fn estimate_fee(&self, utxo_count: usize, network: &str) -> Result<u64, KaspaNodeError> {
        // Get current fee rate from node
        let kaspa_client = self.kaspa_factory.get_client(network).await?;
        let fee_estimate = kaspa_client.get_fee_estimate().await?;

        // Calculate based on transaction size
        let tx_size = Self::estimate_tx_size(utxo_count, 2); // 2 outputs: recipient + change
        let fee = tx_size as u64 * fee_estimate.priority_bucket.feerate;

        // Apply minimum fee
        Ok(fee.max(1000))
    }

    fn estimate_tx_size(inputs: usize, outputs: usize) -> usize {
        const HEADER_SIZE: usize = 10;
        const INPUT_SIZE: usize = 148;
        const OUTPUT_SIZE: usize = 34;

        HEADER_SIZE + (inputs * INPUT_SIZE) + (outputs * OUTPUT_SIZE)
    }
}
```

---

### FIX-6.9: Missing ClaimService trait (port)

**Проблема:** ClaimService не имеет trait, затрудняет тестирование

**Файл:** `src/features/claim/application/ports/claim_service.rs`

```rust
use shaku::Interface;

#[async_trait]
pub trait ClaimServicePort: Interface + Send + Sync {
    async fn process_claim(&self, request: ClaimRequest) -> Result<ClaimResponse, ClaimError>;
    async fn get_claim_status(&self, claim_id: &str) -> Result<ClaimStatus, ClaimError>;
    async fn get_claim_history(&self, address: &str, network: &str, limit: u32) -> Result<Vec<ClaimSummary>, ClaimError>;
}
```

---

## MEDIUM Priority Fixes

### FIX-6.10: Add Command/Query separation

**Файл:** `src/features/claim/application/commands/claim_funds.rs`

```rust
/// Command for claiming funds
#[derive(Debug, Clone)]
pub struct ClaimFundsCommand {
    pub address: String,
    pub network: String,
    pub captcha_token: String,
    pub ip_address: IpAddr,
    pub idempotency_key: Option<String>,
}

#[async_trait]
pub trait ClaimFundsHandler: Interface + Send + Sync {
    async fn handle(&self, cmd: ClaimFundsCommand) -> Result<ClaimResponse, ClaimError>;
}

#[derive(Component)]
#[shaku(interface = ClaimFundsHandler)]
pub struct ClaimFundsHandlerImpl {
    #[shaku(inject)]
    claim_service: Arc<dyn ClaimServicePort>,
}

#[async_trait]
impl ClaimFundsHandler for ClaimFundsHandlerImpl {
    async fn handle(&self, cmd: ClaimFundsCommand) -> Result<ClaimResponse, ClaimError> {
        let request = ClaimRequest {
            address: cmd.address,
            network: cmd.network,
            captcha_token: cmd.captcha_token,
            ip: cmd.ip_address,
            idempotency_key: cmd.idempotency_key,
        };

        self.claim_service.process_claim(request).await
    }
}
```

---

### FIX-6.11: Add retry mechanism for failed claims

**Файл:** `src/features/claim/application/services/claim_retry_service.rs`

```rust
pub struct ClaimRetryService {
    claim_repo: Arc<dyn ClaimRepository>,
    tx_service: Arc<dyn TransactionServicePort>,
}

impl ClaimRetryService {
    /// Retry failed claims that are eligible
    pub async fn retry_failed_claims(&self) -> Result<RetryStats, ClaimError> {
        let failed_claims = self.claim_repo
            .find_failed_since(Utc::now() - Duration::hours(24))
            .await?;

        let mut stats = RetryStats::default();

        for claim in failed_claims {
            if !self.is_retryable(&claim) {
                stats.skipped += 1;
                continue;
            }

            match self.retry_claim(&claim).await {
                Ok(_) => stats.succeeded += 1,
                Err(e) => {
                    tracing::error!(claim_id = %claim.id(), error = %e, "Retry failed");
                    stats.failed += 1;
                }
            }
        }

        Ok(stats)
    }

    fn is_retryable(&self, claim: &Claim) -> bool {
        // Don't retry if already retried multiple times
        claim.retry_count() < 3
    }
}
```

---

### FIX-6.12: Add claim timeout handling

**Файл:** `src/features/claim/application/services/claim_timeout_service.rs`

```rust
pub struct ClaimTimeoutService {
    claim_repo: Arc<dyn ClaimRepository>,
    timeout: Duration,
}

impl ClaimTimeoutService {
    /// Mark stale pending claims as timed out
    pub async fn process_timeouts(&self) -> Result<u32, ClaimError> {
        let cutoff = Utc::now() - self.timeout;

        let stale_claims = self.claim_repo
            .find_pending_before(cutoff)
            .await?;

        let mut count = 0;
        for mut claim in stale_claims {
            claim.fail("Claim timed out".to_string())?;
            self.claim_repo.update(&claim).await?;
            count += 1;
        }

        if count > 0 {
            tracing::info!(count = count, "Processed timed out claims");
        }

        Ok(count)
    }
}
```

---

## LOW Priority Fixes

### FIX-6.13: Add application layer logging

```rust
impl ClaimService {
    pub async fn process_claim(&self, request: ClaimRequest) -> Result<ClaimResponse, ClaimError> {
        let span = tracing::info_span!(
            "process_claim",
            address = %request.address,
            network = %request.network,
        );
        let _guard = span.enter();

        tracing::info!("Starting claim processing");

        // ... processing

        tracing::info!(
            claim_id = %claim.id(),
            status = ?claim.status(),
            "Claim processing completed"
        );

        Ok(response)
    }
}
```

---

### FIX-6.14: Add application metrics

```rust
impl ClaimService {
    pub async fn process_claim(&self, request: ClaimRequest) -> Result<ClaimResponse, ClaimError> {
        let start = std::time::Instant::now();

        let result = self.inner_process_claim(request).await;

        // Record metrics
        let status = match &result {
            Ok(_) => "success",
            Err(ClaimError::RateLimitExceeded) => "rate_limited",
            Err(ClaimError::CaptchaFailed(_)) => "captcha_failed",
            Err(_) => "error",
        };

        counter!("claims_processed_total", "status" => status).increment(1);
        histogram!("claim_processing_duration_seconds")
            .record(start.elapsed().as_secs_f64());

        result
    }
}
```

---

## Чек-лист выполнения

- [ ] FIX-6.1: DB transactions в ClaimService
- [ ] FIX-6.2: Event publishing с retry
- [ ] FIX-6.3: Atomic rate limiting
- [ ] FIX-6.4: TransactionService как Shaku Component
- [ ] FIX-6.5: Domain invariants
- [ ] FIX-6.6: Idempotency keys
- [ ] FIX-6.7: UTXO locking (см. FIX-4.1)
- [ ] FIX-6.8: Dynamic fee estimation
- [ ] FIX-6.9: ClaimServicePort trait
- [ ] FIX-6.10: CQRS Commands/Queries
- [ ] FIX-6.11: Claim retry service
- [ ] FIX-6.12: Claim timeout handling
- [ ] FIX-6.13: Application logging
- [ ] FIX-6.14: Application metrics

## Верификация

```bash
# Тесты application layer
cargo test --lib -- application

# Проверка транзакционности
cargo test -- claim_service_transaction

# Проверка idempotency
cargo test -- claim_idempotency
```
