//! Admin application ports
//!
//! Defines abstractions for admin operations.

mod admin_service;

pub use admin_service::{
    AdminError, AdminService, ClaimStats, FaucetStats, RateLimitStatus, StatsPeriod,
};
