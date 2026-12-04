//! Application configuration
//!
//! Configuration is loaded from:
//! 1. `config/default.toml` - base configuration
//! 2. `config/local.toml` - local overrides (optional, gitignored)
//! 3. Environment variables with `FAUCET__` prefix

use std::collections::HashMap;

use anyhow::{bail, Result};
use secrecy::{ExposeSecret, SecretString};
use serde::Deserialize;

/// Root application configuration
#[derive(Debug, Deserialize)]
pub struct AppConfig {
    pub server: ServerConfig,
    pub database: DatabaseConfig,
    pub redis: RedisConfig,
    pub captcha: CaptchaConfig,
    pub rate_limit: RateLimitConfig,
    pub admin: AdminConfig,
    pub abuse_protection: AbuseProtectionConfig,
    pub networks: HashMap<String, NetworkSettings>,
}

/// Admin API configuration
#[derive(Debug, Deserialize)]
pub struct AdminConfig {
    /// Admin API token (secret)
    #[serde(default = "default_secret_string")]
    pub token: SecretString,
    /// Whether admin API is enabled
    #[serde(default)]
    pub enabled: bool,
}

/// HTTP server configuration
#[derive(Debug, Deserialize)]
pub struct ServerConfig {
    /// Host to bind to (e.g., "0.0.0.0")
    pub host: String,
    /// Port to listen on
    pub port: u16,
    /// Allowed CORS origins (empty = allow any, for dev only!)
    #[serde(default)]
    pub cors_origins: Vec<String>,
    /// Trusted proxy IP ranges for X-Forwarded-For
    #[serde(default)]
    pub trusted_proxies: Vec<String>,
}

/// Database connection configuration
#[derive(Debug, Deserialize)]
pub struct DatabaseConfig {
    /// PostgreSQL connection URL
    pub url: SecretString,
    /// Maximum number of connections in the pool
    #[serde(default = "default_max_connections")]
    pub max_connections: u32,
}

/// Redis configuration
#[derive(Debug, Deserialize)]
pub struct RedisConfig {
    /// Redis connection URL
    pub url: String,
    /// Maximum number of connections in the pool
    #[serde(default = "default_max_connections")]
    pub max_connections: u32,
}

/// Captcha (Cloudflare Turnstile) configuration
#[derive(Debug, Deserialize)]
pub struct CaptchaConfig {
    /// Whether captcha verification is enabled
    #[serde(default)]
    pub enabled: bool,
    /// Turnstile secret key
    #[serde(default = "default_secret_string")]
    pub turnstile_secret: SecretString,
    /// Turnstile site key (public)
    #[serde(default)]
    pub turnstile_site_key: String,
}

/// Rate limiting configuration
#[derive(Debug, Deserialize)]
pub struct RateLimitConfig {
    /// Requests per second limit
    #[serde(default = "default_rps")]
    pub requests_per_second: u64,
    /// Burst size for rate limiting
    #[serde(default = "default_burst")]
    pub burst_size: u32,
}

/// Abuse protection configuration
#[derive(Debug, Deserialize)]
pub struct AbuseProtectionConfig {
    /// Enable abuse protection
    #[serde(default = "default_true")]
    pub enabled: bool,
    /// Maximum claims per address per day
    #[serde(default = "default_daily_limit_addr")]
    pub daily_limit_per_address: u32,
    /// Maximum claims per IP per day
    #[serde(default = "default_daily_limit_ip")]
    pub daily_limit_per_ip: u32,
    /// Maximum claims per address per week
    #[serde(default = "default_weekly_limit")]
    pub weekly_limit_per_address: u32,
    /// Base cooldown in seconds (after first claim)
    #[serde(default = "default_base_cooldown")]
    pub base_cooldown_secs: u64,
    /// Maximum cooldown in seconds
    #[serde(default = "default_max_cooldown")]
    pub max_cooldown_secs: u64,
    /// Cooldown multiplier (exponential growth)
    #[serde(default = "default_cooldown_multiplier")]
    pub cooldown_multiplier: f64,
    /// Enable IP intelligence (VPN/Proxy/Tor detection)
    #[serde(default = "default_true")]
    pub enable_ip_intelligence: bool,
    /// Block VPN connections
    #[serde(default = "default_true")]
    pub block_vpn: bool,
    /// Block Proxy connections
    #[serde(default = "default_true")]
    pub block_proxy: bool,
    /// Block Tor exit nodes
    #[serde(default = "default_true")]
    pub block_tor: bool,
    /// Block hosting/datacenter IPs
    #[serde(default)]
    pub block_hosting: bool,
    /// Path to GeoIP2 City database
    #[serde(default)]
    pub geoip_db_path: Option<String>,
    /// Path to Anonymous IP database
    #[serde(default)]
    pub anonymous_ip_db_path: Option<String>,
    /// Blocked country codes (ISO 3166-1 alpha-2)
    #[serde(default)]
    pub blocked_countries: Vec<String>,
}

/// Per-network faucet settings
#[derive(Debug, Deserialize, Clone)]
pub struct NetworkSettings {
    /// Whether this network is enabled
    #[serde(default)]
    pub enabled: bool,
    /// Network identifier (e.g., "mainnet", "testnet-10", "devnet")
    pub network_id: String,
    /// Kaspa node wRPC URL
    pub rpc_url: String,
    /// Faucet wallet address
    pub faucet_address: String,
    /// Private key for signing transactions (hex)
    pub private_key: SecretString,
    /// Payout amount in SOMPI
    pub payout_amount: u64,
    /// Maximum claims per IP per day
    #[serde(default = "default_daily_limit_ip")]
    pub daily_limit_per_ip: u32,
    /// Maximum claims per address per day
    #[serde(default = "default_daily_limit_addr")]
    pub daily_limit_per_address: u32,
}

impl AppConfig {
    /// Load configuration from files and environment.
    ///
    /// # Errors
    ///
    /// Returns error if configuration files are missing or invalid.
    pub fn load() -> Result<Self> {
        let config = config::Config::builder()
            .add_source(config::File::with_name("config/default"))
            .add_source(config::File::with_name("config/local").required(false))
            .add_source(
                config::Environment::with_prefix("FAUCET")
                    .separator("__")
                    .try_parsing(true),
            )
            .build()?;

        let app_config: AppConfig = config.try_deserialize()?;
        app_config.validate()?;
        Ok(app_config)
    }

    /// Validate configuration values.
    ///
    /// # Errors
    ///
    /// Returns error if any required configuration is missing or invalid.
    pub fn validate(&self) -> Result<()> {
        // Validate database URL is not a placeholder
        let db_url = self.database.url.expose_secret();
        if db_url.contains("user:password") {
            bail!(
                "Database URL contains placeholder credentials. \
                 Set FAUCET__DATABASE__URL or create config/local.toml"
            );
        }

        // Validate enabled networks have required fields
        for (name, network) in self.enabled_networks() {
            if network.private_key.expose_secret().is_empty() {
                bail!(
                    "Network '{}' is enabled but has no private_key configured. \
                     Set FAUCET__NETWORKS__{}__PRIVATE_KEY or configure in local.toml",
                    name,
                    name.to_uppercase()
                );
            }

            if network.faucet_address.is_empty() {
                bail!(
                    "Network '{}' is enabled but has no faucet_address configured",
                    name
                );
            }

            if network.rpc_url.is_empty() {
                bail!(
                    "Network '{}' is enabled but has no rpc_url configured",
                    name
                );
            }
        }

        // Validate captcha if enabled
        if self.captcha.enabled && self.captcha.turnstile_secret.expose_secret().is_empty() {
            bail!(
                "Captcha is enabled but turnstile_secret is not configured. \
                 Set FAUCET__CAPTCHA__TURNSTILE_SECRET"
            );
        }

        // SECURITY: Production environment validations
        let is_production = Self::is_production_env();

        // Wildcard proxy is dangerous in production (allows IP spoofing)
        if self.server.trusted_proxies.iter().any(|p| p == "*") {
            if is_production {
                bail!(
                    "SECURITY: Wildcard trusted proxy '*' is not allowed in production. \
                     Configure specific proxy IP ranges instead."
                );
            }
            tracing::warn!(
                "SECURITY WARNING: Wildcard trusted proxy '*' configured. \
                 This allows IP spoofing and should only be used in development!"
            );
        }

        // CAPTCHA should be enabled in production to prevent abuse
        if !self.captcha.enabled {
            if is_production {
                bail!(
                    "SECURITY: CAPTCHA must be enabled in production. \
                     Set FAUCET__CAPTCHA__ENABLED=true"
                );
            }
            tracing::warn!(
                "SECURITY WARNING: CAPTCHA is disabled. \
                 This should only be used in development!"
            );
        }

        // Admin API validation
        if self.admin.enabled {
            if self.admin.token.expose_secret().is_empty() {
                bail!(
                    "Admin API is enabled but token is not configured. \
                     Set FAUCET__ADMIN__TOKEN to a secure random string."
                );
            }

            // Warn if token is too short
            if self.admin.token.expose_secret().len() < 32 {
                if is_production {
                    bail!(
                        "SECURITY: Admin token must be at least 32 characters in production. \
                         Generate a secure random token."
                    );
                }
                tracing::warn!(
                    "SECURITY WARNING: Admin token is shorter than 32 characters. \
                     Use a longer token in production!"
                );
            }
        }

        Ok(())
    }

    /// Check if running in production environment.
    fn is_production_env() -> bool {
        std::env::var("FAUCET_ENV")
            .or_else(|_| std::env::var("RUST_ENV"))
            .map(|v| v.to_lowercase() == "production" || v.to_lowercase() == "prod")
            .unwrap_or(false)
    }

    /// Get enabled networks
    pub fn enabled_networks(&self) -> impl Iterator<Item = (&String, &NetworkSettings)> {
        self.networks.iter().filter(|(_, s)| s.enabled)
    }
}

// Default value functions
fn default_max_connections() -> u32 {
    // 50 connections is reasonable for production workloads
    // 10 was too low and could cause pool exhaustion under load
    50
}

fn default_rps() -> u64 {
    2
}

fn default_burst() -> u32 {
    5
}

fn default_daily_limit_ip() -> u32 {
    10
}

fn default_daily_limit_addr() -> u32 {
    5
}

fn default_secret_string() -> SecretString {
    SecretString::from(String::new())
}

fn default_true() -> bool {
    true
}

fn default_weekly_limit() -> u32 {
    15
}

fn default_base_cooldown() -> u64 {
    3600 // 1 hour
}

fn default_max_cooldown() -> u64 {
    86400 // 24 hours
}

fn default_cooldown_multiplier() -> f64 {
    2.0
}
