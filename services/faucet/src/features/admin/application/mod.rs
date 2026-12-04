//! Admin application layer
//!
//! Contains ports (interfaces) and service definitions.

pub mod ports;

pub use ports::{AdminError, AdminService, ClaimStats, FaucetStats, RateLimitStatus, StatsPeriod};
