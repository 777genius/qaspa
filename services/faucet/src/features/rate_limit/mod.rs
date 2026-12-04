//! Rate Limiting Feature
//!
//! Provides rate limiting for faucet requests based on IP and wallet address.

pub mod application;
pub mod domain;
pub mod infrastructure;

// Re-exports
pub use application::ports::{RateLimitConfig, RateLimitError, RateLimiter};
pub use application::services::{RateLimitCheckResult, RateLimitService, RateLimitServicePort};
pub use domain::{RateLimitKey, RateLimitResult, RateLimitType};
pub use infrastructure::RedisRateLimiter;

#[cfg(test)]
pub use infrastructure::MockRateLimiter;
