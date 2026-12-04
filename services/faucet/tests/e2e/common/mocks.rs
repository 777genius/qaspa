//! Mock implementations for E2E testing
//!
//! Provides mock services that can be configured for different test scenarios.

use std::net::IpAddr;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;

use std::sync::RwLock;

use qaspa_faucet::features::admin::application::{
    AdminError, AdminService, ClaimStats, FaucetStats, RateLimitStatus, StatsPeriod,
};
use qaspa_faucet::features::admin::domain::{AdminAction, CacheType, WhitelistEntry};
use qaspa_faucet::features::claim::application::services::{
    ClaimRequest, ClaimResponse, ClaimServiceError, ClaimServicePort,
};
use qaspa_faucet::features::claim::domain::{Claim, ClaimId, ClaimStatus};
use qaspa_faucet::features::health::application::HealthChecker;
use qaspa_faucet::features::health::domain::{DependencyHealth, HealthStatus, Status};
use qaspa_faucet::features::metrics::application::MetricsCollector;
use qaspa_faucet::features::rate_limit::application::ports::{RateLimitError, RateLimiter};
use qaspa_faucet::features::rate_limit::domain::{RateLimitKey, RateLimitResult};
use qaspa_faucet::features::status::application::queries::{
    FaucetStatusResponse, GetFaucetStatusHandlerPort, GetFaucetStatusQuery, StatusQueryError,
};
use qaspa_faucet::shared::application::cqrs::QueryHandler;
use qaspa_faucet::shared::domain::value_objects::WalletAddress;

/// Mock health checker for E2E tests
pub struct MockHealthChecker {
    pub db_healthy: AtomicBool,
    pub redis_healthy: AtomicBool,
    pub kaspa_healthy: AtomicBool,
}

impl Default for MockHealthChecker {
    fn default() -> Self {
        Self {
            db_healthy: AtomicBool::new(true),
            redis_healthy: AtomicBool::new(true),
            kaspa_healthy: AtomicBool::new(true),
        }
    }
}

impl MockHealthChecker {
    pub fn all_healthy() -> Self {
        Self::default()
    }

    pub fn with_db_down() -> Self {
        let checker = Self::default();
        checker.db_healthy.store(false, Ordering::SeqCst);
        checker
    }

    pub fn with_redis_down() -> Self {
        let checker = Self::default();
        checker.redis_healthy.store(false, Ordering::SeqCst);
        checker
    }

    #[allow(dead_code)]
    pub fn set_db_healthy(&self, healthy: bool) {
        self.db_healthy.store(healthy, Ordering::SeqCst);
    }

    #[allow(dead_code)]
    pub fn set_redis_healthy(&self, healthy: bool) {
        self.redis_healthy.store(healthy, Ordering::SeqCst);
    }
}

#[async_trait]
impl HealthChecker for MockHealthChecker {
    async fn check_health(&self) -> HealthStatus {
        let mut dependencies = vec![];

        // Database
        if self.db_healthy.load(Ordering::SeqCst) {
            dependencies.push(DependencyHealth::healthy("database", Some(Duration::from_millis(5))));
        } else {
            dependencies.push(DependencyHealth::unhealthy("database", "Connection failed"));
        }

        // Redis
        if self.redis_healthy.load(Ordering::SeqCst) {
            dependencies.push(DependencyHealth::healthy("redis", Some(Duration::from_millis(2))));
        } else {
            dependencies.push(DependencyHealth::unhealthy("redis", "Connection failed"));
        }

        // Kaspa
        if self.kaspa_healthy.load(Ordering::SeqCst) {
            dependencies.push(DependencyHealth::healthy("kaspa", Some(Duration::from_millis(50))));
        } else {
            dependencies.push(DependencyHealth::unhealthy("kaspa", "Node unavailable"));
        }

        HealthStatus::new("0.1.0-test", dependencies)
    }

    async fn is_ready(&self) -> bool {
        self.db_healthy.load(Ordering::SeqCst) && self.redis_healthy.load(Ordering::SeqCst)
    }

    async fn is_alive(&self) -> bool {
        true
    }
}

/// Mock metrics collector for E2E tests
#[derive(Default)]
pub struct MockMetricsCollector {
    pub claims_total: AtomicU64,
    pub claims_failed: AtomicU64,
}

impl MetricsCollector for MockMetricsCollector {
    fn record_claim_success(&self, _network: &str, _amount_sompi: u64, _duration: Duration) {
        self.claims_total.fetch_add(1, Ordering::SeqCst);
    }

    fn record_claim_failure(&self, _network: &str, _error_type: &str, _duration: Duration) {
        self.claims_failed.fetch_add(1, Ordering::SeqCst);
    }

    fn record_rate_limit_hit(&self, _network: &str, _limit_type: &str) {}
    fn record_captcha_result(&self, _status: &str) {}
    fn set_balance(&self, _network: &str, _balance_sompi: u64) {}
    fn record_rpc_duration(&self, _network: &str, _operation: &str, _duration: Duration) {}
    fn record_request_duration(&self, _method: &str, _endpoint: &str, _status_code: u16, _duration: Duration) {}

    fn render(&self) -> String {
        format!(
            "# HELP faucet_claims_total Total claims processed\n\
             # TYPE faucet_claims_total counter\n\
             faucet_claims_total{{network=\"testnet\"}} {}\n\
             # HELP faucet_claims_failed_total Total failed claims\n\
             # TYPE faucet_claims_failed_total counter\n\
             faucet_claims_failed_total{{network=\"testnet\"}} {}\n",
            self.claims_total.load(Ordering::SeqCst),
            self.claims_failed.load(Ordering::SeqCst)
        )
    }
}

/// Mock rate limiter for E2E tests
pub struct MockE2ERateLimiter {
    pub should_allow: AtomicBool,
}

impl Default for MockE2ERateLimiter {
    fn default() -> Self {
        Self {
            should_allow: AtomicBool::new(true),
        }
    }
}

#[async_trait]
impl RateLimiter for MockE2ERateLimiter {
    async fn check(&self, _key: &RateLimitKey) -> Result<RateLimitResult, RateLimitError> {
        Ok(RateLimitResult {
            allowed: self.should_allow.load(Ordering::SeqCst),
            current_count: 1,
            limit: 10,
            reset_in_seconds: 86400,
        })
    }

    async fn check_ip(&self, _ip: IpAddr, _network: &str) -> Result<RateLimitResult, RateLimitError> {
        Ok(RateLimitResult {
            allowed: self.should_allow.load(Ordering::SeqCst),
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
            allowed: self.should_allow.load(Ordering::SeqCst),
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

/// Mock claim service for E2E tests
#[derive(Default)]
pub struct MockClaimService {
    pub should_fail: AtomicBool,
}

#[async_trait]
impl ClaimServicePort for MockClaimService {
    async fn process_claim(&self, request: ClaimRequest) -> Result<ClaimResponse, ClaimServiceError> {
        if self.should_fail.load(Ordering::SeqCst) {
            return Err(ClaimServiceError::TransactionFailed("Insufficient funds".to_string()));
        }

        let claim_id = ClaimId::new();
        let tx_id = "abcd1234567890abcdef1234567890abcdef1234567890abcdef1234567890ab".to_string();
        Ok(ClaimResponse {
            claim_id,
            tx_id: Some(tx_id.clone()),
            amount: request.payout_amount,
            status: ClaimStatus::Completed,
            message: format!("Successfully sent {} sompi. Transaction: {}", request.payout_amount.as_sompi(), tx_id),
        })
    }

    async fn get_claim_history(
        &self,
        _address: &WalletAddress,
        _limit: u32,
    ) -> Result<Vec<Claim>, ClaimServiceError> {
        Ok(vec![])
    }

    async fn get_claim(&self, _claim_id: &ClaimId) -> Result<Option<Claim>, ClaimServiceError> {
        Ok(None)
    }
}

/// Mock status handler for E2E tests
pub struct MockStatusHandler {
    pub balance: AtomicU64,
    pub enabled: AtomicBool,
}

impl Default for MockStatusHandler {
    fn default() -> Self {
        Self {
            balance: AtomicU64::new(100_000_000_000), // 1000 KAS
            enabled: AtomicBool::new(true),
        }
    }
}

#[async_trait]
impl QueryHandler<GetFaucetStatusQuery> for MockStatusHandler {
    type Output = FaucetStatusResponse;
    type Error = StatusQueryError;

    async fn handle(&self, query: GetFaucetStatusQuery) -> Result<Self::Output, Self::Error> {
        Ok(FaucetStatusResponse {
            network: query.network,
            balance: self.balance.load(Ordering::SeqCst),
            enabled: self.enabled.load(Ordering::SeqCst),
            payout_amount: 1_000_000_000, // 10 KAS
            claims_today: 5,
            node_healthy: true,
        })
    }
}

impl GetFaucetStatusHandlerPort for MockStatusHandler {}

/// Mock admin service for E2E tests
pub struct MockAdminService {
    pub whitelist: RwLock<Vec<WhitelistEntry>>,
}

impl Default for MockAdminService {
    fn default() -> Self {
        Self {
            whitelist: RwLock::new(Vec::new()),
        }
    }
}

#[async_trait]
impl AdminService for MockAdminService {
    async fn reset_rate_limit_ip(&self, _ip: IpAddr, _network: &str) -> Result<(), AdminError> {
        Ok(())
    }

    async fn reset_rate_limit_address(&self, _address: &str, _network: &str) -> Result<(), AdminError> {
        Ok(())
    }

    async fn get_rate_limit_status(&self, key: &str) -> Result<RateLimitStatus, AdminError> {
        Ok(RateLimitStatus {
            key: key.to_string(),
            current_count: 5,
            limit: 10,
            ttl_seconds: 3600,
            is_whitelisted: false,
        })
    }

    async fn add_to_whitelist(&self, entry: WhitelistEntry) -> Result<(), AdminError> {
        let mut whitelist = self.whitelist.write().unwrap();
        whitelist.push(entry);
        Ok(())
    }

    async fn remove_from_whitelist(&self, key: &str) -> Result<(), AdminError> {
        let mut whitelist = self.whitelist.write().unwrap();
        whitelist.retain(|e| e.value != key);
        Ok(())
    }

    async fn get_whitelist(&self) -> Result<Vec<WhitelistEntry>, AdminError> {
        let whitelist = self.whitelist.read().unwrap();
        Ok(whitelist.clone())
    }

    async fn is_whitelisted(&self, value: &str) -> Result<bool, AdminError> {
        let whitelist = self.whitelist.read().unwrap();
        Ok(whitelist.iter().any(|e| e.value == value))
    }

    async fn get_stats(&self) -> Result<FaucetStats, AdminError> {
        Ok(FaucetStats {
            total_claims: 100,
            total_amount_sompi: 100_000_000_000,
            unique_addresses: 50,
            claims_last_24h: 10,
            amount_last_24h_sompi: 10_000_000_000,
            pending_claims: 2,
            failed_claims: 3,
        })
    }

    async fn get_claim_stats(&self, period: StatsPeriod) -> Result<ClaimStats, AdminError> {
        Ok(ClaimStats {
            period,
            claims_count: 10,
            total_amount_sompi: 10_000_000_000,
            unique_addresses: 8,
            avg_amount_sompi: 1_000_000_000,
            success_rate: 0.95,
        })
    }

    async fn clear_cache(&self, _cache_type: CacheType) -> Result<(), AdminError> {
        Ok(())
    }

    async fn log_action(&self, _action: AdminAction, _admin_id: &str) -> Result<(), AdminError> {
        Ok(())
    }
}
