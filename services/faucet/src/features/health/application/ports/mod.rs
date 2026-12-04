//! Health check ports (interfaces)
//!
//! Defines abstractions for health checking that can be implemented
//! by different infrastructure adapters.

mod health_checker;

pub use health_checker::HealthChecker;
