//! Admin feature module
//!
//! Provides administrative operations for the faucet:
//! - Rate limit management (reset, view status)
//! - Whitelist management (add, remove, list)
//! - Statistics (overall, per-period)
//! - Cache management (clear)
//!
//! # Architecture
//!
//! Follows Clean Architecture with DDD principles:
//! - **domain/** - Value objects (AdminAction, WhitelistEntry) and events
//! - **application/** - Ports (AdminService trait) and DTOs
//! - **infrastructure/** - AdminServiceImpl using Redis and PostgreSQL
//! - **presentation/** - HTTP handlers, routes, and auth middleware
//!
//! # Security
//!
//! All admin endpoints require Bearer token authentication.
//! Token is configured via `FAUCET__ADMIN__TOKEN` environment variable.

pub mod application;
pub mod domain;
pub mod infrastructure;
pub mod presentation;

// Re-export commonly used types
pub use application::{AdminError, AdminService, ClaimStats, FaucetStats, RateLimitStatus, StatsPeriod};
pub use domain::{AdminAction, CacheType, TargetType, WhitelistEntry, WhitelistEntryType};
pub use infrastructure::AdminServiceImpl;
pub use presentation::{admin_routes, AdminState};
