//! Rate limit domain layer
//!
//! Contains rate limiting value objects and types.

mod rate_limit_key;

pub use rate_limit_key::{RateLimitKey, RateLimitResult, RateLimitType};
