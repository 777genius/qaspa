//! UTXO Lock Manager
//!
//! Provides in-memory locking mechanism to prevent double-spend vulnerabilities
//! when multiple concurrent requests try to use the same UTXOs.
//!
//! Uses LruCache with bounded capacity to prevent memory exhaustion DoS attacks.

use std::num::NonZeroUsize;
use std::sync::Arc;
use std::time::Duration;

use chrono::{DateTime, Utc};
use lru::LruCache;
use once_cell::sync::Lazy;
use tokio::sync::{Mutex, OwnedMutexGuard, RwLock, Semaphore};
use tracing::{debug, warn};

/// Maximum number of locked UTXOs to prevent memory exhaustion.
const MAX_LOCKED_UTXOS: usize = 10_000;

/// Maximum number of address locks to prevent memory exhaustion.
const MAX_ADDRESS_LOCKS: usize = 1_000;

/// Maximum concurrent cleanup tasks to prevent task saturation.
const MAX_CLEANUP_TASKS: usize = 100;

/// Semaphore to limit concurrent cleanup tasks in Drop handlers.
static CLEANUP_SEMAPHORE: Lazy<Arc<Semaphore>> =
    Lazy::new(|| Arc::new(Semaphore::new(MAX_CLEANUP_TASKS)));

/// Error when trying to lock UTXOs
#[derive(Debug, Clone, thiserror::Error)]
pub enum UtxoLockError {
    /// UTXO is already locked by another claim
    #[error("UTXO {outpoint} is already locked by claim {locked_by}")]
    AlreadyLocked {
        outpoint: String,
        locked_by: String,
    },
}

/// Information about a locked UTXO
#[derive(Debug, Clone)]
struct LockedUtxo {
    /// Outpoint in format "txid:index"
    outpoint: String,
    /// When the lock was acquired
    locked_at: DateTime<Utc>,
    /// Claim ID that holds the lock
    locked_by: String,
}

/// UTXO Lock Manager
///
/// Provides atomic locking of UTXOs to prevent double-spend when
/// multiple claims are processed concurrently.
///
/// # Usage
///
/// ```ignore
/// let lock_manager = UtxoLockManager::new(Duration::from_secs(60));
///
/// // Try to lock UTXOs for a claim
/// let guard = lock_manager.try_lock(&utxos, "claim-123").await?;
///
/// // Use UTXOs to build transaction...
/// // Lock is automatically released when guard is dropped
/// ```
pub struct UtxoLockManager {
    /// LRU cache of outpoint -> locked info (bounded to prevent DoS).
    locked: Arc<RwLock<LruCache<String, LockedUtxo>>>,
    /// How long locks are valid before auto-expiry
    lock_duration: Duration,
    /// LRU cache of address-level locks (bounded to prevent DoS).
    /// Prevents race condition between fetch UTXOs and lock UTXOs.
    address_locks: Arc<RwLock<LruCache<String, Arc<Mutex<()>>>>>,
}

impl UtxoLockManager {
    /// Create a new lock manager with the specified lock duration.
    ///
    /// # Arguments
    ///
    /// * `lock_duration` - How long locks are held before automatic expiry
    ///
    /// # Security
    ///
    /// Uses bounded LRU caches to prevent memory exhaustion DoS attacks.
    /// Maximum capacities: 10,000 UTXOs, 1,000 address locks.
    pub fn new(lock_duration: Duration) -> Self {
        Self {
            locked: Arc::new(RwLock::new(LruCache::new(
                NonZeroUsize::new(MAX_LOCKED_UTXOS).unwrap(),
            ))),
            lock_duration,
            address_locks: Arc::new(RwLock::new(LruCache::new(
                NonZeroUsize::new(MAX_ADDRESS_LOCKS).unwrap(),
            ))),
        }
    }

    /// Lock an address for atomic UTXO selection.
    ///
    /// This ensures only one transaction can select UTXOs for this address
    /// at a time, preventing race conditions where multiple threads fetch
    /// the same UTXOs before any locks are acquired.
    ///
    /// # Example
    ///
    /// ```ignore
    /// // CORRECT: Lock address before fetching UTXOs
    /// let _addr_guard = lock_manager.lock_address(&faucet_address).await;
    /// let utxos = client.get_utxos(&faucet_address).await?;
    /// let _utxo_guard = lock_manager.try_lock(&outpoints, &claim_id).await?;
    /// // Both locks released when guards drop
    /// ```
    pub async fn lock_address(&self, address: &str) -> AddressLockGuard {
        // Get or create mutex for this address
        let mutex = {
            let mut locks = self.address_locks.write().await;
            // LruCache: get existing or create new
            if let Some(existing) = locks.get(&address.to_string()) {
                existing.clone()
            } else {
                let new_mutex = Arc::new(Mutex::new(()));
                locks.put(address.to_string(), new_mutex.clone());
                new_mutex
            }
        };

        // Acquire the lock (waits if another task holds it)
        let guard = mutex.lock_owned().await;

        debug!(address = %address, "Acquired address lock for UTXO selection");

        AddressLockGuard {
            _guard: guard,
            address: address.to_string(),
        }
    }

    /// Try to lock a set of UTXOs for a claim.
    ///
    /// This operation is atomic - either all UTXOs are locked or none are.
    ///
    /// # Arguments
    ///
    /// * `outpoints` - List of outpoints in "txid:index" format
    /// * `claim_id` - ID of the claim requesting the lock
    ///
    /// # Returns
    ///
    /// * `Ok(UtxoLockGuard)` - Guard that releases locks when dropped
    /// * `Err(UtxoLockError)` - If any UTXO is already locked
    pub async fn try_lock(
        &self,
        outpoints: &[String],
        claim_id: &str,
    ) -> Result<UtxoLockGuard, UtxoLockError> {
        let now = Utc::now();
        let mut locked = self.locked.write().await;

        // First, clean up expired locks (LruCache doesn't have retain)
        let expiry_threshold = now
            - chrono::Duration::from_std(self.lock_duration)
                .unwrap_or(chrono::Duration::seconds(60));

        // Collect expired keys to remove
        let expired_keys: Vec<String> = locked
            .iter()
            .filter(|(_, v)| v.locked_at <= expiry_threshold)
            .map(|(k, _)| k.clone())
            .collect();

        for key in expired_keys {
            locked.pop(&key);
        }

        // Check if any UTXO is already locked (use peek to avoid updating LRU order)
        for outpoint in outpoints {
            if let Some(existing) = locked.peek(outpoint) {
                warn!(
                    outpoint = %outpoint,
                    locked_by = %existing.locked_by,
                    "UTXO already locked"
                );
                return Err(UtxoLockError::AlreadyLocked {
                    outpoint: outpoint.clone(),
                    locked_by: existing.locked_by.clone(),
                });
            }
        }

        // Lock all UTXOs atomically
        for outpoint in outpoints {
            locked.put(
                outpoint.clone(),
                LockedUtxo {
                    outpoint: outpoint.clone(),
                    locked_at: now,
                    locked_by: claim_id.to_string(),
                },
            );
        }

        debug!(
            claim_id = %claim_id,
            utxo_count = outpoints.len(),
            "Locked UTXOs for claim"
        );

        Ok(UtxoLockGuard {
            manager: self.locked.clone(),
            outpoints: outpoints.to_vec(),
            claim_id: claim_id.to_string(),
        })
    }

    /// Manually release locks for specific outpoints.
    ///
    /// Normally locks are released by dropping the `UtxoLockGuard`,
    /// but this method can be used for manual cleanup.
    pub async fn release(&self, outpoints: &[String]) {
        let mut locked = self.locked.write().await;
        for outpoint in outpoints {
            locked.pop(outpoint);
        }
        debug!(utxo_count = outpoints.len(), "Manually released UTXO locks");
    }

    /// Get the number of currently locked UTXOs.
    pub async fn locked_count(&self) -> usize {
        self.locked.read().await.len()
    }

    /// Clean up expired locks.
    ///
    /// This is called automatically in `try_lock`, but can be called
    /// manually for periodic cleanup.
    pub async fn cleanup_expired(&self) -> usize {
        let now = Utc::now();
        let expiry_threshold = now
            - chrono::Duration::from_std(self.lock_duration)
                .unwrap_or(chrono::Duration::seconds(60));

        let mut locked = self.locked.write().await;
        let before = locked.len();

        // Collect expired keys (LruCache doesn't have retain)
        let expired_keys: Vec<String> = locked
            .iter()
            .filter(|(_, v)| v.locked_at <= expiry_threshold)
            .map(|(k, _)| k.clone())
            .collect();

        for key in expired_keys {
            locked.pop(&key);
        }

        let removed = before - locked.len();

        if removed > 0 {
            debug!(removed = removed, "Cleaned up expired UTXO locks");
        }

        removed
    }
}

impl Default for UtxoLockManager {
    fn default() -> Self {
        Self::new(Duration::from_secs(60))
    }
}

/// RAII guard that releases UTXO locks when dropped.
///
/// This ensures locks are always released, even if the transaction fails
/// or the code panics.
pub struct UtxoLockGuard {
    manager: Arc<RwLock<LruCache<String, LockedUtxo>>>,
    outpoints: Vec<String>,
    claim_id: String,
}

impl Drop for UtxoLockGuard {
    fn drop(&mut self) {
        // We need to release locks asynchronously, but Drop is sync.
        // Use Handle::try_current to safely check if a runtime exists.
        // During shutdown, the runtime may already be gone.
        let manager = self.manager.clone();
        let outpoints = std::mem::take(&mut self.outpoints);
        let claim_id = self.claim_id.clone();

        // Only spawn if we have outpoints to release
        if !outpoints.is_empty() {
            // Check if tokio runtime is available before spawning
            match tokio::runtime::Handle::try_current() {
                Ok(handle) => {
                    // Use semaphore to limit concurrent cleanup tasks (prevents task saturation)
                    let permit = CLEANUP_SEMAPHORE.clone().try_acquire_owned();
                    match permit {
                        Ok(permit) => {
                            handle.spawn(async move {
                                let mut locked = manager.write().await;
                                for outpoint in &outpoints {
                                    locked.pop(outpoint);
                                }
                                debug!(
                                    claim_id = %claim_id,
                                    utxo_count = outpoints.len(),
                                    "Released UTXO locks"
                                );
                                // Permit is dropped here, releasing semaphore slot
                                drop(permit);
                            });
                        }
                        Err(_) => {
                            // Semaphore exhausted - too many concurrent cleanup tasks
                            // Locks will expire naturally via cleanup_expired()
                            // This is safe because locks have TTL
                            warn!(
                                claim_id = %claim_id,
                                utxo_count = outpoints.len(),
                                "Cleanup semaphore exhausted, locks will expire via TTL"
                            );
                        }
                    }
                }
                Err(_) => {
                    // No runtime available (shutdown in progress)
                    // Locks will expire naturally via cleanup_expired()
                    // This is safe because the locks have TTL
                }
            }
        }
    }
}

/// RAII guard for address-level lock.
///
/// Ensures only one task can select UTXOs for a specific address at a time.
/// The lock is released when the guard is dropped.
pub struct AddressLockGuard {
    _guard: OwnedMutexGuard<()>,
    address: String,
}

impl Drop for AddressLockGuard {
    fn drop(&mut self) {
        debug!(address = %self.address, "Released address lock");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_lock_single_utxo() {
        let manager = UtxoLockManager::new(Duration::from_secs(60));
        let outpoints = vec!["txid1:0".to_string()];

        let guard = manager.try_lock(&outpoints, "claim-1").await;
        assert!(guard.is_ok());
        assert_eq!(manager.locked_count().await, 1);

        // Explicitly drop to release lock
        drop(guard);
        tokio::time::sleep(Duration::from_millis(10)).await;
        assert_eq!(manager.locked_count().await, 0);
    }

    #[tokio::test]
    async fn test_lock_multiple_utxos() {
        let manager = UtxoLockManager::new(Duration::from_secs(60));
        let outpoints = vec![
            "txid1:0".to_string(),
            "txid2:0".to_string(),
            "txid3:1".to_string(),
        ];

        let guard = manager.try_lock(&outpoints, "claim-1").await;
        assert!(guard.is_ok());
        assert_eq!(manager.locked_count().await, 3);
    }

    #[tokio::test]
    async fn test_double_lock_fails() {
        let manager = UtxoLockManager::new(Duration::from_secs(60));
        let outpoints = vec!["txid1:0".to_string()];

        let _guard1 = manager.try_lock(&outpoints, "claim-1").await.unwrap();

        // Second lock should fail
        let result = manager.try_lock(&outpoints, "claim-2").await;
        assert!(result.is_err());

        if let Err(UtxoLockError::AlreadyLocked { locked_by, .. }) = result {
            assert_eq!(locked_by, "claim-1");
        }
    }

    #[tokio::test]
    async fn test_partial_overlap_fails() {
        let manager = UtxoLockManager::new(Duration::from_secs(60));

        // Lock first set
        let outpoints1 = vec!["txid1:0".to_string(), "txid2:0".to_string()];
        let _guard1 = manager.try_lock(&outpoints1, "claim-1").await.unwrap();

        // Try to lock overlapping set - should fail
        let outpoints2 = vec!["txid2:0".to_string(), "txid3:0".to_string()];
        let result = manager.try_lock(&outpoints2, "claim-2").await;
        assert!(result.is_err());

        // Verify txid3:0 was NOT locked (atomic behavior)
        assert_eq!(manager.locked_count().await, 2);
    }

    #[tokio::test]
    async fn test_expired_locks_cleaned() {
        let manager = UtxoLockManager::new(Duration::from_millis(50));
        let outpoints = vec!["txid1:0".to_string()];

        {
            let _guard = manager.try_lock(&outpoints, "claim-1").await.unwrap();
            // Don't drop guard yet, let it expire
            std::mem::forget(_guard);
        }

        assert_eq!(manager.locked_count().await, 1);

        // Wait for expiry
        tokio::time::sleep(Duration::from_millis(100)).await;

        // Cleanup should remove expired
        let removed = manager.cleanup_expired().await;
        assert_eq!(removed, 1);
        assert_eq!(manager.locked_count().await, 0);
    }

    #[tokio::test]
    async fn test_different_utxos_can_lock_concurrently() {
        let manager = UtxoLockManager::new(Duration::from_secs(60));

        let outpoints1 = vec!["txid1:0".to_string()];
        let outpoints2 = vec!["txid2:0".to_string()];

        let guard1 = manager.try_lock(&outpoints1, "claim-1").await;
        let guard2 = manager.try_lock(&outpoints2, "claim-2").await;

        assert!(guard1.is_ok());
        assert!(guard2.is_ok());
        assert_eq!(manager.locked_count().await, 2);
    }
}
