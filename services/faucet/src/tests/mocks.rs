//! Mock implementations for testing
//!
//! Provides mock implementations of ports for unit testing.

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::Mutex;
use std::time::Duration;

use async_trait::async_trait;
use chrono::{DateTime, Utc};

use crate::features::captcha::application::ports::{
    CaptchaError, CaptchaVerifierPort, CaptchaVerifyResult,
};
use crate::features::claim::application::ports::{
    KaspaNodeError, KaspaNodePort, NetworkInfo, Outpoint, SignedTransaction, UtxoEntry,
};
use crate::features::claim::domain::{Claim, ClaimId, ClaimRepository, ClaimRepositoryError};
use crate::features::rate_limit::application::ports::{RateLimitError, RateLimiter};
use crate::features::rate_limit::domain::{RateLimitKey, RateLimitResult};
use crate::shared::application::ports::{CacheError, CachePort, EventPublisher, EventPublishError};
use crate::shared::domain::events::DomainEvent;
use crate::shared::domain::value_objects::{Amount, TransactionId, WalletAddress};

// === Mock Claim Repository ===

/// In-memory mock claim repository for testing
#[allow(dead_code)]
pub struct MockClaimRepository {
    claims: Mutex<HashMap<String, Claim>>,
}

impl Default for MockClaimRepository {
    fn default() -> Self {
        Self::new()
    }
}

impl MockClaimRepository {
    #[allow(dead_code)]
    pub fn new() -> Self {
        Self {
            claims: Mutex::new(HashMap::new()),
        }
    }

    #[allow(dead_code)]
    pub fn with_claims(claims: Vec<Claim>) -> Self {
        let mut map = HashMap::new();
        for claim in claims {
            map.insert(claim.id().to_string(), claim);
        }
        Self {
            claims: Mutex::new(map),
        }
    }
}

#[async_trait]
impl ClaimRepository for MockClaimRepository {
    async fn save(&self, claim: &Claim) -> Result<(), ClaimRepositoryError> {
        let mut claims = self.claims.lock().unwrap();
        claims.insert(claim.id().to_string(), claim.clone());
        Ok(())
    }

    async fn find_by_id(&self, id: &ClaimId) -> Result<Option<Claim>, ClaimRepositoryError> {
        let claims = self.claims.lock().unwrap();
        Ok(claims.get(&id.to_string()).cloned())
    }

    async fn find_by_idempotency_key(
        &self,
        key: &str,
    ) -> Result<Option<Claim>, ClaimRepositoryError> {
        let claims = self.claims.lock().unwrap();
        Ok(claims
            .values()
            .find(|c| c.idempotency_key() == Some(key))
            .cloned())
    }

    async fn find_by_address(
        &self,
        address: &WalletAddress,
        limit: u32,
    ) -> Result<Vec<Claim>, ClaimRepositoryError> {
        let claims = self.claims.lock().unwrap();
        let result: Vec<Claim> = claims
            .values()
            .filter(|c| c.wallet_address().as_str() == address.as_str())
            .take(limit as usize)
            .cloned()
            .collect();
        Ok(result)
    }

    async fn count_by_ip_since(
        &self,
        ip: IpAddr,
        since: DateTime<Utc>,
    ) -> Result<u32, ClaimRepositoryError> {
        let claims = self.claims.lock().unwrap();
        let count = claims
            .values()
            .filter(|c| c.ip_address() == ip && c.created_at() >= since)
            .count();
        Ok(count as u32)
    }

    async fn count_by_address_since(
        &self,
        address: &WalletAddress,
        since: DateTime<Utc>,
    ) -> Result<u32, ClaimRepositoryError> {
        let claims = self.claims.lock().unwrap();
        let count = claims
            .values()
            .filter(|c| c.wallet_address().as_str() == address.as_str() && c.created_at() >= since)
            .count();
        Ok(count as u32)
    }

    async fn get_recent_claims(
        &self,
        network: &str,
        limit: u32,
    ) -> Result<Vec<Claim>, ClaimRepositoryError> {
        let claims = self.claims.lock().unwrap();
        let mut result: Vec<Claim> = claims
            .values()
            .filter(|c| c.network().to_string() == network)
            .cloned()
            .collect();
        result.sort_by_key(|b| std::cmp::Reverse(b.created_at()));
        result.truncate(limit as usize);
        Ok(result)
    }

    async fn count_claims_today(&self, network: &str) -> Result<u64, ClaimRepositoryError> {
        let today_naive = Utc::now().date_naive();
        let midnight = today_naive
            .and_hms_opt(0, 0, 0)
            .unwrap_or_else(|| today_naive.and_time(chrono::NaiveTime::MIN));
        let today_start = DateTime::<Utc>::from_naive_utc_and_offset(midnight, Utc);

        let claims = self.claims.lock().unwrap();
        let count = claims
            .values()
            .filter(|c| c.network().to_string() == network && c.created_at() >= today_start)
            .count();
        Ok(count as u64)
    }
}

// === Mock Kaspa Node ===

/// Mock Kaspa node for testing
pub struct MockKaspaNode {
    pub balance: u64,
    pub should_fail: bool,
}

impl Default for MockKaspaNode {
    fn default() -> Self {
        Self::with_balance(10_000_000_000) // 100 KAS
    }
}

impl MockKaspaNode {
    pub fn with_balance(balance: u64) -> Self {
        Self {
            balance,
            should_fail: false,
        }
    }

    #[allow(dead_code)]
    pub fn failing() -> Self {
        Self {
            balance: 0,
            should_fail: true,
        }
    }
}

#[async_trait]
impl KaspaNodePort for MockKaspaNode {
    async fn get_utxos(&self, _address: &WalletAddress) -> Result<Vec<UtxoEntry>, KaspaNodeError> {
        if self.should_fail {
            return Err(KaspaNodeError::RpcError("Mock failure".to_string()));
        }

        Ok(vec![UtxoEntry {
            outpoint: Outpoint {
                transaction_id: "abc123def456".to_string(),
                index: 0,
            },
            amount: Amount::from_sompi(self.balance),
            script_public_key: vec![0x20; 34],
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
        TransactionId::new("abcd1234567890abcdef1234567890abcdef1234567890abcdef1234567890ab")
            .map_err(|e| KaspaNodeError::RpcError(e.to_string()))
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

    async fn disconnect(&self) -> Result<(), KaspaNodeError> {
        Ok(())
    }
}

// === Mock Cache ===

/// In-memory mock cache for testing
pub struct MockCache {
    data: Mutex<HashMap<String, String>>,
    ttls: Mutex<HashMap<String, Duration>>,
}

impl Default for MockCache {
    fn default() -> Self {
        Self::new()
    }
}

impl MockCache {
    pub fn new() -> Self {
        Self {
            data: Mutex::new(HashMap::new()),
            ttls: Mutex::new(HashMap::new()),
        }
    }
}

#[async_trait]
impl CachePort for MockCache {
    async fn get(&self, key: &str) -> Result<Option<String>, CacheError> {
        let data = self.data.lock().unwrap();
        Ok(data.get(key).cloned())
    }

    async fn set(&self, key: &str, value: &str, ttl: Option<Duration>) -> Result<(), CacheError> {
        let mut data = self.data.lock().unwrap();
        data.insert(key.to_string(), value.to_string());
        if let Some(ttl_duration) = ttl {
            let mut ttls = self.ttls.lock().unwrap();
            ttls.insert(key.to_string(), ttl_duration);
        }
        Ok(())
    }

    async fn delete(&self, key: &str) -> Result<bool, CacheError> {
        let mut data = self.data.lock().unwrap();
        let existed = data.remove(key).is_some();
        let mut ttls = self.ttls.lock().unwrap();
        ttls.remove(key);
        Ok(existed)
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

    async fn incr_with_ttl(&self, key: &str, ttl: Duration) -> Result<i64, CacheError> {
        let value = self.incr(key).await?;
        if value == 1 {
            // Only set TTL if this is a new key
            let mut ttls = self.ttls.lock().unwrap();
            ttls.insert(key.to_string(), ttl);
        }
        Ok(value)
    }

    async fn exists(&self, key: &str) -> Result<bool, CacheError> {
        let data = self.data.lock().unwrap();
        Ok(data.contains_key(key))
    }

    async fn expire(&self, key: &str, ttl: Duration) -> Result<bool, CacheError> {
        let data = self.data.lock().unwrap();
        if data.contains_key(key) {
            let mut ttls = self.ttls.lock().unwrap();
            ttls.insert(key.to_string(), ttl);
            Ok(true)
        } else {
            Ok(false)
        }
    }

    async fn ttl(&self, key: &str) -> Result<Option<Duration>, CacheError> {
        let ttls = self.ttls.lock().unwrap();
        Ok(ttls.get(key).copied())
    }

    async fn is_healthy(&self) -> bool {
        true
    }
}

// === Mock Rate Limiter ===

/// Mock rate limiter for testing
pub struct MockRateLimiter {
    pub should_allow: bool,
}

impl Default for MockRateLimiter {
    fn default() -> Self {
        Self::allowing()
    }
}

impl MockRateLimiter {
    pub fn allowing() -> Self {
        Self { should_allow: true }
    }

    pub fn blocking() -> Self {
        Self { should_allow: false }
    }
}

#[async_trait]
impl RateLimiter for MockRateLimiter {
    async fn check(&self, _key: &RateLimitKey) -> Result<RateLimitResult, RateLimitError> {
        Ok(RateLimitResult {
            allowed: self.should_allow,
            current_count: if self.should_allow { 1 } else { 100 },
            limit: 10,
            reset_in_seconds: 86400, // 24 hours
        })
    }

    async fn check_ip(&self, _ip: IpAddr, _network: &str) -> Result<RateLimitResult, RateLimitError> {
        Ok(RateLimitResult {
            allowed: self.should_allow,
            current_count: 1,
            limit: 10,
            reset_in_seconds: 86400,
        })
    }

    async fn check_address(
        &self,
        _address: &WalletAddress,
        _network: &str,
    ) -> Result<RateLimitResult, RateLimitError> {
        Ok(RateLimitResult {
            allowed: self.should_allow,
            current_count: 1,
            limit: 5,
            reset_in_seconds: 86400,
        })
    }

    async fn get_count(&self, _key: &RateLimitKey) -> Result<u32, RateLimitError> {
        Ok(1)
    }

    async fn reset(&self, _key: &RateLimitKey) -> Result<(), RateLimitError> {
        Ok(())
    }

    async fn is_healthy(&self) -> bool {
        true
    }
}

// === Mock Captcha Verifier ===

/// Mock CAPTCHA verifier for testing
pub struct MockCaptchaVerifier {
    pub should_pass: bool,
}

impl Default for MockCaptchaVerifier {
    fn default() -> Self {
        Self::passing()
    }
}

impl MockCaptchaVerifier {
    pub fn passing() -> Self {
        Self { should_pass: true }
    }

    pub fn failing() -> Self {
        Self { should_pass: false }
    }
}

#[async_trait]
impl CaptchaVerifierPort for MockCaptchaVerifier {
    async fn verify(
        &self,
        _token: &str,
        _ip: Option<IpAddr>,
    ) -> Result<CaptchaVerifyResult, CaptchaError> {
        if self.should_pass {
            Ok(CaptchaVerifyResult::success())
        } else {
            Ok(CaptchaVerifyResult::failure(vec!["invalid-input-response".to_string()]))
        }
    }

    async fn is_healthy(&self) -> bool {
        true
    }
}

// === Mock Event Publisher ===

/// Mock event publisher for testing
pub struct MockEventPublisher {
    events: Mutex<Vec<DomainEvent>>,
}

impl Default for MockEventPublisher {
    fn default() -> Self {
        Self::new()
    }
}

impl MockEventPublisher {
    pub fn new() -> Self {
        Self {
            events: Mutex::new(Vec::new()),
        }
    }

    #[allow(dead_code)]
    pub fn get_events(&self) -> Vec<DomainEvent> {
        self.events.lock().unwrap().clone()
    }

    pub fn event_count(&self) -> usize {
        self.events.lock().unwrap().len()
    }
}

#[async_trait]
impl EventPublisher for MockEventPublisher {
    async fn publish(&self, event: DomainEvent) -> Result<(), EventPublishError> {
        let mut events = self.events.lock().unwrap();
        events.push(event);
        Ok(())
    }

    async fn publish_many(&self, events: Vec<DomainEvent>) -> Result<(), EventPublishError> {
        let mut stored = self.events.lock().unwrap();
        stored.extend(events);
        Ok(())
    }

    async fn is_healthy(&self) -> bool {
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_mock_kaspa_node() {
        let node = MockKaspaNode::with_balance(1_000_000_000);
        let balance = node.get_balance(&WalletAddress::new_unchecked("kaspadev:test".to_string())).await;
        assert!(balance.is_ok());
        assert_eq!(balance.unwrap().as_sompi(), 1_000_000_000);
    }

    #[tokio::test]
    async fn test_mock_cache() {
        let cache = MockCache::new();
        cache.set("key", "value", None).await.unwrap();
        let result = cache.get("key").await.unwrap();
        assert_eq!(result, Some("value".to_string()));
    }

    #[tokio::test]
    async fn test_mock_cache_delete() {
        let cache = MockCache::new();
        cache.set("key", "value", None).await.unwrap();
        let deleted = cache.delete("key").await.unwrap();
        assert!(deleted);
        let not_deleted = cache.delete("nonexistent").await.unwrap();
        assert!(!not_deleted);
    }

    #[tokio::test]
    async fn test_mock_cache_incr_with_ttl() {
        let cache = MockCache::new();
        let val = cache.incr_with_ttl("counter", Duration::from_secs(60)).await.unwrap();
        assert_eq!(val, 1);
        let ttl = cache.ttl("counter").await.unwrap();
        assert_eq!(ttl, Some(Duration::from_secs(60)));
    }

    #[tokio::test]
    async fn test_mock_captcha_passing() {
        let verifier = MockCaptchaVerifier::passing();
        let result = verifier.verify("token", None).await.unwrap();
        assert!(result.is_valid());
    }

    #[tokio::test]
    async fn test_mock_captcha_failing() {
        let verifier = MockCaptchaVerifier::failing();
        let result = verifier.verify("token", None).await.unwrap();
        assert!(!result.is_valid());
    }

    #[tokio::test]
    async fn test_mock_event_publisher() {
        use crate::shared::domain::events::ClaimRequestedEvent;

        let publisher = MockEventPublisher::new();
        let event = DomainEvent::ClaimRequested(ClaimRequestedEvent {
            claim_id: "test-123".to_string(),
            address: "kaspadev:test".to_string(),
            amount: 1_000_000_000,
            network: "devnet".to_string(),
            ip_address: "127.0.0.1".to_string(),
            timestamp: Utc::now(),
        });

        publisher.publish(event).await.unwrap();
        assert_eq!(publisher.event_count(), 1);
    }

    #[tokio::test]
    async fn test_mock_rate_limiter_allowing() {
        let limiter = MockRateLimiter::allowing();
        let result = limiter.check_ip("127.0.0.1".parse().unwrap(), "devnet").await.unwrap();
        assert!(result.allowed);
    }

    #[tokio::test]
    async fn test_mock_rate_limiter_blocking() {
        let limiter = MockRateLimiter::blocking();
        let result = limiter.check_ip("127.0.0.1".parse().unwrap(), "devnet").await.unwrap();
        assert!(!result.allowed);
    }
}
