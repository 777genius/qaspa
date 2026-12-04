//! Abuse Protection Service Implementation

use std::net::IpAddr;
use std::sync::Arc;

use async_trait::async_trait;
use chrono::{Duration as ChronoDuration, Utc};
use shaku::Component;
use tracing::{debug, warn};

use crate::features::abuse_protection::application::ports::{
    AbuseProtectionConfig, AbuseProtectionError, AbuseProtectionServicePort,
    IpIntelligencePort,
};
use crate::features::abuse_protection::domain::{
    AbuseCheckDenialReason, AbuseCheckResult, CooldownCalculator, CooldownInfo,
};
use crate::features::claim::domain::ClaimRepository;
use crate::shared::domain::value_objects::WalletAddress;

/// Abuse protection service implementation.
#[derive(Component)]
#[shaku(interface = AbuseProtectionServicePort)]
pub struct AbuseProtectionService {
    #[shaku(inject)]
    claim_repository: Arc<dyn ClaimRepository>,

    #[shaku(inject)]
    ip_intelligence: Arc<dyn IpIntelligencePort>,

    #[shaku(default)]
    config: AbuseProtectionConfig,

    #[shaku(default)]
    cooldown_calculator: CooldownCalculator,
}

impl AbuseProtectionService {
    /// Create with custom configuration.
    pub fn with_config(
        claim_repository: Arc<dyn ClaimRepository>,
        ip_intelligence: Arc<dyn IpIntelligencePort>,
        config: AbuseProtectionConfig,
    ) -> Self {
        let cooldown_calculator = CooldownCalculator::new(
            config.base_cooldown,
            config.max_cooldown,
            config.cooldown_multiplier,
            config.cooldown_max_exponent,
        );

        Self {
            claim_repository,
            ip_intelligence,
            config,
            cooldown_calculator,
        }
    }
}

#[async_trait]
impl AbuseProtectionServicePort for AbuseProtectionService {
    async fn check_claim_allowed(
        &self,
        ip: IpAddr,
        address: &WalletAddress,
        network: &str,
    ) -> Result<AbuseCheckResult, AbuseProtectionError> {
        debug!(
            "Checking abuse protection for {} from IP {} on network {}",
            address.as_str(),
            ip,
            network
        );

        // 1. Check IP intelligence (VPN/Proxy/Tor)
        let ip_reputation = if self.config.enable_ip_intelligence {
            match self.ip_intelligence.check_reputation(ip).await {
                Ok(result) => {
                    if !result.allowed {
                        debug!("IP {} blocked by intelligence check", ip);
                        let reason = result.denial_reason.clone().unwrap_or_else(|| "Blocked".to_string());
                        return Ok(AbuseCheckResult::denied(
                            AbuseCheckDenialReason::AnonymousIp { reason },
                            Some(result),
                            None,
                            0,
                            0,
                            self.config.daily_limit_per_address,
                            self.config.weekly_limit_per_address,
                        ));
                    }
                    Some(result)
                }
                Err(e) => {
                    // Log but don't block on IP intelligence errors
                    warn!("IP intelligence lookup failed: {}", e);
                    None
                }
            }
        } else {
            None
        };

        // 2. Get claim counts
        let now = Utc::now();
        let day_ago = now - ChronoDuration::days(1);
        let week_ago = now - ChronoDuration::weeks(1);

        let daily_claims = self
            .claim_repository
            .count_by_address_since(address, day_ago)
            .await
            .map_err(|e| AbuseProtectionError::storage_error(e.to_string()))?;

        let weekly_claims = self
            .claim_repository
            .count_by_address_since(address, week_ago)
            .await
            .map_err(|e| AbuseProtectionError::storage_error(e.to_string()))?;

        // Also check IP-based daily limits
        let daily_claims_by_ip = self
            .claim_repository
            .count_by_ip_since(ip, day_ago)
            .await
            .map_err(|e| AbuseProtectionError::storage_error(e.to_string()))?;

        // 3. Check daily IP limit
        if daily_claims_by_ip >= self.config.daily_limit_per_ip {
            debug!(
                "Daily IP limit exceeded for {}: {}/{}",
                ip, daily_claims_by_ip, self.config.daily_limit_per_ip
            );
            return Ok(AbuseCheckResult::denied(
                AbuseCheckDenialReason::DailyLimitExceeded {
                    current: daily_claims_by_ip,
                    limit: self.config.daily_limit_per_ip,
                },
                ip_reputation,
                None,
                daily_claims,
                weekly_claims,
                self.config.daily_limit_per_address,
                self.config.weekly_limit_per_address,
            ));
        }

        // 4. Check daily address limit
        if daily_claims >= self.config.daily_limit_per_address {
            debug!(
                "Daily address limit exceeded for {}: {}/{}",
                address.as_str(),
                daily_claims,
                self.config.daily_limit_per_address
            );
            return Ok(AbuseCheckResult::denied(
                AbuseCheckDenialReason::DailyLimitExceeded {
                    current: daily_claims,
                    limit: self.config.daily_limit_per_address,
                },
                ip_reputation,
                None,
                daily_claims,
                weekly_claims,
                self.config.daily_limit_per_address,
                self.config.weekly_limit_per_address,
            ));
        }

        // 5. Check weekly limit
        if weekly_claims >= self.config.weekly_limit_per_address {
            debug!(
                "Weekly limit exceeded for {}: {}/{}",
                address.as_str(),
                weekly_claims,
                self.config.weekly_limit_per_address
            );
            return Ok(AbuseCheckResult::denied(
                AbuseCheckDenialReason::WeeklyLimitExceeded {
                    current: weekly_claims,
                    limit: self.config.weekly_limit_per_address,
                },
                ip_reputation,
                None,
                daily_claims,
                weekly_claims,
                self.config.daily_limit_per_address,
                self.config.weekly_limit_per_address,
            ));
        }

        // 6. Check progressive cooldown
        let cooldown_info = self.get_cooldown_info(address, network).await?;
        if cooldown_info.in_cooldown {
            debug!(
                "Cooldown active for {}: {} seconds remaining",
                address.as_str(),
                cooldown_info.remaining.as_secs()
            );
            return Ok(AbuseCheckResult::denied(
                AbuseCheckDenialReason::CooldownActive {
                    remaining_seconds: cooldown_info.remaining.as_secs(),
                },
                ip_reputation,
                Some(cooldown_info),
                daily_claims,
                weekly_claims,
                self.config.daily_limit_per_address,
                self.config.weekly_limit_per_address,
            ));
        }

        // All checks passed
        debug!(
            "Abuse check passed for {}: daily={}/{}, weekly={}/{}",
            address.as_str(),
            daily_claims,
            self.config.daily_limit_per_address,
            weekly_claims,
            self.config.weekly_limit_per_address
        );

        Ok(AbuseCheckResult::allowed(
            ip_reputation,
            Some(cooldown_info),
            daily_claims,
            weekly_claims,
            self.config.daily_limit_per_address,
            self.config.weekly_limit_per_address,
        ))
    }

    async fn get_cooldown_info(
        &self,
        address: &WalletAddress,
        _network: &str,
    ) -> Result<CooldownInfo, AbuseProtectionError> {
        // Get claims from last 24 hours to calculate cooldown
        let day_ago = Utc::now() - ChronoDuration::days(1);

        let claims = self
            .claim_repository
            .find_by_address(address, 10)
            .await
            .map_err(|e| AbuseProtectionError::storage_error(e.to_string()))?;

        // Filter to recent claims (last 24h)
        let recent_claims: Vec<_> = claims
            .iter()
            .filter(|c| c.created_at() > day_ago)
            .collect();

        let claim_count = recent_claims.len() as u32;

        if claim_count == 0 {
            // No recent claims - no cooldown
            let next_cooldown = self.cooldown_calculator.calculate(1);
            return Ok(CooldownInfo::not_in_cooldown(0, next_cooldown));
        }

        // Get most recent claim
        let last_claim = recent_claims.first().unwrap();
        let last_claim_time = last_claim.created_at();

        // Calculate cooldown for current claim count
        let cooldown_duration = self.cooldown_calculator.calculate(claim_count);
        let cooldown_until = last_claim_time + ChronoDuration::from_std(cooldown_duration)
            .unwrap_or_else(|_| ChronoDuration::hours(24));

        let now = Utc::now();
        let next_cooldown = self.cooldown_calculator.calculate(claim_count + 1);

        if cooldown_until > now {
            // Still in cooldown
            Ok(CooldownInfo::in_cooldown(cooldown_until, claim_count, next_cooldown))
        } else {
            // Cooldown has passed
            Ok(CooldownInfo::not_in_cooldown(claim_count, next_cooldown))
        }
    }

    async fn record_claim(
        &self,
        _address: &WalletAddress,
        _network: &str,
    ) -> Result<(), AbuseProtectionError> {
        // Claims are recorded via ClaimRepository
        // This method can be used for additional tracking if needed
        Ok(())
    }

    async fn reset_address(
        &self,
        address: &WalletAddress,
        _network: &str,
    ) -> Result<(), AbuseProtectionError> {
        debug!("Reset abuse state for {} (no-op - state is derived from claims)", address.as_str());
        // Cooldown state is derived from claim history
        // To truly "reset", claims would need to be deleted (admin operation)
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::abuse_protection::domain::IpInfo;
    use std::net::Ipv4Addr;

    // Mock implementations would go here
    // For brevity, we'll add actual tests when integrating

    #[test]
    fn test_config_default() {
        let config = AbuseProtectionConfig::default();
        assert_eq!(config.daily_limit_per_address, 5);
        assert_eq!(config.weekly_limit_per_address, 15);
        assert!(config.enable_ip_intelligence);
    }
}
