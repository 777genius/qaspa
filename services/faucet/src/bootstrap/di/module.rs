//! FaucetModule definition
//!
//! Main Shaku module containing all application components.

use shaku::module;

// Infrastructure components
use super::infrastructure::{DatabasePoolComponent, RedisPoolComponent};
use super::kaspa_registry::KaspaRegistryComponent;

// Feature components - Claim
use crate::features::claim::application::commands::ClaimFundsHandler;
use crate::features::claim::application::services::{ClaimService, TransactionService};
use crate::features::claim::infrastructure::persistence::{SeaOrmClaimRepository, SeaOrmPendingTxRepository};

// Feature components - Status
use crate::features::status::application::queries::GetFaucetStatusHandler;

// Feature components - Rate Limit
use crate::features::rate_limit::application::services::RateLimitService;
use crate::features::rate_limit::infrastructure::RedisRateLimiter;

// Feature components - Captcha
use crate::features::captcha::TurnstileClient;

// Feature components - Audit
use crate::features::audit::infrastructure::SeaOrmAuditRepository;

// Feature components - Abuse Protection
use crate::features::abuse_protection::application::services::AbuseProtectionService;
use crate::features::abuse_protection::infrastructure::NoOpIpIntelligence;

// Shared components
use crate::shared::infrastructure::redis::RedisEventPublisher;

module! {
    pub FaucetModule {
        components = [
            // ============================================================
            // Infrastructure Layer
            // ============================================================
            DatabasePoolComponent,
            RedisPoolComponent,
            KaspaRegistryComponent,

            // ============================================================
            // Domain Repositories (Infrastructure Adapters)
            // ============================================================
            SeaOrmClaimRepository,      // ClaimRepository
            SeaOrmPendingTxRepository,  // PendingTxRepository (WAL pattern)
            SeaOrmAuditRepository,      // AuditRepository
            RedisRateLimiter,           // RateLimiter
            RedisEventPublisher,        // EventPublisher

            // ============================================================
            // External Service Adapters
            // ============================================================
            TurnstileClient,            // CaptchaVerifierPort
            NoOpIpIntelligence,         // IpIntelligencePort (no-op, MaxMind optional)

            // ============================================================
            // Application Services
            // ============================================================
            TransactionService,         // TransactionServicePort
            RateLimitService,           // RateLimitServicePort
            AbuseProtectionService,     // AbuseProtectionServicePort
            ClaimService,               // ClaimServicePort

            // ============================================================
            // Query/Command Handlers
            // ============================================================
            GetFaucetStatusHandler,     // GetFaucetStatusHandlerPort
            ClaimFundsHandler,          // ClaimFundsHandlerPort
        ],
        providers = []
    }
}
