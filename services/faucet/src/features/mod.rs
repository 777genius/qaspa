//! Feature modules (Vertical Slices)
//!
//! Each feature contains its own domain, application, infrastructure, and presentation layers.
//!
//! # Features
//!
//! - **abuse_protection** - Advanced abuse protection (VPN/Proxy detection, caps, cooldowns)
//! - **admin** - Administrative operations (rate limit reset, whitelist, stats)
//! - **audit** - Audit logging
//! - **captcha** - CAPTCHA verification
//! - **claim** - Request faucet funds (core feature)
//! - **health** - Health checks
//! - **keys** - Key management and rotation
//! - **metrics** - Prometheus metrics
//! - **rate_limit** - Rate limiting
//! - **status** - Faucet status information

pub mod abuse_protection;
pub mod admin;
pub mod audit;
pub mod captcha;
pub mod claim;
pub mod health;
pub mod keys;
pub mod metrics;
pub mod rate_limit;
pub mod status;
// pub mod webhooks; // Optional, uncomment when needed
